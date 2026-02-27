// main/index.js

const electron = require('electron');
const { app, BrowserWindow, ipcMain, protocol, dialog } = electron;

if (process.env.NODE_ENV === 'development') {
  console.log('[DEBUG] electron module:', electron);
  console.log('[DEBUG] electron keys:', Object.keys(electron));
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
}

const path = require('path');
const fs = require('fs');

const converterService = require('./converter-service');
// Старый планировщик больше не используем, всё через unifiedSchedulerService
// const schedulerService = require('./scheduler-service');
const unifiedSchedulerService = require('./unified-scheduler-service');
const databaseService = require('./database-service');

const vkAuthService = require('./vk-auth-service');
const vkPublishService = require('./vk-publish-service');

const telegramAuthService = require('./telegram-auth-service');
const telegramPublishService = require('./telegram-publish-service');

const okAuthService = require('./ok-auth-service');
const okPublishService = require('./ok-publish-service');
const okWidgetAuthService = require('./ok-widget-auth-service');

const maxAuthService = require('./max-auth-service');
const maxPublishService = require('./max-publish-service');
const maxProvider = require('./max-provider');

const {
  validate,
  schedulerUpdateSchema,
  converterPrepareSchema,
  postSchema,
  settingSchema,
  tokenSchema,
  postStatusUpdateSchema
} = require('./validation-schemas');

const RateLimiter = require('./rate-limiter');
const trayService = require('./tray-service');
const mediaInspectorService = require('./media-inspector-service');
const mediaStoreService = require('./media-store-service');
const { instance: mediaProcessorService } = require('./media-processor-service');
const { log } = require('./logger');

let mainWindow = null;
let isShuttingDown = false;

// Rate limiter: 100 запросов в минуту
const rateLimiter = new RateLimiter(100, 60000);

// Debounce сохранения размеров окна
let windowBoundsTimeout = null;
const saveWindowBoundsDebounced = async (bounds) => {
  if (windowBoundsTimeout) {
    clearTimeout(windowBoundsTimeout);
  }
  windowBoundsTimeout = setTimeout(async () => {
    try {
      await databaseService.saveSetting('windowBounds', JSON.stringify(bounds));
    } catch (error) {
      log.error('Ошибка при сохранении настроек окна', { error: error.message });
    }
  }, 500);
};

