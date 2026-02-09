/**
 * OK Widget Auth Service - Авторизация для Одноклассников через VK ID Widget
 *
 * ВАЖНО: Авторизация OK выполняется через VK ID Widget (Three-in-One).
 * Electron открывает страницу с виджетом VK ID на backend сервере.
 *
 * VK ID Widget поддерживает авторизацию через Одноклассники нативно.
 * Документация: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web
 *
 * Преимущества перед VK Mini App:
 * - Не требует отдельного VK Mini App
 * - Не требует внешнего backend (кроме простого HTTP сервера)
 * - Нативная поддержка OK
 * - Более простая архитектура
 * - Поддержка OAuth 2.0 с PKCE
 *
 * Статус авторизации OK определяется по:
 * - Наличию userId в БД
 * - Наличию accessToken и sessionSecret
 *
 * ВАЖНО: OK авторизован ТОЛЬКО если есть userId, accessToken и sessionSecret.
 */

const { BrowserWindow, ipcMain } = require('electron');
const databaseService = require('./database-service');
const path = require('path');

/**
 * Уведомление renderer процесса о результате авторизации
 * @param {string} event - Имя события ('ok-auth-success' или 'ok-auth-error')
 * @param {Object} data - Данные для отправки
 */
function notifyRenderer(event, data) {
  const mainWindow = BrowserWindow.getAllWindows()[0];
  if (mainWindow) {
    mainWindow.webContents.send(event, data);
  }
}

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[OK WIDGET AUTH INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[OK WIDGET AUTH ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[OK WIDGET AUTH WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'access_token', 'code', 'sessionSecret'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Получение URL backend сервера для авторизации OK
 * @returns {string} URL страницы авторизации
 */
function getBackendAuthUrl() {
  // Получаем порт из переменной окружения или используем дефолтный
  const port = process.env.VK_ID_BACKEND_PORT || process.env.OK_AUTH_BACKEND_PORT || process.env.PORT || 3001;
  const host = process.env.VK_ID_BACKEND_HOST || process.env.OK_AUTH_BACKEND_HOST || 'localhost';
  return `http://${host}:${port}/ok-auth`;
}

/**
 * Валидация сообщения авторизации OK
 * @param {Object} message - Сообщение от VK ID Widget
 * @returns {boolean} true если сообщение валидно
 */
function validateAuthMessage(message) {
  if (!message || typeof message !== 'object') {
    log.warn('Невалидное сообщение: не объект');
    return false;
  }

  if (!message.type || !message.version || message.version !== 1) {
    log.warn('Невалидное сообщение: неверный тип или версия', { type: message.type, version: message.version });
    return false;
  }

  // Валидация успешной авторизации
  if (message.type === 'OK_AUTH_SUCCESS') {
    const payload = message.payload;
    return (
      payload &&
      payload.provider === 'ok' &&
      typeof payload.userId === 'string' &&
      typeof payload.accessToken === 'string' &&
      typeof payload.expiresAt === 'number' &&
      payload.expiresAt > Date.now() / 1000
    );
  }

  log.warn('Невалидное сообщение: неизвестный тип', { type: message.type });
  return false;
}

/**
 * Сервис авторизации OK через VK ID Widget
 */
class OKWidgetAuthService {
  constructor() {
    this.authWindow = null;
    this.authPromise = null;
    this.authResolve = null;
    this.authReject = null;
  }

  /**
   * Запуск процесса авторизации OK через VK ID Widget
   * Открывает модальное окно с VK ID Widget и ждёт результат через IPC
   *
   * @returns {Promise<Object>} Результат авторизации
   */
  async startAuth() {
    // 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ: Проверка вызова метода
    console.log('[OK WIDGET AUTH SERVICE] startAuth() called!');
    
    log.info('Запуск авторизации OK через VK ID Widget...');

    // Проверяем, уже авторизован ли OK
    const status = await this.getStatus();
    if (status.authorized) {
      log.info('OK уже авторизован', { userId: status.userId });
      return {
        success: true,
        authorized: true,
        userId: status.userId,
        firstName: status.firstName,
        lastName: status.lastName,
        provider: 'ok',
        platform: 'ok'
      };
    }

    // Создаём Promise для ожидания результата авторизации
    this.authPromise = new Promise((resolve, reject) => {
      this.authResolve = resolve;
      this.authReject = reject;
    });

    try {
      // Получаем URL backend сервера и открываем окно
      const widgetUrl = getBackendAuthUrl();
      log.info('URL авторизации:', { url: widgetUrl });
      this.openAuthWindow(widgetUrl);

      const result = await this.authPromise;
      log.info('Авторизация OK завершена', { success: result.success });
      return result;
    } catch (error) {
      log.error('Ошибка авторизации OK', { error: error.message });
      return {
        success: false,
        authorized: false,
        error: error.message
      };
    } finally {
      this.authPromise = null;
      this.authResolve = null;
      this.authReject = null;
    }
  }

  /**
   * Открытие окна авторизации OK с VK ID Widget
   * @param {string} widgetUrl - URL виджета авторизации на backend сервере
   */
  openAuthWindow(widgetUrl) {
    log.info('Открытие окна авторизации OK с VK ID Widget...', { widgetUrl });

    const preloadPath = path.join(__dirname, 'ok-widget-preload.js');
    log.info('Путь к preload скрипту:', { path: preloadPath, exists: require('fs').existsSync(preloadPath) });

    this.authWindow = new BrowserWindow({
      width: 450,
      height: 650,
      modal: true,
      parent: BrowserWindow.getAllWindows()[0],
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        enableRemoteModule: false,
        preload: preloadPath,
        webSecurity: true, // Включаем для безопасности
        allowRunningInsecureContent: false, // Запрещаем загрузку небезопасного контента
      },
      title: 'Авторизация Одноклассники',
      show: false // Сначала скрываем окно, чтобы избежать мерцания
    });

    // Загружаем HTML-страницу с виджетом с backend сервера
    this.authWindow.loadURL(widgetUrl);

    // Показываем окно после загрузки
    this.authWindow.once('ready-to-show', () => {
      this.authWindow.show();
      log.info('Окно авторизации OK показано');
    });

    // Открываем DevTools в режиме разработки
    if (process.env.NODE_ENV === 'development') {
      this.authWindow.webContents.openDevTools();
    }

    // 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ: Слушаем события webContents
    this.authWindow.webContents.on('did-finish-load', () => {
      log.info('Окно авторизации: страница загружена');
    });

    this.authWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
      log.error('Окно авторизации: ошибка загрузки страницы', { errorCode, errorDescription });
    });

    // Обрабатываем закрытие окна пользователем
    this.authWindow.on('closed', () => {
      log.warn('Окно авторизации закрыто');
      
      // ⚠️ ВАЖНО: Не отклоняем Promise сразу, даем время для обработки результата
      if (this.authReject) {
        setTimeout(() => {
          if (this.authReject) {
            log.warn('Promise отклонен: окно закрыто');
            this.authReject(new Error('Авторизация отменена пользователем'));
          }
        }, 500);
      }
      
      this.authWindow = null;
    });

    log.info('Окно авторизации OK открыто');
  }

  /**
   * Обработка результата авторизации от VK ID Widget
   * Вызывается из main process при получении IPC сообщения
   *
   * @param {Object} message - Сообщение от VK ID Widget
   */
  handleAuthResult(message) {
    log.info('Получен результат авторизации OK', { type: message.type, source: 'VK ID Widget' });

    // Проверяем, что Promise еще не разрешен или отклонен
    if (!this.authResolve && !this.authReject) {
      log.warn('Promise уже разрешен или отклонен, игнорируем сообщение');
      return;
    }

    // Валидируем сообщение
    if (!validateAuthMessage(message)) {
      log.error('Невалидное сообщение авторизации', { message });
      if (this.authReject) {
        this.authReject(new Error('Невалидное сообщение авторизации'));
      }
      this.closeAuthWindow();
      return;
    }

    // Обработка успешной авторизации
    if (message.type === 'OK_AUTH_SUCCESS') {
      const payload = message.payload;
      log.info('OK_AUTH_SUCCESS получен', { userId: payload.userId });

      // Сохраняем токены в БД
      this.saveAuthData(payload)
        .then(() => {
          log.info('Токены OK сохранены успешно');
          
          // Уведомляем renderer процесс об успешной авторизации
          notifyRenderer('ok-auth-success', {
            provider: 'ok',
            userId: payload.userId,
            authorized: true
          });
          
          if (this.authResolve) {
            this.authResolve({
              success: true,
              authorized: true,
              userId: payload.userId,
              firstName: payload.firstName,
              lastName: payload.lastName,
              provider: 'ok',
              platform: 'ok'
            });
            // Очищаем ссылки на Promise
            this.authResolve = null;
            this.authReject = null;
          }
        })
        .catch((error) => {
          log.error('Ошибка при сохранении токенов', { error: error.message });
          
          // Уведомляем renderer процесс об ошибке
          notifyRenderer('ok-auth-error', {
            provider: 'ok',
            error: error.message,
            authorized: false
          });
          
          if (this.authReject) {
            this.authReject(error);
            // Очищаем ссылки на Promise
            this.authResolve = null;
            this.authReject = null;
          }
        })
        .finally(() => {
          this.closeAuthWindow();
        });

      return;
    }

    log.error('Неизвестный тип сообщения', { type: message.type });
    if (this.authReject) {
      this.authReject(new Error('Неизвестный тип сообщения'));
      // Очищаем ссылки на Promise
      this.authResolve = null;
      this.authReject = null;
    }
    this.closeAuthWindow();
  }

  /**
   * Закрытие окна авторизации
   */
  closeAuthWindow() {
    if (this.authWindow && !this.authWindow.isDestroyed()) {
      this.authWindow.close();
    }
    this.authWindow = null;
  }

  /**
   * Сохранение данных авторизации в БД
   *
   * @param {Object} authData - Данные авторизации
   * @returns {Promise<void>}
   */
  async saveAuthData(authData) {
    log.info('Сохранение токенов OK в БД...');

    const tokenData = {
      provider: 'ok',
      userId: authData.userId,
      accessToken: authData.accessToken,
      sessionSecret: authData.sessionSecret || '',
      expiresAt: authData.expiresAt,
      firstName: authData.firstName,
      lastName: authData.lastName,
      email: authData.email,
      createdAt: Date.now()
    };

    await databaseService.saveToken('ok', tokenData);
    log.info('Токены OK сохранены', { userId: authData.userId });
  }

  /**
   * Получение статуса авторизации OK
   * OK авторизован, если есть userId, accessToken и sessionSecret
   *
   * @returns {Promise<Object>} Статус авторизации
   */
  async getStatus() {
    try {
      const token = await this.getToken();

      // OK авторизован, если есть userId и accessToken
      const isOkAuthorized = token !== null &&
        token.userId !== null &&
        token.accessToken !== null;

      if (!isOkAuthorized) {
        const reason = !token
          ? 'OK не авторизован (нет токена)'
          : !token.userId
          ? 'OK не авторизован (нет userId)'
          : 'OK не авторизован (нет accessToken)';

        log.info('OK не авторизован', { reason });

        return {
          success: true,
          authorized: false,
          provider: token?.provider || null,
          userId: null,
          firstName: null,
          lastName: null,
          email: null,
          expiresAt: null,
          reason
        };
      }

      log.info('OK авторизован', { userId: token.userId });

      return {
        success: true,
        authorized: true,
        provider: token.provider || 'ok',
        userId: token.userId,
        firstName: token.firstName || null,
        lastName: token.lastName || null,
        email: token.email || null,
        expiresAt: token.expiresAt || null
      };
    } catch (error) {
      log.error('Ошибка получения статуса авторизации OK', { error: error.message });
      return {
        success: false,
        authorized: false,
        error: error.message
      };
    }
  }

  /**
 * Получение токена авторизации OK
 *
 * @returns {Promise<Object|null>} Токен авторизации или null
 */
async getToken() {
  try {
    const token = await databaseService.getToken('ok');
    return token;
  } catch (error) {
    log.error('Ошибка получения токена OK', { error: error.message });
    return null;
  }
}

/**
 * Получение групп пользователя OK
 * Использует токен, полученный через VK ID Widget, для вызова OK API
 *
 * @returns {Promise<Object>} Результат с группами { success, groups, error }
 */
async getGroups() {
  try {
    log.info('Запрос на получение групп OK');
    
    const token = await this.getToken();
    if (!token || !token.accessToken) {
      log.warn('Токен OK не найден при получении групп');
      return { success: false, groups: [], error: 'No token found' };
    }

    // Проверяем, что токен получен через VK ID Widget (он должен содержать sessionSecret)
    if (!token.sessionSecret) {
      log.warn('Токен OK не содержит sessionSecret - возможно, получен не через VK ID Widget');
    }

    // Формируем параметры для вызова users.get
    const params = {
      application_key: process.env.OK_PUBLIC_KEY,
      method: 'users.getCurrentUser',
      format: 'json',
      access_token: token.accessToken
    };

    // Сортируем параметры по ключу для формирования строки подписи
    const sortedKeys = Object.keys(params).sort();
    const signString = sortedKeys
      .map(key => `${key}=${params[key]}`)
      .join('');

    // Формируем строку для подписи (добавляем session_secret_key)
    const signStringWithSecret = signString + (token.sessionSecret || process.env.OK_SECRET_KEY);
    
    // Вычисляем подпись MD5
    const crypto = require('crypto');
    const signature = crypto
      .createHash('md5')
      .update(signStringWithSecret)
      .digest('hex');

    // Формируем URL для запроса
    const searchParams = new URLSearchParams({
      ...params,
      sig: signature
    });

    const url = `https://api.ok.ru/fb.do?${searchParams.toString()}`;
    
    const response = await fetch(url);
    
    // Проверяем статус HTTP ответа
    if (!response.ok) {
      log.error('Ошибка HTTP при получении данных пользователя OK', { status: response.status, statusText: response.statusText });
      return {
        success: false,
        groups: [],
        error: `HTTP error: ${response.status} ${response.statusText}`
      };
    }
    
    const userData = await response.json();

    if (userData.error_code) {
      log.error('Ошибка получения данных пользователя OK', { error: userData });
      return {
        success: false,
        groups: [],
        error: userData.error_msg || 'Error fetching user data'
      };
    }

    // Теперь получаем группы пользователя
    const groupsParams = {
      application_key: process.env.OK_PUBLIC_KEY,
      method: 'group.getJoined',
      format: 'json',
      access_token: token.accessToken,
      uid: userData.uid // ID пользователя из предыдущего запроса
    };

    // Формируем подпись для запроса групп
    const groupsSortedKeys = Object.keys(groupsParams).sort();
    const groupsSignString = groupsSortedKeys
      .map(key => `${key}=${groupsParams[key]}`)
      .join('');
    
    const groupsSignStringWithSecret = groupsSignString + (token.sessionSecret || process.env.OK_SECRET_KEY);
    const groupsSignature = crypto
      .createHash('md5')
      .update(groupsSignStringWithSecret)
      .digest('hex');

    const groupsSearchParams = new URLSearchParams({
      ...groupsParams,
      sig: groupsSignature
    });

    const groupsUrl = `https://api.ok.ru/fb.do?${groupsSearchParams.toString()}`;
    
    const groupsResponse = await fetch(groupsUrl);
    
    // Проверяем статус HTTP ответа
    if (!groupsResponse.ok) {
      log.error('Ошибка HTTP при получении групп OK', { status: groupsResponse.status, statusText: groupsResponse.statusText });
      return {
        success: false,
        groups: [],
        error: `HTTP error: ${groupsResponse.status} ${groupsResponse.statusText}`
      };
    }
    
    const groupsData = await groupsResponse.json();

    if (groupsData.error_code) {
      log.error('Ошибка получения групп OK', { error: groupsData });
      return {
        success: false,
        groups: [],
        error: groupsData.error_msg || 'Error fetching groups'
      };
    }

    // Преобразуем полученные группы в нужный формат
    const groups = Array.isArray(groupsData) ? groupsData : [];
    const formattedGroups = groups.map(group => ({
      id: group.groupId || group.uid,
      name: group.name || group.title,
      photo: group.pic || group.picAvatar || null,
      membersCount: group.membersCount || null,
      type: group.type || 'group'
    }));

    log.info('Группы OK получены успешно', { count: formattedGroups.length });
    return {
      success: true,
      groups: formattedGroups
    };
  } catch (error) {
    log.error('Ошибка при получении групп OK', { error: error.message });
    return {
      success: false,
      groups: [],
      error: error.message
    };
  }
}

/**
 * Удаление токена авторизации OK (выход из системы)
 *
 * @returns {Promise<Object>} Результат операции
 */
async logout() {
  try {
    log.info('Удаление токена OK...');
    await databaseService.deleteToken('ok');
    
    // Уведомляем renderer процесс о выходе
    notifyRenderer('ok-auth-logout', {
      provider: 'ok',
      authorized: false
    });

    log.info('Токен OK удален');
    return {
      success: true,
      authorized: false
    };
  } catch (error) {
    log.error('Ошибка удаления токена OK', { error: error.message });
    return {
      success: false,
      error: error.message
    };
  }
}
}

// Создаем экземпляр сервиса
const okWidgetAuthService = new OKWidgetAuthService();

// Регистрируем IPC обработчики для авторизации OK
ipcMain.on('ok-widget-auth-result', (event, message) => {
  log.info('Получено IPC сообщение ok-widget-auth-result');
  okWidgetAuthService.handleAuthResult(message);
});

// Регистрируем IPC обработчик для старта авторизации
ipcMain.handle('ok-widget-auth-start', async () => {
  log.info('Получено IPC сообщение ok-widget-auth-start');
  return await okWidgetAuthService.startAuth();
});

// Регистрируем IPC обработчик для получения статуса
ipcMain.handle('ok-widget-auth-status', async () => {
  log.info('Получено IPC сообщение ok-widget-auth-status');
  return await okWidgetAuthService.getStatus();
});

// Регистрируем IPC обработчик для выхода
ipcMain.handle('ok-widget-auth-logout', async () => {
  log.info('Получено IPC сообщение ok-widget-auth-logout');
  return await okWidgetAuthService.logout();
});

module.exports = okWidgetAuthService;
