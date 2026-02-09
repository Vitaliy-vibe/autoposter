const electron = require('electron');
if (process.env.NODE_ENV === 'development') {
  console.log('[DEBUG] electron module:', electron);
  console.log('[DEBUG] electron keys:', Object.keys(electron));
}

const { app, BrowserWindow, ipcMain, protocol } = electron;

// Отключаем предупреждение о CSP в режиме разработки (оно исчезнет при упаковке)
if (process.env.NODE_ENV === 'development') {
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
}

const path = require('path');
const converterService = require('./converter-service');
const schedulerService = require('./scheduler-service');
const databaseService = require('./database-service');
const vkAuthService = require('./vk-auth-service');
const vkPublishService = require('./vk-publish-service');
const vkSchedulerService = require('./vk-scheduler-service');
const telegramAuthService = require('./telegram-auth-service');
const telegramPublishService = require('./telegram-publish-service');
const okAuthService = require('./ok-auth-service');
const okPublishService = require('./ok-publish-service');
const okWidgetAuthService = require('./ok-widget-auth-service');
const maxAuthService = require('./max-auth-service');
const maxPublishService = require('./max-publish-service');
const maxSchedulerService = require('./max-scheduler-service');
const maxProvider = require('./max-provider');
const telegramSchedulerService = require('./telegram-scheduler-service');
const okSchedulerService = require('./ok-scheduler-service');
const { validate, schedulerUpdateSchema, converterPrepareSchema, postSchema, settingSchema, tokenSchema, postStatusUpdateSchema } = require('./validation-schemas');
const RateLimiter = require('./rate-limiter');
const trayService = require('./tray-service');
const mediaInspectorService = require('./media-inspector-service');
const mediaStoreService = require('./media-store-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[SMM Phoenix INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[SMM Phoenix ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[SMM Phoenix WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'sessionSecret', 'access_token', 'code'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

let mainWindow = null;
let isShuttingDown = false;

// Создаём экземпляр rate limiter (100 запросов в минуту)
const rateLimiter = new RateLimiter(100, 60000);

/**
 * Создание главного окна приложения
 */
async function createWindow() {
  log.info('Создание главного окна...');

  // Загружаем сохранённые настройки окна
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

  // Сохраняем состояние окна при изменении размера
  mainWindow.on('resize', async () => {
    try {
      const windowBounds = mainWindow.getBounds();
      await databaseService.saveSetting('windowBounds', JSON.stringify(windowBounds));
    } catch (error) {
      log.error('Ошибка при сохранении размера окна', { error: error.message });
    }
  });

  // Сохраняем состояние окна при перемещении
  mainWindow.on('move', async () => {
    try {
      const windowBounds = mainWindow.getBounds();
      await databaseService.saveSetting('windowBounds', JSON.stringify(windowBounds));
    } catch (error) {
      log.error('Ошибка при сохранении позиции окна', { error: error.message });
    }
  });

  // В режиме разработки загружаем React dev server
  // В продакшене загружаем собранные файлы
  const fs = require('fs');
  const buildPath = path.join(__dirname, '../renderer/build/index.html');
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
  const buildExists = fs.existsSync(buildPath);
  
  // Если существует папка build, используем её, иначе dev server
  if (buildExists && !isDev) {
    mainWindow.loadFile(buildPath);
    log.info('Режим продакшена: загружаем собранные файлы');
  } else {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
    log.info('Режим разработки: загружаем React dev server');
  }

  // Перехватываем закрытие окна - скрываем вместо закрытия (background mode)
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

  // Инициализируем scheduler service с базой данных
  await schedulerService.initialize(mainWindow, databaseService);

  log.info('Главное окно создано успешно');
}

/**
 * Graceful shutdown - корректное завершение работы приложения
 */
async function gracefulShutdown() {
  if (isShuttingDown) {
    log.warn('Уже выполняется graceful shutdown');
    return;
  }

  isShuttingDown = true;
  log.info('Запуск graceful shutdown...');

  try {
    // Останавливаем scheduler
    log.info('Остановка scheduler...');
    schedulerService.stop();

    // Останавливаем VK scheduler
    log.info('Остановка VK scheduler...');
    vkSchedulerService.stop();

    // Ждём завершения активных операций (если есть)
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Сохраняем состояние приложения
    if (mainWindow) {
      const bounds = mainWindow.getBounds();
      await databaseService.saveSetting('windowBounds', JSON.stringify(bounds));
      log.info('Состояние окна сохранено');
    }

    // Закрываем соединение с БД
    if (databaseService) {
      await databaseService.close();
      log.info('Соединение с БД закрыто');
    }

    // Удаляем tray через tray-service
    trayService.dispose();

    log.info('Graceful shutdown завершён успешно');
  } catch (error) {
    log.error('Ошибка при graceful shutdown', { error: error.message });
  }
}

// Регистрируем кастомный протокол для VK OAuth ДО app.whenReady()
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

/**
 * Инициализация приложения
 */
app.whenReady().then(async () => {
  try {
    log.info('Приложение готово к запуску');
    
    // Инициализируем базу данных
    await databaseService.initialize();
    log.info('База данных инициализирована');
    
    // Регистрируем обработчик кастомного протокола для VK OAuth и OK OAuth
    protocol.handle('smmphoenix', (request) => {
      const url = new URL(request.url);
      
      log.info('=== CUSTOM SCHEME CALL ===', { 
        pathname: url.pathname, 
        fullUrl: request.url,
        method: request.method 
      });
      
      // Перехватываем redirect с токеном для VK
      if (url.pathname === '/auth') {
        log.info('Custom Scheme: VK auth callback');
        // Передаем хеш с токеном в vkAuthService
        if (vkAuthService && vkAuthService.handleRedirect) {
          vkAuthService.handleRedirect(url.hash);
        }
        return new Response('Authorization successful! You can close this window.', {
          status: 200,
          headers: { 'Content-Type': 'text/html' }
        });
      }
      
      // Перехватываем redirect с токеном для OK (через VK Mini App)
      if (url.pathname === '/ok-auth') {
        log.info('Custom Scheme: OK auth callback');
        
        // Получаем payload из URL параметров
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
    // Инициализируем tray-service
    trayService.initialize(mainWindow);

    // Запускаем scheduler при старте приложения
    schedulerService.start(30000);
    log.info('Scheduler запущен при старте приложения');

    // Запускаем VK scheduler для автоматической публикации готовых постов
    vkSchedulerService.start(45000); // 45 секунд
    log.info('VK Scheduler запущен при старте приложения');

    // Запускаем MAX scheduler для автоматической публикации готовых постов
    maxSchedulerService.start(50000); // 50 секунд
    log.info('MAX Scheduler запущен при старте приложения');

    // Запускаем Telegram scheduler для автоматической публикации готовых постов
    telegramSchedulerService.start(45000); // 45 секунд
    log.info('Telegram Scheduler запущен при старте приложения');

    // Запускаем OK scheduler для автоматической публикации готовых постов
    okSchedulerService.start(45000); // 45 секунд
    log.info('OK Scheduler запущен при старте приложения');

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
  // Background mode: приложение продолжает работать в трее
  // На macOS приложение не завершается при закрытии окон (стандартное поведение)
  if (process.platform !== 'darwin') {
    // Не завершаем приложение - оно продолжает работать в трее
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

// Обработка SIGTERM
process.on('SIGTERM', async () => {
  log.info('Получен сигнал SIGTERM');
  await gracefulShutdown();
  process.exit(0);
});

// Обработка SIGINT (Ctrl+C)
process.on('SIGINT', async () => {
  log.info('Получен сигнал SIGINT');
  await gracefulShutdown();
  process.exit(0);
});

// IPC обработчики (заглушки для будущего функционала)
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

// IPC обработчик для конвертации файлов
ipcMain.handle('converter:prepare', async (event, postId, attachments) => {
  const check = rateLimiter.check('converter:prepare');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для converter:prepare');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на конвертацию файлов для поста ${postId}`);
  try {
    const preparedAttachments = await converterService.prepareFiles(attachments);
    log.info(`Конвертация успешно завершена для поста ${postId}`);
    return { success: true, attachments: preparedAttachments };
  } catch (error) {
    log.error(`Ошибка конвертации`, { error: error.message, postId });
    return { success: false, error: error.message };
  }
});

// IPC обработчик для сброса статусов конвертации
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
    log.error(`Ошибка сброса статусов`, { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для Scheduler
ipcMain.handle('scheduler:start', async (event, interval = 30000) => {
  const check = rateLimiter.check('scheduler:start');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:start');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на запуск scheduler с интервалом ${interval}ms`);
  schedulerService.start(interval);
  return { success: true, status: schedulerService.getStatus() };
});

ipcMain.handle('scheduler:stop', async () => {
  const check = rateLimiter.check('scheduler:stop');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:stop');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на остановку scheduler');
  schedulerService.stop();
  return { success: true, status: schedulerService.getStatus() };
});

ipcMain.handle('scheduler:update-posts', async (event, posts) => {
  const check = rateLimiter.check('scheduler:update-posts');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:update-posts');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Обновление постов в scheduler');
  
  try {
    // ✅ Используем функцию validate() для детальных ошибок
    const validationResult = validate(schedulerUpdateSchema, posts);
    
    if (!validationResult.success) {
      log.error('Ошибка валидации для scheduler:update-posts', {
        error: validationResult.error,
        details: validationResult.details // ✅ Детали ошибок
      });
      
      return {
        success: false,
        error: validationResult.error,
        details: validationResult.details // ✅ Возвращаем детали
      };
    }
    
    // ✅ Используем валидированные данные
    await schedulerService.updatePosts(validationResult.value);
    
    return {
      success: true,
      postsCount: validationResult.value.length
    };
  } catch (error) {
    log.error('Ошибка при обновлении постов в scheduler', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('scheduler:status', async () => {
  const check = rateLimiter.check('scheduler:status');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:status');
    return { success: false, error: 'Rate limit exceeded' };
  }

  return { success: true, status: schedulerService.getStatus() };
});

ipcMain.handle('scheduler:delete-post', async (event, postId) => {
  const check = rateLimiter.check('scheduler:delete-post');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:delete-post');
    return { success: false, error: 'Rate limit exceeded' };
  }

  if (!postId) {
    log.warn('Не указан postId для удаления');
    return { success: false, error: 'postId is required' };
  }

  try {
    const result = await schedulerService.deleteScheduledPost(postId);
    return result;
  } catch (error) {
    log.error(`Ошибка при удалении поста ${postId}`, { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для работы с постами через БД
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
    log.error(`Ошибка при получении всех постов`, { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('posts:get', async (event, id) => {
  const check = rateLimiter.check('posts:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для posts:get');
    return { success: false, error: 'Rate limit exceeded' };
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

// IPC обработчик для получения publishable аккаунтов
ipcMain.handle('accounts:getPublishable', async () => {
  const check = rateLimiter.check('accounts:getPublishable');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для accounts:getPublishable');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const accounts = await databaseService.getPublishableAccounts();
    return { success: true, accounts };
  } catch (error) {
    log.error(`Ошибка при получении publishable аккаунтов`, { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('posts:save', async (event, post) => {
  const check = rateLimiter.check('posts:save');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для posts:save');
    return { success: false, error: 'Rate limit exceeded' };
  }

  // Валидация входных данных
  const validation = validate(postSchema, post, 'posts:save');
  if (!validation.success) {
    log.error(`Ошибка валидации для posts:save`, { error: validation.error, details: validation.details });
    return { success: false, error: validation.error, details: validation.details };
  }

  try {
    await databaseService.savePost(validation.value);
    return { success: true, post: validation.value };
  } catch (error) {
    log.error(`Ошибка при сохранении поста`, { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('posts:delete', async (event, id) => {
  const check = rateLimiter.check('posts:delete');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для posts:delete');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    await databaseService.deletePost(id);
    return { success: true };
  } catch (error) {
    log.error(`Ошибка при удалении поста`, { error: error.message, postId: id });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для работы с настройками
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
    log.error(`Ошибка при получении настройки`, { error: error.message, key });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('settings:save', async (event, key, value) => {
  const check = rateLimiter.check('settings:save');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для settings:save');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    await databaseService.saveSetting(key, value);
    return { success: true };
  } catch (error) {
    log.error(`Ошибка при сохранении настройки`, { error: error.message, key });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для работы с токенами
ipcMain.handle('tokens:get', async (event, platform) => {
  const check = rateLimiter.check('tokens:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для tokens:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  // Валидация входных данных
  const validation = validate(tokenSchema, { platform }, 'tokens:get');
  if (!validation.success) {
    log.error(`Ошибка валидации для tokens:get`, { error: validation.error, details: validation.details });
    return { success: false, error: validation.error, details: validation.details };
  }

  try {
    const token = await databaseService.getToken(validation.value.platform);
    // Не возвращаем accessToken в renderer для безопасности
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
    log.error(`Ошибка при получении токена`, { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('tokens:save', async (event, platform, tokenData) => {
  const check = rateLimiter.check('tokens:save');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для tokens:save');
    return { success: false, error: 'Rate limit exceeded' };
  }

  // Валидация входных данных
  const validation = validate(tokenSchema, { platform, ...tokenData }, 'tokens:save');
  if (!validation.valid) {
    log.error(`Ошибка валидации для tokens:save`, { error: validation.error, details: validation.details });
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
    log.error(`Ошибка при сохранении токена`, { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('tokens:delete', async (event, platform) => {
  const check = rateLimiter.check('tokens:delete');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для tokens:delete');
    return { success: false, error: 'Rate limit exceeded' };
  }

  // Валидация входных данных
  const validation = validate(tokenSchema, { platform }, 'tokens:delete');
  if (!validation.success) {
    log.error(`Ошибка валидации для tokens:delete`, { error: validation.error, details: validation.details });
    return { success: false, error: validation.error, details: validation.details };
  }

  try {
    await databaseService.deleteToken(validation.value.platform);
    return { success: true };
  } catch (error) {
    log.error(`Ошибка при удалении токена`, { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для VK OAuth
ipcMain.handle('vk:auth:start', async () => {
  const check = rateLimiter.check('vk:auth:start');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:auth:start');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запуск авторизации VK');
  try {
    const result = await vkAuthService.startAuth();
    log.info('Авторизация VK завершена успешно', { userId: result.userId });
    return { success: true, userId: result.userId };
  } catch (error) {
    log.error('Ошибка при авторизации VK', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('vk:auth:status', async () => {
  const check = rateLimiter.check('vk:auth:status');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:auth:status');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const status = await vkAuthService.getStatus();
    return { success: true, ...status };
  } catch (error) {
    log.error('Ошибка при получении статуса VK авторизации', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('vk:auth:logout', async () => {
  const check = rateLimiter.check('vk:auth:logout');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:auth:logout');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Выход из VK');
  try {
    await vkAuthService.logout();
    return { success: true };
  } catch (error) {
    log.error('Ошибка при выходе из VK', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('vk:groups:get', async () => {
  const check = rateLimiter.check('vk:groups:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:groups:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на получение групп VK');
  try {
    const result = await vkAuthService.getGroups();
    return result;
  } catch (error) {
    log.error('Ошибка при получении групп VK', { error: error.message });
    return { success: false, groups: [], error: error.message };
  }
});

ipcMain.handle('vk:publish', async (event, postId, postData = null) => {
  const check = rateLimiter.check('vk:publish');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для vk:publish');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на публикацию поста ${postId} в VK`, { hasPostData: !!postData });
  
  // ДЕБАГ: Логируем targets сразу при получении через IPC
  if (postData && postData.targets) {
    log.info(`[main] ПОЛУЧЕНЫ данные через IPC для VK:`, {
      count: postData.targets.length,
      platforms: postData.targets.map(t => `"${t.platform}"`).join(', ')
    });
    if (postData.targets.length > 0) {
      log.info(`[main] Первый target для VK:`, { ...postData.targets[0] });
    }
  }

  try {
    // ✅ ИСПРАВЛЕНИЕ: Всегда используем postData, если он передан
    // Это гарантирует, что используются актуальные targets из renderer
    let post = postData;
    
    if (postData) {
      log.info(`Используем переданные данные поста ${postId}`);
      
      // ✅ ШАГ 1: Валидируем postData
      const validationResult = validate(postSchema, postData);
      if (!validationResult.success) {
        log.error(`Невалидные данные поста ${postId}`, validationResult);
        return {
          success: false,
          error: 'Invalid post data',
          details: validationResult.details
        };
      }
      
      // ✅ ШАГ 2: Сохраняем валидированные данные в БД
      try {
        await databaseService.savePost(validationResult.value);
        post = validationResult.value;
        log.info(`Пост ${postId} сохранён в БД из переданных данных`);
      } catch (saveError) {
        log.error(`Не удалось сохранить пост ${postId}`, { error: saveError.message });
        return { success: false, error: 'Failed to save post before publishing' };
      }
    } else {
      // Если postData не передан, загружаем из БД
      post = await databaseService.getPost(postId);
      log.info(`Пост загружен из БД: ${!!post}`, { postId });
    }

    if (!post) {
      log.error(`Пост ${postId} не найден и postData не передан`);
      return { success: false, error: 'Post not found' };
    }

    log.info(`Данные поста перед публикацией`, {
      postId: post.id,
      contentLength: post.content?.length || 0,
      attachmentsCount: post.attachments?.length || 0,
      targetsCount: post.targets?.length || 0,
      status: post.status
    });

    // Публикуем пост
    const result = await vkPublishService.publishPost(post);
    log.info(`Результат публикации`, { postId, success: result.success, error: result.error });
    return result;
  } catch (error) {
    log.error(`Ошибка при публикации поста ${postId}`, { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для управления автозапуском
ipcMain.handle('app:autostart:enable', async () => {
  const check = rateLimiter.check('app:autostart:enable');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для app:autostart:enable');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    app.setLoginItemSettings({
      openAtLogin: true,
      name: 'SMM Phoenix'
    });
    log.info('Автозапуск включен');
    return { success: true, enabled: true };
  } catch (error) {
    log.error('Ошибка при включении автозапуска', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('app:autostart:disable', async () => {
  const check = rateLimiter.check('app:autostart:disable');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для app:autostart:disable');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    app.setLoginItemSettings({
      openAtLogin: false,
      name: 'SMM Phoenix'
    });
    log.info('Автозапуск отключен');
    return { success: true, enabled: false };
  } catch (error) {
    log.error('Ошибка при отключении автозапуска', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('app:autostart:status', async () => {
  const check = rateLimiter.check('app:autostart:status');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для app:autostart:status');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const loginItemSettings = app.getLoginItemSettings();
    const isEnabled = loginItemSettings.openAtLogin;
    log.info('Статус автозапуска получен', { enabled: isEnabled });
    return { success: true, enabled: isEnabled };
  } catch (error) {
    log.error('Ошибка при получении статуса автозапуска', { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для Media Inspector Service
ipcMain.handle('media:inspect', async (event, filePath) => {
  const check = rateLimiter.check('media:inspect');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media:inspect');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на инспекцию медиафайла: ${filePath}`);
  try {
    const meta = mediaInspectorService.inspectMedia(filePath);
    if (meta) {
      return { success: true, meta };
    } else {
      return { success: false, error: 'Unsupported media type' };
    }
  } catch (error) {
    log.error(`Ошибка при инспекции медиафайла`, { error: error.message, filePath });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media:inspect-multiple', async (event, filePaths) => {
  const check = rateLimiter.check('media:inspect-multiple');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media:inspect-multiple');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на инспекцию ${filePaths?.length || 0} медиафайлов`);
  try {
    const metas = mediaInspectorService.inspectMultiple(filePaths);
    return { success: true, metas };
  } catch (error) {
    log.error(`Ошибка при инспекции медиафайлов`, { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media:inspect-image', async (event, filePath) => {
  const check = rateLimiter.check('media:inspect-image');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media:inspect-image');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на инспекцию изображения: ${filePath}`);
  try {
    const meta = mediaInspectorService.inspectImage(filePath);
    if (meta) {
      return { success: true, meta };
    } else {
      return { success: false, error: 'Failed to inspect image' };
    }
  } catch (error) {
    log.error(`Ошибка при инспекции изображения`, { error: error.message, filePath });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media:inspect-video', async (event, filePath) => {
  const check = rateLimiter.check('media:inspect-video');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media:inspect-video');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на инспекцию видео: ${filePath}`);
  try {
    const meta = mediaInspectorService.inspectVideo(filePath);
    if (meta) {
      return { success: true, meta };
    } else {
      return { success: false, error: 'Failed to inspect video' };
    }
  } catch (error) {
    log.error(`Ошибка при инспекции видео`, { error: error.message, filePath });
    return { success: false, error: error.message };
  }
});

// IPC обработчик для выбора файлов через диалог
ipcMain.handle('dialog:select-files', async (event, options) => {
  const check = rateLimiter.check('dialog:select-files');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для dialog:select-files');
    return { success: false, error: 'Rate limit exceeded' };
  }

  const { dialog } = electron;

  try {
    const result = await dialog.showOpenDialog(mainWindow, options);
    return result;
  } catch (error) {
    log.error('Ошибка при выборе файлов', { error: error.message });
    return { canceled: true, filePaths: [] };
  }
});

// IPC обработчики для Media Store Service
ipcMain.handle('media-store:add', async (event, sourcePath) => {
  const check = rateLimiter.check('media-store:add');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media-store:add');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на добавление медиафайла: ${sourcePath}`);
  try {
    const mediaItem = await mediaStoreService.addMedia(sourcePath);
    if (mediaItem) {
      return { success: true, media: mediaItem };
    } else {
      return { success: false, error: 'Failed to add media' };
    }
  } catch (error) {
    log.error('Ошибка при добавлении медиафайла', { error: error.message, path: sourcePath });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:add-multiple', async (event, sourcePaths) => {
  const check = rateLimiter.check('media-store:add-multiple');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media-store:add-multiple');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на добавление ${sourcePaths?.length || 0} медиафайлов`);
  try {
    const mediaItems = await mediaStoreService.addMultipleMedia(sourcePaths);
    return { success: true, media: mediaItems };
  } catch (error) {
    log.error('Ошибка при добавлении медиафайлов', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:get', async (event, id) => {
  const check = rateLimiter.check('media-store:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media-store:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на получение медиафайла: ${id}`);
  try {
    const result = await mediaStoreService.getMedia(id);
    return result;
  } catch (error) {
    log.error('Ошибка при получении медиафайла', { error: error.message, id });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:get-all', async () => {
  const check = rateLimiter.check('media-store:get-all');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media-store:get-all');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на получение всех медиафайлов');
  try {
    const result = await mediaStoreService.getAllMedia();
    return result;
  } catch (error) {
    log.error('Ошибка при получении всех медиафайлов', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:delete', async (event, id) => {
  const check = rateLimiter.check('media-store:delete');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media-store:delete');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на удаление медиафайла: ${id}`);
  try {
    const deleted = await mediaStoreService.deleteMedia(id);
    return { success: deleted };
  } catch (error) {
    log.error('Ошибка при удалении медиафайла', { error: error.message, id });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:cleanup', async (event, usedIds) => {
  const check = rateLimiter.check('media-store:cleanup');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media-store:cleanup');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на очистку неиспользуемых медиафайлов`);
  try {
    const deletedCount = await mediaStoreService.cleanupUnusedMedia(usedIds);
    return { success: true, deletedCount };
  } catch (error) {
    log.error('Ошибка при очистке неиспользуемых медиафайлов', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('media-store:stats', async () => {
  const check = rateLimiter.check('media-store:stats');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media-store:stats');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на статистику media store');
  try {
    const stats = await mediaStoreService.getStats();
    return { success: true, stats };
  } catch (error) {
    log.error('Ошибка при получении статистики', { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчик для выбора медиафайла (изображение или видео)
ipcMain.handle('media:pick', async () => {
  const check = rateLimiter.check('media:pick');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media:pick');
    return null;
  }

  const { dialog } = electron;

  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [
        {
          name: 'Media',
          extensions: [
            'jpg', 'jpeg', 'png',
            'mp4', 'mov', 'webm', 'mkv'
          ]
        }
      ]
    });

    if (result.canceled || !result.filePaths.length) {
      return null;
    }

    return result.filePaths[0];
  } catch (error) {
    log.error('Ошибка при выборе медиафайла', { error: error.message });
    return null;
  }
});

// IPC обработчик для выбора нескольких медиафайлов (изображения и видео)
ipcMain.handle('media:pickMultiple', async () => {
  const check = rateLimiter.check('media:pickMultiple');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для media:pickMultiple');
    return { canceled: true, filePaths: [] };
  }

  const { dialog } = electron;

  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Изображения',
          extensions: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp']
        },
        {
          name: 'Видео',
          extensions: ['mp4', 'mov', 'avi', 'mkv', 'webm']
        },
        {
          name: 'Все файлы',
          extensions: ['*']
        }
      ]
    });

    return result;
  } catch (error) {
    log.error('Ошибка при выборе медиафайлов', { error: error.message });
    return { canceled: true, filePaths: [] };
  }
});

// IPC обработчики для Telegram Bot API
ipcMain.handle('telegram:auth:set-token', async (event, token) => {
  const check = rateLimiter.check('telegram:auth:set-token');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для telegram:auth:set-token');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на установку токена Telegram бота');
  try {
    const result = await telegramAuthService.setBotToken(token);
    return result;
  } catch (error) {
    log.error('Ошибка при установке токена Telegram бота', { error: error.message });
    return { success: false, error: error.message };
  }
});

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
    log.error('Ошибка при получении статуса Telegram авторизации', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('telegram:auth:logout', async () => {
  const check = rateLimiter.check('telegram:auth:logout');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для telegram:auth:logout');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Выход из Telegram');
  try {
    await telegramAuthService.logout();
    return { success: true };
  } catch (error) {
    log.error('Ошибка при выходе из Telegram', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('telegram:chats:get', async () => {
  const check = rateLimiter.check('telegram:chats:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для telegram:chats:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на получение чатов Telegram');
  try {
    const chats = await telegramAuthService.getChats();
    return { success: true, chats };
  } catch (error) {
    log.error('Ошибка при получении чатов Telegram', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('telegram:chats:getById', async (event, chatId) => {
  const check = rateLimiter.check('telegram:chats:getById');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для telegram:chats:getById');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на получение чата Telegram по ID', { chatId });
  try {
    const chat = await telegramAuthService.getChatById(chatId);
    if (!chat) {
      return { success: false, error: 'Chat not found or bot has no access' };
    }
    return { success: true, chat };
  } catch (error) {
    log.error('Ошибка при получении чата Telegram по ID', { error: error.message, chatId });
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
  
  // ДЕБАГ: Логируем targets сразу при получении через IPC
  if (postData && postData.targets) {
    log.info(`[main] ПОЛУЧЕНЫ данные через IPC для Telegram:`, {
      count: postData.targets.length,
      platforms: postData.targets.map(t => `"${t.platform}"`).join(', ')
    });
    if (postData.targets.length > 0) {
      log.info(`[main] Первый target с Telegram:', { ...postData.targets[0] }`);
    }
  }

  try {
    // ✅ ИСПРАВЛЕНИЕ: Всегда используем postData, если он передан
    // Это гарантирует, что используются актуальные targets из renderer
    let post = postData;
    
    if (postData) {
      log.info(`Используем переданные данные поста ${postId}`);
      
      // ✅ ШАГ 1: Валидируем postData
      const validationResult = validate(postSchema, postData);
      if (!validationResult.success) {
        log.error(`Невалидные данные поста ${postId}`, validationResult);
        log.error(`Детали ошибок валидации для поста ${postId}:`, {
          error: validationResult.error,
          details: validationResult.details,
          receivedData: {
            id: postData.id,
            title: postData.title,
            content: postData.content ? postData.content.substring(0, 100) : undefined,
            status: postData.status,
            targetsCount: postData.targets?.length,
            attachmentsCount: postData.attachments?.length,
            hasCreatedAt: !!postData.createdAt,
            hasUpdatedAt: !!postData.updatedAt
          }
        });
        return {
          success: false,
          error: 'Invalid post data',
          details: validationResult.details
        };
      }
      
      // ✅ ШАГ 2: Сохраняем валидированные данные в БД
      try {
        await databaseService.savePost(validationResult.value);
        post = validationResult.value;
        log.info(`Пост ${postId} сохранён в БД из переданных данных`);
      } catch (saveError) {
        log.error(`Не удалось сохранить пост ${postId}`, { error: saveError.message });
        return { success: false, error: 'Failed to save post before publishing' };
      }
    } else {
      // Если postData не передан, загружаем из БД
      post = await databaseService.getPost(postId);
      log.info(`Пост загружен из БД: ${!!post}`, { postId });
    }

    if (!post) {
      log.error(`Пост ${postId} не найден и postData не передан`);
      return { success: false, error: 'Post not found' };
    }

    log.info(`Данные поста перед публикацией`, {
      postId: post.id,
      contentLength: post.content?.length || 0,
      attachmentsCount: post.attachments?.length || 0,
      targetsCount: post.targets?.length || 0,
      status: post.status
    });

    // Публикуем пост
    const result = await telegramPublishService.publishPost(post);
    log.info(`Результат публикации`, { postId, success: result.success, error: result.error });
    return result;
  } catch (error) {
    log.error(`Ошибка при публикации поста ${postId}`, { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для OK OAuth через VK ID
ipcMain.handle('ok:auth:start', async () => {
  const check = rateLimiter.check('ok:auth:start');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для ok:auth:start');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('=== IPC: ok:auth:start called ===');
  try {
    const result = await okAuthService.startAuth();
    log.info('=== IPC: ok:auth:start result ===', { result });
    if (result.authorized) {
      log.info('OK авторизован через VK ID', { userId: result.userId, provider: result.provider });
    } else {
      log.info('OK не авторизован', { reason: result.error || result.message });
    }
    return result;
  } catch (error) {
    log.error('=== IPC: ok:auth:start error ===', { error: error.message, stack: error.stack });
    return { success: false, authorized: false, error: error.message };
  }
});

ipcMain.handle('ok:auth:status', async () => {
  const check = rateLimiter.check('ok:auth:status');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для ok:auth:status');
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const status = await okAuthService.getStatus();
    return { success: true, ...status };
  } catch (error) {
    log.error('Ошибка при получении статуса OK авторизации', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok:auth:logout', async () => {
  const check = rateLimiter.check('ok:auth:logout');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для ok:auth:logout');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Выход из OK');
  try {
    await okAuthService.logout();
    return { success: true };
  } catch (error) {
    log.error('Ошибка при выходе из OK', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok:auth:validate', async () => {
  const check = rateLimiter.check('ok:auth:validate');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для ok:auth:validate');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Валидация токена OK');
  try {
    const result = await okAuthService.validateToken();
    return result;
  } catch (error) {
    log.error('Ошибка при валидации токена OK', { error: error.message });
    return { success: false, valid: false, error: error.message };
  }
});

// IPC обработчики для OK OAuth через VK Mini App
ipcMain.on('ok-auth-result', (event, message) => {
  log.info('Получен результат авторизации OK через IPC', { type: message.type, source: 'postMessage' });
  // Передаем сообщение в okAuthService для обработки
  okAuthService.handleAuthResult(message);
});

ipcMain.on('ok-auth-preload-ready', () => {
  log.info('OK Auth Preload готов', { source: 'IPC' });
});

// IPC обработчики для OK OAuth через VK ID Widget (новый подход)
ipcMain.on('ok-widget-auth-result', (event, message) => {
  log.info('Получен результат авторизации OK через VK ID Widget', { type: message.type, source: 'VK ID Widget' });
  // Передаем сообщение в okWidgetAuthService для обработки
  okWidgetAuthService.handleAuthResult(message);
});

ipcMain.on('ok-widget-preload-ready', () => {
  log.info('OK Widget Preload готов', { source: 'IPC' });
});

ipcMain.handle('ok-widget:auth:start', async () => {
  log.info('Запуск авторизации OK через VK ID Widget');
  try {
    const result = await okWidgetAuthService.startAuth();
    return result;
  } catch (error) {
    log.error('Ошибка при запуске авторизации OK через VK ID Widget', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok-widget:status:get', async () => {
  log.info('Запрос статуса авторизации OK через VK ID Widget');
  try {
    const status = await okWidgetAuthService.getStatus();
    return status;
  } catch (error) {
    log.error('Ошибка при получении статуса OK через VK ID Widget', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok-widget:logout', async () => {
  log.info('Выход из OK через VK ID Widget');
  try {
    await okWidgetAuthService.logout();
    return { success: true };
  } catch (error) {
    log.error('Ошибка при выходе из OK через VK ID Widget', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ok:groups:get', async () => {
  const check = rateLimiter.check('ok:groups:get');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для ok:groups:get');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на получение групп OK');
  try {
    const result = await okWidgetAuthService.getGroups();
    return result;
  } catch (error) {
    log.error('Ошибка при получении групп OK', { error: error.message });
    return { success: false, groups: [], error: error.message };
  }
});

ipcMain.handle('ok:publish', async (event, postId, postData = null) => {
  const check = rateLimiter.check('ok:publish');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для ok:publish');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на публикацию поста ${postId} в OK`, { hasPostData: !!postData });
  
  // ДЕБАГ: Логируем targets сразу при получении через IPC
  if (postData && postData.targets) {
    log.info(`[main] ПОЛУЧЕНЫ данные через IPC для OK:`, {
      count: postData.targets.length,
      platforms: postData.targets.map(t => `"${t.platform}"`).join(', ')
    });
    if (postData.targets.length > 0) {
      log.info(`[main] Первый target для OK:`, { ...postData.targets[0] });
    }
  }

  try {
    // ✅ ИСПРАВЛЕНИЕ: Всегда используем postData, если он передан
    // Это гарантирует, что используются актуальные targets из renderer
    let post = postData;
    
    if (postData) {
      log.info(`Используем переданные данные поста ${postId}`);
      
      // ✅ ШАГ 1: Валидируем postData
      const validationResult = validate(postSchema, postData);
      if (!validationResult.success) {
        log.error(`Невалидные данные поста ${postId}`, validationResult);
        log.error(`Детали ошибок валидации для поста ${postId}:`, {
          error: validationResult.error,
          details: validationResult.details,
          receivedData: {
            id: postData.id,
            title: postData.title,
            content: postData.content ? postData.content.substring(0, 100) : undefined,
            status: postData.status,
            targetsCount: postData.targets?.length,
            attachmentsCount: postData.attachments?.length,
            hasCreatedAt: !!postData.createdAt,
            hasUpdatedAt: !!postData.updatedAt
          }
        });
        return {
          success: false,
          error: 'Invalid post data',
          details: validationResult.details
        };
      }
      
      // ✅ ШАГ 2: Сохраняем валидированные данные в БД
      try {
        await databaseService.savePost(validationResult.value);
        post = validationResult.value;
        log.info(`Пост ${postId} сохранён в БД из переданных данных`);
      } catch (saveError) {
        log.error(`Не удалось сохранить пост ${postId}`, { error: saveError.message });
        return { success: false, error: 'Failed to save post before publishing' };
      }
    } else {
      // Если postData не передан, загружаем из БД
      post = await databaseService.getPost(postId);
      log.info(`Пост загружен из БД: ${!!post}`, { postId });
    }

    if (!post) {
      log.error(`Пост ${postId} не найден и postData не передан`);
      return { success: false, error: 'Post not found' };
    }

    log.info(`Данные поста перед публикацией`, {
      postId: post.id,
      contentLength: post.content?.length || 0,
      attachmentsCount: post.attachments?.length || 0,
      targetsCount: post.targets?.length || 0,
      status: post.status
    });

    // Публикуем пост
    const result = await okPublishService.publishPost(post);
    log.info(`Результат публикации`, { postId, success: result.success, error: result.error });
    return result;
  } catch (error) {
    log.error(`Ошибка при публикации поста ${postId}`, { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для MAX Bot
ipcMain.handle('max:saveToken', async (event, token, botName) => {
  const check = rateLimiter.check('max:saveToken');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:saveToken');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Сохранение токена MAX бота');
  try {
    const result = await maxAuthService.saveToken(token, botName);
    
    // ЖЁСТКИЙ КОНТРОЛЬ: возвращаем результат напрямую, НЕ изменяем success
    if (result.success) {
      log.info('[MAX AUTH] Токен MAX бота сохранён успешно', { botId: result.botId, botName: result.botName });
    } else {
      log.error('[MAX AUTH] Ошибка при сохранении токена MAX бота', { error: result.error });
    }
    
    return result;
  } catch (error) {
    log.error('[MAX AUTH] Исключение при сохранении токена MAX бота', { error: error.message });
    return { success: false, error: error.message };
  }
});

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
    log.error('Ошибка при получении статуса MAX бота', { error: error.message });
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
    const result = await maxAuthService.getChats();
    return result;
  } catch (error) {
    log.error('Ошибка при получении списка чатов MAX', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:logout', async () => {
  const check = rateLimiter.check('max:logout');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:logout');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Выход из MAX бота');
  try {
    await maxAuthService.logout();
    return { success: true };
  } catch (error) {
    log.error('Ошибка при выходе из MAX бота', { error: error.message });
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
  
  // ДЕБАГ: Логируем targets сразу при получении через IPC
  if (postData && postData.targets) {
    log.info(`[main] ПОЛУЧЕНЫ данные через IPC для MAX:`, {
      count: postData.targets.length,
      platforms: postData.targets.map(t => `"${t.platform}"`).join(', ')
    });
    if (postData.targets.length > 0) {
      log.info(`[main] Первый target для MAX:`, { ...postData.targets[0] });
    }
  }

  try {
    // ✅ ИСПРАВЛЕНИЕ: Всегда используем postData, если он передан
    // Это гарантирует, что используются актуальные targets из renderer
    let post = postData;
    
    if (postData) {
      log.info(`Используем переданные данные поста ${postId}`);
      
      // ✅ ШАГ 1: Валидируем postData
      const validationResult = validate(postSchema, postData);
      if (!validationResult.success) {
        log.error(`Невалидные данные поста ${postId}`, validationResult);
        return {
          success: false,
          error: 'Invalid post data',
          details: validationResult.details
        };
      }
      
      // ✅ ШАГ 2: Сохраняем валидированные данные в БД
      try {
        await databaseService.savePost(validationResult.value);
        post = validationResult.value;
        log.info(`Пост ${postId} сохранён в БД из переданных данных`);
      } catch (saveError) {
        log.error(`Не удалось сохранить пост ${postId}`, { error: saveError.message });
        return { success: false, error: 'Failed to save post before publishing' };
      }
    } else {
      // Если postData не передан, загружаем из БД
      post = await databaseService.getPost(postId);
      log.info(`Пост загружен из БД: ${!!post}`, { postId });
    }

    if (!post) {
      log.error(`Пост ${postId} не найден и postData не передан`);
      return { success: false, error: 'Post not found' };
    }

    log.info(`Данные поста перед публикацией`, {
      postId: post.id,
      contentLength: post.content?.length || 0,
      attachmentsCount: post.attachments?.length || 0,
      targetsCount: post.targets?.length || 0,
      status: post.status
    });

    // Публикуем пост
    const result = await maxPublishService.publishPost(post);
    log.info(`Результат публикации`, { postId, success: result.success, error: result.error });
    return result;
  } catch (error) {
    log.error(`Ошибка при публикации поста ${postId} через MAX бота`, { error: error.message });
    return { success: false, error: error.message };
  }
});

// IPC обработчики для MAX Provider
ipcMain.handle('max:provider:connect', async () => {
  const check = rateLimiter.check('max:provider:connect');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:provider:connect');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на подключение MAX Provider');
  try {
    const result = await maxProvider.connect();
    
    // ЖЁСТКИЙ КОНТРОЛЬ: проверяем botId перед возвратом success: true
    if (result.success && result.botId) {
      log.info('[MAX PROVIDER] Подключение успешно', { botId: result.botId, botName: result.botName });
      return { success: true, ...result };
    } else {
      log.error('[MAX PROVIDER] Ошибка подключения: success или botId отсутствуют', { result });
      return { success: false, error: result.error || 'MAX Provider connection failed' };
    }
  } catch (error) {
    log.error('[MAX PROVIDER] Исключение при подключении', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:provider:disconnect', async () => {
  const check = rateLimiter.check('max:provider:disconnect');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:provider:disconnect');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос на отключение MAX Provider');
  try {
    const result = await maxProvider.disconnect();
    return { success: true, ...result };
  } catch (error) {
    log.error('Ошибка при отключении MAX Provider', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:provider:sendMessage', async (event, chatId, payload) => {
  const check = rateLimiter.check('max:provider:sendMessage');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:provider:sendMessage');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info(`Запрос на отправку сообщения MAX Provider в чат ${chatId}`);
  try {
    const result = await maxProvider.sendMessage(chatId, payload);
    return { success: true, ...result };
  } catch (error) {
    log.error('Ошибка при отправке сообщения MAX Provider', { error: error.message });
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:provider:getStatus', async () => {
  const check = rateLimiter.check('max:provider:getStatus');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для max:provider:getStatus');
    return { success: false, error: 'Rate limit exceeded' };
  }

  log.info('Запрос статуса MAX Provider');
  try {
    const status = maxProvider.getStatus();
    
    // ЖЁСТКИЙ КОНТРОЛЬ: connected === true ТОЛЬКО если botId существует
    const isConnected = status.connected && status.botId !== null && status.botId !== undefined;
    
    return {
      success: true,
      status: {
        ...status,
        connected: isConnected
      }
    };
  } catch (error) {
    log.error('[MAX PROVIDER] Ошибка при получении статуса', { error: error.message });
    return { success: false, error: error.message };
  }
});

// Подписка на входящие сообщения MAX Provider
// Используем IPC event для отправки сообщений в renderer
maxProvider.onMessage((message) => {
  log.info('Входящее сообщение от MAX Provider', {
    messageId: message.id,
    chatId: message.chatId
  });
  
  // Отправляем сообщение в renderer через IPC event
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('max:provider:message', message);
  }
});

log.info('Main process загружен');