async function createWindow() {
  log.info('Создание главного окна...');

  let bounds = { width: 1200, height: 800 };
  try {
    const savedBounds = await databaseService.getSetting('windowBounds');
    if (savedBounds) {
      bounds = JSON.parse(savedBounds);
      log.info('Загружены сохранённые настройки окна', { bounds });
    }
  } catch (error) {
    log.error('Ошибка при загрузке настроек окна', { error: error.message });
  }

  mainWindow = new BrowserWindow({
    width: bounds.width || 1200,
    height: bounds.height || 800,
    x: bounds.x,
    y: bounds.y,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWindow.on('resize', () => {
    const windowBounds = mainWindow.getBounds();
    saveWindowBoundsDebounced(windowBounds);
  });

  mainWindow.on('move', () => {
    const windowBounds = mainWindow.getBounds();
    saveWindowBoundsDebounced(windowBounds);
  });

  const buildPath = path.join(__dirname, '../renderer/build/index.html');
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  let buildExists = false;
  try {
    await fs.promises.access(buildPath, fs.constants.F_OK);
    buildExists = true;
  } catch {
    buildExists = false;
  }

  if (buildExists && !isDev) {
    await mainWindow.loadFile(buildPath);
    log.info('Режим продакшена: загружаем собранные файлы');
  } else {
    await mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
    log.info('Режим разработки: загружаем React dev server');
  }

  mainWindow.on('close', (event) => {
    if (!isShuttingDown) {
      event.preventDefault();
      mainWindow.hide();
      log.info('Окно скрыто (background mode активен)');
    }
  });

  mainWindow.on('closed', () => {
    log.info('Главное окно закрыто');
    mainWindow = null;
  });

  // Устанавливаем global.mainWindow для доступа из других модулей
  global.mainWindow = mainWindow;
  log.info('global.mainWindow установлен');

  log.info('Главное окно создано успешно');
}

async function gracefulShutdown() {
  if (isShuttingDown) {
    log.warn('Уже выполняется graceful shutdown');
    return;
  }

  isShuttingDown = true;
  log.info('Запуск graceful shutdown...');

  try {
    log.info('Остановка объединенного scheduler...');
    unifiedSchedulerService.stop();

    await new Promise((resolve) => setTimeout(resolve, 1000));

    if (mainWindow) {
      const bounds = mainWindow.getBounds();
      await databaseService.saveSetting('windowBounds', JSON.stringify(bounds));
      log.info('Состояние окна сохранено');
    }

    if (databaseService) {
      await databaseService.close();
      log.info('Соединение с БД закрыто');
    }

    trayService.dispose();
    log.info('Graceful shutdown завершён успешно');
  } catch (error) {
    log.error('Ошибка при graceful shutdown', { error: error.message });
  }
}

// Регистрация кастомной схемы до whenReady
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'smmphoenix',
    privileges: {
      secure: true,
      standard: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
]);
log.info('Протокол smmphoenix зарегистрирован');

app.whenReady().then(async () => {
  try {
    log.info('Приложение готово к запуску');

    await databaseService.initialize();
    log.info('База данных инициализирована');

    try {
      await mediaProcessorService._ensureTempDir();
      log.info('Media Processor Service инициализирован');
    } catch (error) {
      log.error('Ошибка при инициализации Media Processor Service', { error: error.message });
    }

    protocol.handle('smmphoenix', (request) => {
      const url = new URL(request.url);

      log.info('=== CUSTOM SCHEME CALL ===', {
        pathname: url.pathname,
        fullUrl: request.url,
        method: request.method
      });

      if (url.pathname === '/auth') {
        log.info('Custom Scheme: VK auth callback');
        if (vkAuthService && vkAuthService.handleRedirect) {
          vkAuthService.handleRedirect(url.hash);
        }
        return new Response('Authorization successful! You can close this window.', {
          status: 200,
          headers: { 'Content-Type': 'text/html' }
        });
      }

      if (url.pathname === '/ok-auth') {
        log.info('Custom Scheme: OK auth callback');

        const payload = url.searchParams.get('payload');

        log.info('OK Custom Scheme: получен payload', {
          hasPayload: !!payload,
          payloadLength: payload?.length
        });

        if (payload && okAuthService && okAuthService.handleCustomSchemeRedirect) {
          log.info('OK Custom Scheme: вызываем handleCustomSchemeRedirect');
          okAuthService.handleCustomSchemeRedirect(payload);
        } else {
          log.error('OK Custom Scheme: ошибка обработки', {
            hasPayload: !!payload,
            hasService: !!okAuthService,
            hasHandler: !!(okAuthService && okAuthService.handleCustomSchemeRedirect)
          });
        }

        return new Response('OK Authorization successful! You can close this window.', {
          status: 200,
          headers: { 'Content-Type': 'text/html' }
        });
      }

      log.warn('Custom Scheme: неизвестный путь', { pathname: url.pathname });
      return new Response('Not Found', { status: 404 });
    });
    log.info('Обработчик протокола smmphoenix зарегистрирован');

    await createWindow();
    trayService.initialize(mainWindow);

    await unifiedSchedulerService.initialize(mainWindow, databaseService);
    unifiedSchedulerService.start(60000);
    log.info('Unified Scheduler запущен при старте приложения для всех социальных сетей');

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        log.info('Активация приложения: создаем новое окно');
        createWindow();
      }
    });
  } catch (error) {
    log.error('Ошибка при инициализации приложения', { error: error.message });
  }
});

app.on('window-all-closed', () => {
  log.info('Все окна закрыты');
  if (process.platform !== 'darwin') {
    log.info('Приложение продолжает работать в фоне (tray mode)');
  }
});

app.on('before-quit', async (event) => {
  if (!isShuttingDown) {
    event.preventDefault();
    await gracefulShutdown();
    app.quit();
  }
});

process.on('SIGTERM', async () => {
  log.info('Получен сигнал SIGTERM');
  await gracefulShutdown();
  process.exit(0);
});

process.on('SIGINT', async () => {
  log.info('Получен сигнал SIGINT');
  await gracefulShutdown();
  process.exit(0);
});

// ========== IPC: базовая информация приложения ==========

ipcMain.handle('app:info', async () => {
  const check = rateLimiter.check('app:info');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для app:info');
    return { success: false, error: 'Rate limit exceeded' };
  }

  return {
    success: true,
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  };
});

ipcMain.handle('app:ping', async () => {
  const check = rateLimiter.check('app:ping');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для app:ping');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Получен ping от renderer process');
  return { success: true, data: 'pong' };
});

// ============================================
// IPC: Логирование ошибок из Renderer Process
// ============================================

ipcMain.on('renderer:error', (event, errorData) => {
  try {
    const error = typeof errorData === 'string' ? JSON.parse(errorData) : errorData;
    log.error(`[RENDERER ERROR] ${error.message || error}`, {
      type: error.type,
      stack: error.stack,
      url: error.url,
      timestamp: error.timestamp
    });
  } catch (parseError) {
    log.error('[RENDERER ERROR] Ошибка парсинга данных ошибки', { 
      error: parseError.message,
      rawData: errorData
    });
  }
});

ipcMain.handle('renderer:log', async (event, level, message) => {
  try {
    const logData = typeof message === 'string' ? JSON.parse(message) : message;
    
    switch (level) {
      case 'error':
        log.error(`[RENDERER ${level.toUpperCase()}] ${logData.message || logData}`, logData);
        break;
      case 'warn':
        log.warn(`[RENDERER ${level.toUpperCase()}] ${logData.message || logData}`, logData);
        break;
      case 'info':
        log.info(`[RENDERER ${level.toUpperCase()}] ${logData.message || logData}`, logData);
        break;
      default:
        log.info(`[RENDERER] ${logData.message || logData}`, logData);
    }
    
    return { success: true };
  } catch (parseError) {
    log.error('[RENDERER LOG] Ошибка парсинга данных лога', { 
      error: parseError.message,
      rawData: message
    });
    return { success: false, error: parseError.message };
  }
});

// ========== IPC: конвертер медиа ==========

ipcMain.handle('converter:prepare', async (event, postId, attachments) => {
  const check = rateLimiter.check('converter:prepare');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для converter:prepare');
    return { success: false, error: 'Rate limit exceeded' };
  }

  const validation = validate(converterPrepareSchema, { postId, attachments }, 'converter:prepare');
  if (!validation.success) {
    log.error('Ошибка валидации для converter:prepare', {
      error: validation.error,
      details: validation.details
    });
    return { success: false, error: validation.error, details: validation.details };
  }

  log.info(`Запрос на конвертацию файлов для поста ${postId}`);
  try {
    const preparedAttachments = await converterService.prepareFiles(validation.value.attachments);
    log.info(`Конвертация успешно завершена для поста ${postId}`);
    return { success: true, attachments: preparedAttachments };
  } catch (error) {
    log.error('Ошибка конвертации', { error: error.message, postId });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('converter:reset', async (event, attachments) => {
  const check = rateLimiter.check('converter:reset');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для converter:reset');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на сброс статусов конвертации для ${attachments ? attachments.length : 0} файлов`);
  try {
    const resetAttachments = converterService.resetAttachments(attachments);
    return { success: true, attachments: resetAttachments };
  } catch (error) {
    log.error('Ошибка сброса статусов', { error: error.message });
    return { success: false, error: error.message };
  }
});

// ========== IPC: unified scheduler ==========

ipcMain.handle('scheduler:start', async (event, interval = 30000) => {
  const check = rateLimiter.check('scheduler:start');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:start');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на запуск scheduler с интервалом ${interval}ms`);
  unifiedSchedulerService.start(interval);
  return { success: true, status: unifiedSchedulerService.getStatus() };
});

ipcMain.handle('scheduler:stop', async () => {
  const check = rateLimiter.check('scheduler:stop');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:stop');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на остановку unified scheduler');
  unifiedSchedulerService.stop();
  return { success: true, status: unifiedSchedulerService.getStatus() };
});

ipcMain.handle('scheduler:update-posts', async (event, posts) => {
  const check = rateLimiter.check('scheduler:update-posts');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:update-posts');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Обновление постов в unified scheduler', {
    postsCount: Array.isArray(posts) ? posts.length : 'unknown'
  });

  try {
    const postsArray = Array.isArray(posts) ? posts : (posts.posts || []);
    const validationResult = validate(schedulerUpdateSchema, postsArray);

    if (!validationResult.success) {
      log.error('Ошибка валидации для scheduler:update-posts', {
        error: validationResult.error,
        details: validationResult.details
      });

      return {
        success: false,
        error: validationResult.error,
        details: validationResult.details
      };
    }

    const postsToUpdate = Array.isArray(validationResult.value)
      ? validationResult.value
      : (validationResult.value.posts || []);

    const result = await unifiedSchedulerService.updatePosts(postsToUpdate);

    return {
      success: result.success,
      postsCount: postsToUpdate.length
    };
  } catch (error) {
    log.error('Ошибка при обновлении постов в unified scheduler', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('scheduler:status', async () => {
  const check = rateLimiter.check('scheduler:status');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:status');
    return { success: false, error: 'Rate limit exceeded' };
  }

  return { success: true, status: unifiedSchedulerService.getStatus() };
});

ipcMain.handle('scheduler:delete-post', async (event, postId) => {
  const check = rateLimiter.check('scheduler:delete-post');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:delete-post');
    return { success: false, error: 'Rate limit exceeded' };
  }

  if (!postId || typeof postId !== 'string' || postId.trim() === '') {
    log.warn('Не указан или невалиден postId для удаления', { postId, type: typeof postId });
    return { success: false, error: 'postId is required and must be a non-empty string' };
  }

  try {
    const result = await unifiedSchedulerService.deletePost(postId);
    return result;
  } catch (error) {
    log.error(`Ошибка при удалении поста ${postId}`, { error: error.message });
    return { success: false, error: error.message };
  }
});

// ========== IPC: посты ==========

ipcMain.handle('posts:get-all', async () => {
  const check = rateLimiter.check('posts:get-all');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для posts:get-all');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const posts = await databaseService.getAllPosts();
    return { success: true, posts };
  } catch (error) {
    log.error('Ошибка при получении всех постов', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('posts:get', async (event, id) => {
  const check = rateLimiter.check('posts:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для posts:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  if (!id || typeof id !== 'string' || id.trim() === '') {
    log.warn('Не указан или невалиден id для получения поста', { id, type: typeof id });
    return { success: false, error: 'id is required and must be a non-empty string' };
  }

  try {
    const post = await databaseService.getPost(id);
    if (!post) {
      return { success: false, error: 'Post not found' };
    }
    return { success: true, post };
  } catch (error) {
    log.error(`Ошибка при получении поста`, { error: error.message, postId: id });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('posts:save', async (event, post) => {
  const check = rateLimiter.check('posts:save');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для posts:save');
    return { success: false, error: 'Rate limit exceeded' };
  }

  const validation = validate(postSchema, post, 'posts:save');
  if (!validation.success) {
    log.error('Ошибка валидации для posts:save', {
      error: validation.error,
      details: validation.details
    });
    return { success: false, error: validation.error, details: validation.details };
  }

  try {
    await databaseService.savePost(validation.value);
    return { success: true, post: validation.value };
  } catch (error) {
    log.error('Ошибка при сохранении поста', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('posts:delete', async (event, id) => {
  const check = rateLimiter.check('posts:delete');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для posts:delete');
    return { success: false, error: 'Rate limit exceeded' };
  }

  if (!id || typeof id !== 'string' || id.trim() === '') {
    log.warn('Не указан или невалиден id для удаления поста', { id, type: typeof id });
    return { success: false, error: 'id is required and must be a non-empty string' };
  }

  try {
    await databaseService.deletePost(id);
    return { success: true };
  } catch (error) {
    log.error('Ошибка при удалении поста', { error: error.message, postId: id });
    return { success: false, error: error.message };
  }
});

// ========== IPC: настройки ==========

ipcMain.handle('settings:get', async (event, key) => {
  const check = rateLimiter.check('settings:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для settings:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const value = await databaseService.getSetting(key);
    return { success: true, value };
  } catch (error) {
    log.error('Ошибка при получении настройки', { error: error.message, key });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('settings:save', async (event, key, value) => {
  const check = rateLimiter.check('settings:save');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для settings:save');
    return { success: false, error: 'Rate limit exceeded' };
  }

  const validation = validate(settingSchema, { key, value }, 'settings:save');
  if (!validation.success) {
    log.error('Ошибка валидации для settings:save', {
      error: validation.error,
      details: validation.details
    });
    return { success: false, error: validation.error, details: validation.details };
  }

  try {
    await databaseService.saveSetting(validation.value.key, validation.value.value);
    return { success: true };
  } catch (error) {
    log.error('Ошибка при сохранении настройки', { error: error.message, key });
    return { success: false, error: error.message };
  }
});

// ========== IPC: токены ==========

ipcMain.handle('tokens:get', async (event, platform) => {
  const check = rateLimiter.check('tokens:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для tokens:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  const validation = validate(tokenSchema, { platform }, 'tokens:get');
  if (!validation.success) {
    log.error('Ошибка валидации для tokens:get', {
      error: validation.error,
      details: validation.details
    });
    return { success: false, error: validation.error, details: validation.details };
  }

  try {
    const token = await databaseService.getToken(validation.value.platform);
    if (token) {
      return {
        success: true,
        platform: token.platform,
        userId: token.userId,
        expiresAt: token.expiresAt,
        createdAt: token.createdAt
      };
    }
    return { success: false, error: 'Token not found' };
  } catch (error) {
    log.error('Ошибка при получении токена', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('tokens:save', async (event, platform, tokenData) => {
  const check = rateLimiter.check('tokens:save');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для tokens:save');
    return { success: false, error: 'Rate limit exceeded' };
  }

  const validation = validate(tokenSchema, { platform, ...tokenData }, 'tokens:save');
  if (!validation.success) {
    log.error('Ошибка валидации для tokens:save', {
      error: validation.error,
      details: validation.details
    });
    return { success: false, error: validation.error, details: validation.details };
  }

  try {
    await databaseService.saveToken(validation.value.platform, {
      accessToken: validation.value.accessToken,
      refreshToken: validation.value.refreshToken,
      expiresAt: validation.value.expiresAt,
      userId: validation.value.userId,
      createdAt: validation.value.createdAt
    });
    return { success: true };
  } catch (error) {
    log.error('Ошибка при сохранении токена', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('tokens:delete', async (event, platform) => {
  const check = rateLimiter.check('tokens:delete');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для tokens:delete');
    return { success: false, error: 'Rate limit exceeded' };
  }

  const validation = validate(tokenSchema, { platform }, 'tokens:delete');
  if (!validation.success) {
    log.error('Ошибка валидации для tokens:delete', {
      error: validation.error,
      details: validation.details
    });
    return { success: false, error: validation.error, details: validation.details };
  }

  try {
    await databaseService.deleteToken(validation.value.platform);
    return { success: true };
  } catch (error) {
    log.error('Ошибка при удалении токена', { error: error.message });
    return { success: false, error: error.message };
  }
});

// ============================================
// Accounts API (НОВЫЙ HANDLER)
// ============================================

/**
 * Получение всех publishable аккаунтов
 * Возвращает аккаунты с can_publish = true и is_active = true
 */
ipcMain.handle('accounts:getPublishable', async () => {
  const check = rateLimiter.check('accounts:getPublishable');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для accounts:getPublishable');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    // Получаем все токены и фильтруем publishable
    const platforms = ['vk', 'telegram', 'ok', 'max'];
    const publishableAccounts = [];

    for (const platform of platforms) {
      const token = await databaseService.getToken(platform);
      if (token && token.accessToken) {
        publishableAccounts.push({
          platform,
          connected: true,
          canPublish: true,
          isActive: true
        });
      }
    }

    return { success: true, accounts: publishableAccounts };
  } catch (error) {
    log.error('Ошибка при получении publishable аккаунтов', { error: error.message });
    return { success: false, error: error.message };
  }
});

// ========== IPC: VK OAuth / статус / публикация ==========

/**
 * VK Auth через VK Bridge (для VK Mini App)
 * Принимает токен и userId от VK Bridge
 */
ipcMain.handle('vk:auth:withToken', async (event, accessToken, userId) => {
  const check = rateLimiter.check('vk:auth:withToken');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:auth:withToken');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const result = await vkAuthService.authWithToken(accessToken, userId);
    return result;
  } catch (error) {
    log.error('Ошибка VK авторизации через токен', { error: error.message });
    return { success: false, error: error.message };
  }
});

/**
 * VK Auth через OAuth 2.0 Implicit Flow (для Electron Desktop)
 */
ipcMain.handle('vk:auth:start', async () => {
  const check = rateLimiter.check('vk:auth:start');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:auth:start');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const result = await vkAuthService.startAuth({ forceOAuth: true });
    return result;
  } catch (error) {
    log.error('Ошибка VK авторизации', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('vk:status', async () => {
  const check = rateLimiter.check('vk:status');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:status');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const status = await vkAuthService.getStatus();
    return { success: true, ...status };
  } catch (error) {
    log.error('Ошибка получения статуса VK', { error: error.message });
    return { success: false, error: error.message };
  }
});

/**
 * VK Logout - удаление токена VK
 */
ipcMain.handle('vk:logout', async () => {
  const check = rateLimiter.check('vk:logout');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:logout');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    await vkAuthService.logout();
    return { success: true };
  } catch (error) {
    log.error('Ошибка при выходе из VK', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('vk:publish', async (event, post, targets, attachments) => {
  const check = rateLimiter.check('vk:publish');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:publish');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const result = await vkPublishService.publish(post, targets, attachments);
    return result;
  } catch (error) {
    log.error('Ошибка публикации в VK', { error: error.message });
    return { success: false, error: error.message };
  }
});

// ========== IPC: Telegram статус / чаты / публикация ==========

ipcMain.handle('telegram:auth:status', async () => {
  const check = rateLimiter.check('telegram:auth:status');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для telegram:auth:status');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const status = await telegramAuthService.getStatus();
    return { success: true, ...status };
  } catch (error) {
    log.error('Ошибка получения статуса Telegram', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('telegram:chats:get', async () => {
  const check = rateLimiter.check('telegram:chats:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для telegram:chats:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const chats = await telegramAuthService.getChats();
    return { success: true, chats };
  } catch (error) {
    log.error('Ошибка получения чатов Telegram', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('telegram:publish', async (event, postId, postData = null) => {
  const check = rateLimiter.check('telegram:publish');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для telegram:publish');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на публикацию поста ${postId} в Telegram`, { hasPostData: !!postData });

  try {
    let post = postData;

    if (postData) {
      const validationResult = validate(postSchema, postData);
      if (!validationResult.success) {
        return { success: false, error: 'Invalid post data', details: validationResult.details };
      }
      await databaseService.savePost(validationResult.value);
      post = validationResult.value;
    } else {
      post = await databaseService.getPost(postId);
    }

    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    const token = await telegramAuthService.getToken();
    if (!token) {
      return { success: false, error: 'Telegram bot token not found' };
    }

    const telegramTargets = (post.targets || []).filter(t =>
      t.platform === 'telegram' || t.provider === 'telegram'
    );
    if (telegramTargets.length === 0) {
      return { success: false, error: 'No Telegram targets in post' };
    }

    // ✅ ИСПРАВЛЕНИЕ: Используем правильный метод publishPost
    const result = await telegramPublishService.publishPost(post);
    return result;
  } catch (error) {
    log.error('Ошибка публикации в Telegram', { error: error.message });
    return { success: false, error: error.message };
  }
});

// ========== IPC: OK статус / публикация (через виджет) ==========

ipcMain.handle('ok:status', async () => {
  const check = rateLimiter.check('ok:status');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для ok:status');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const status = await okWidgetAuthService.getStatus();
    return { success: true, ...status };
  } catch (error) {
    log.error('Ошибка получения статуса OK', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok:publish', async (event, post, targets, attachments) => {
  const check = rateLimiter.check('ok:publish');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для ok:publish');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const result = await okPublishService.publish(post, targets, attachments);
    return result;
  } catch (error) {
    log.error('Ошибка публикации в OK', { error: error.message });
    return { success: false, error: error.message };
  }
});

// ========== IPC: MAX статус / чаты / публикация ==========

ipcMain.handle('max:getStatus', async () => {
  const check = rateLimiter.check('max:getStatus');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:getStatus');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const status = await maxAuthService.getStatus();
    return { success: true, ...status };
  } catch (error) {
    log.error('Ошибка получения статуса MAX', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:getChats', async () => {
  const check = rateLimiter.check('max:getChats');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:getChats');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const chats = await maxAuthService.getChats();
    return { success: true, chats };
  } catch (error) {
    log.error('Ошибка получения чатов MAX', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:publish', async (event, postId, postData = null) => {
  const check = rateLimiter.check('max:publish');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:publish');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на публикацию поста ${postId} через MAX бота`, { hasPostData: !!postData });

  try {
    let post = postData;

    if (postData) {
      const validationResult = validate(postSchema, postData);
      if (!validationResult.success) {
        return { success: false, error: 'Invalid post data', details: validationResult.details };
      }
      await databaseService.savePost(validationResult.value);
      post = validationResult.value;
    } else {
      post = await databaseService.getPost(postId);
    }

    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    const token = await maxAuthService.getToken();
    if (!token) {
      return { success: false, error: 'MAX bot token not found' };
    }

    // ✅ ИСПРАВЛЕНИЕ: Включаем все MAX targets (max_bot, max_chat, max_group)
    const maxTargets = (post.targets || []).filter(t =>
      t.platform === 'max' || t.provider === 'max'
    );
    if (maxTargets.length === 0) {
      return { success: false, error: 'No MAX targets in post' };
    }

    const payload = {
      text: post.content || '',
      images: (post.attachments || [])
        .filter(a => a.type === 'image' && a.path)
        .map(a => ({ path: a.path, name: a.name }))
    };

    // ✅ ИСПРАВЛЕНИЕ: Используем правильный метод publishPost
    const results = [];
    for (const target of maxTargets) {
      const chatId = target.chatId || target.externalId;
      const r = await maxPublishService.publishPost({ 
        id: post.id,
        content: post.content || '',
        attachments: post.attachments || [],
        targets: [{ ...target, platform: 'max' }]
      });
      results.push({ targetId: target.id, ...r });
    }

    const success = results.filter(r => r.success).length;
    const failure = results.filter(r => !r.success).length;
    return {
      success: success > 0,
      summary: { total: results.length, success, failure },
      results
    };
  } catch (error) {
    log.error('Ошибка публикации в MAX', { error: error.message });
    return { success: false, error: error.message };
  }
});

// ========== ДОПОЛНИТЕЛЬНЫЕ IPC ОБРАБОТЧИКИ ==========

// Telegram Auth
ipcMain.handle('telegram:auth:set-token', async (event, token) => {
  const check = rateLimiter.check('telegram:auth:set-token');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const result = await telegramAuthService.setBotToken(token);
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('telegram:auth:logout', async () => {
  const check = rateLimiter.check('telegram:auth:logout');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    await telegramAuthService.logout();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('telegram:chats:getById', async (event, chatId) => {
  const check = rateLimiter.check('telegram:chats:getById');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const chat = await telegramAuthService.getChatById(chatId);
    return { success: true, chat };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// MAX
ipcMain.handle('max:saveToken', async (event, token, botName) => {
  const check = rateLimiter.check('max:saveToken');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const result = await maxAuthService.saveToken(token, botName);
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:logout', async () => {
  const check = rateLimiter.check('max:logout');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    await maxAuthService.logout();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ============================================
// MAX Chat Info (НОВЫЕ HANDLERS)
// ============================================

ipcMain.handle('max:getChatInfo', async (event, chatId) => {
  const check = rateLimiter.check('max:getChatInfo');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    // Используем unified-max-provider для получения информации о чате
    const unifiedProvider = require('./unified-max-provider');
    const chatInfo = await unifiedProvider.getChatInfo(chatId);
    return { success: true, chatInfo };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:validateChatId', async (event, chatId) => {
  const check = rateLimiter.check('max:validateChatId');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const unifiedProvider = require('./unified-max-provider');
    const valid = await unifiedProvider.validateChatId(chatId);
    return { success: true, valid };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:getServices', async () => {
  const check = rateLimiter.check('max:getServices');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const unifiedProvider = require('./unified-max-provider');
    const services = await unifiedProvider.getServices();
    return { success: true, services };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ============================================
// MAX Provider (НОВЫЕ HANDLERS)
// ============================================

ipcMain.handle('max:provider:connect', async () => {
  const check = rateLimiter.check('max:provider:connect');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const result = await maxProvider.connect();
    return { success: true, ...result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:provider:disconnect', async () => {
  const check = rateLimiter.check('max:provider:disconnect');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    await maxProvider.disconnect();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:provider:getStatus', async () => {
  try {
    const status = maxProvider.getStatus();
    return { success: true, status };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:provider:sendMessage', async (event, chatId, payload) => {
  const check = rateLimiter.check('max:provider:sendMessage');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const result = await maxProvider.sendMessage(chatId, payload);
    return { success: true, ...result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ============================================
// VK Groups (НОВЫЙ HANDLER)
// ============================================

ipcMain.handle('vk:groups:get', async () => {
  const check = rateLimiter.check('vk:groups:get');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const result = await vkAuthService.getGroups();
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ============================================
// OK Auth (НОВЫЕ HANDLERS)
// ============================================

ipcMain.handle('ok:auth:start', async () => {
  const check = rateLimiter.check('ok:auth:start');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const result = await okAuthService.startAuth();
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok:auth:status', async () => {
  const check = rateLimiter.check('ok:auth:status');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const result = await okAuthService.getStatus();
    return { success: true, ...result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok:auth:logout', async () => {
  const check = rateLimiter.check('ok:auth:logout');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    await okAuthService.logout();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok:groups:get', async () => {
  const check = rateLimiter.check('ok:groups:get');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }
  try {
    const result = await okWidgetAuthService.getGroups();
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Media Store
ipcMain.handle('media-store:add', async (event, sourcePath) => {
  try {
    const media = await mediaStoreService.addMedia(sourcePath);
    return { success: true, media };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:add-multiple', async (event, sourcePaths) => {
  try {
    const media = await mediaStoreService.addMultipleMedia(sourcePaths);
    return { success: true, media };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:get', async (event, id) => {
  try {
    const media = await mediaStoreService.getMedia(id);
    return media ? { success: true, media } : { success: false, error: 'Media not found' };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:get-all', async () => {
  try {
    const media = await mediaStoreService.getAllMedia();
    return { success: true, media };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:delete', async (event, id) => {
  try {
    await mediaStoreService.deleteMedia(id);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:cleanup', async (event, usedIds) => {
  try {
    await mediaStoreService.cleanup(usedIds);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:stats', async () => {
  try {
    const stats = await mediaStoreService.getStats();
    return { success: true, stats };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Media
ipcMain.handle('media:inspect', async (event, filePath) => {
  try {
    const meta = await mediaInspectorService.inspect(filePath);
    return { success: true, meta };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media:inspect-multiple', async (event, filePaths) => {
  try {
    const metas = await mediaInspectorService.inspectMultiple(filePaths);
    return { success: true, metas };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media:inspect-image', async (event, filePath) => {
  try {
    const meta = await mediaInspectorService.inspectImage(filePath);
    return { success: true, meta };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media:inspect-video', async (event, filePath) => {
  try {
    const meta = await mediaInspectorService.inspectVideo(filePath);
    return { success: true, meta };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media:pick', async () => {
  log.info('[MEDIA IPC] Вызов media:pick');
  log.info('[MEDIA IPC] global.mainWindow:', global.mainWindow ? 'доступен' : 'НЕ доступен');
  try {
    const result = await mediaProcessorService.pickMedia();
    log.info('[MEDIA IPC] Результат pickMedia:', result);
    return result;
  } catch (error) {
    log.error('[MEDIA IPC] Ошибка pickMedia:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media:pickMultiple', async () => {
  log.info('[MEDIA IPC] Вызов media:pickMultiple');
  log.info('[MEDIA IPC] global.mainWindow:', global.mainWindow ? 'доступен' : 'НЕ доступен');
  try {
    const result = await mediaProcessorService.pickMultipleMedia();
    log.info('[MEDIA IPC] Результат pickMultipleMedia:', result);
    return result;
  } catch (error) {
    log.error('[MEDIA IPC] Ошибка pickMultipleMedia:', error.message);
    return { success: false, error: error.message };
  }
});

// Dialog
ipcMain.handle('dialog:select-files', async (event, options) => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, options);
    return result;
  } catch (error) {
    return { canceled: true, filePaths: [] };
  }
});
