/**
 * OK Auth Service - Авторизация для Одноклассников через VK Mini App
 *
 * ВАЖНО: Авторизация OK выполняется через VK Mini App (vk.com/app512005050968).
 * Electron открывает VK Mini App напрямую.
 * Backend используется ТОЛЬКО как OAuth сервис (redirect_uri + token exchange).
 *
 * Mini App отправляет результат авторизации через postMessage.
 *
 * API CONTRACT: vk-mini-app-ok-auth/docs/API_CONTRACT.md
 *
 * Статус авторизации OK определяется по:
 * - Наличию userId в БД
 * - Наличию accessToken и sessionSecret
 *
 * ВАЖНО: OK авторизован ТОЛЬКО если есть userId, accessToken и sessionSecret.
 *
 * ⚠️ ВАЖНО: VK Mini App должен быть развернут на публичном HTTPS домене.
 * Redirect URI в настройках OK приложения должен совпадать с backend URL.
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
    console.log(`[OK AUTH INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[OK AUTH ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[OK AUTH WARN] ${new Date().toISOString()} - ${message}`, safeData);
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
 * Валидация сообщения авторизации OK
 * @param {Object} message - Сообщение от Mini App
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
      typeof payload.sessionSecret === 'string' &&
      typeof payload.expiresAt === 'number' &&
      payload.expiresAt > Date.now() / 1000
    );
  }

  // Валидация ошибки
  if (message.type === 'OK_AUTH_ERROR') {
    const error = message.error;
    const validCodes = ['access_denied', 'oauth_failed', 'internal_error'];
    return (
      error &&
      validCodes.includes(error.code) &&
      typeof error.message === 'string'
    );
  }

  log.warn('Невалидное сообщение: неизвестный тип', { type: message.type });
  return false;
}

/**
 * Сервис авторизации OK через VK Mini App
 */
class OKAuthService {
  constructor() {
    this.authWindow = null;
    this.authPromise = null;
    this.authResolve = null;
    this.authReject = null;
  }

  /**
   * Запуск процесса авторизации OK через VK Mini App
   * Открывает модальное окно с Mini App и ждёт результат через postMessage
   *
   * @returns {Promise<Object>} Результат авторизации
   */
  async startAuth() {
    // 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ: Проверка вызова метода
    console.log('[OK AUTH SERVICE] startAuth() called!');
    
    log.info('Запуск авторизации OK через VK Mini App...');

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

    // Открываем окно VK Mini App
    this.openAuthWindow();

    try {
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
   * Открытие окна авторизации OK Mini App
   */
  openAuthWindow() {
    log.info('Открытие окна OK Mini App для авторизации...');

    // URL VK Mini App (app512005050968)
    // ⚠️ ВАЖНО: Electron открывает VK Mini App напрямую
    // Backend используется ТОЛЬКО как OAuth сервис (redirect_uri + token exchange)
    // Добавляем параметры для интеграции с родительским приложением
    const miniAppUrl = 'https://vk.com/app512005050968?vk_platform=desktop_web&vk_ref=smm_phoenix';

    const preloadPath = path.join(__dirname, 'ok-auth-preload.js');
    log.info('Путь к preload скрипту:', { path: preloadPath, exists: require('fs').existsSync(preloadPath) });

    this.authWindow = new BrowserWindow({
      width: 500,
      height: 700,
      modal: true,
      parent: BrowserWindow.getAllWindows()[0],
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        enableRemoteModule: false,
        preload: preloadPath
      },
      title: 'Авторизация OK',
      show: false // Сначала скрываем окно, чтобы избежать мерцания
    });

    // Загружаем OK Mini App
    this.authWindow.loadURL(miniAppUrl);

    // Показываем окно после загрузки
    this.authWindow.once('ready-to-show', () => {
      this.authWindow.show();
      log.info('Окно OK Mini App показано');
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

    // 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ: Слушаем навигацию для отслеживания custom scheme
    this.authWindow.webContents.on('will-navigate', (event, url) => {
      log.info('Окно авторизации: навигация на URL', { url });
      
      // Проверяем, не является ли URL нашим custom scheme
      if (url.startsWith('smmphoenix://')) {
        log.info('Обнаружен custom scheme URL', { url });
        // Отменяем навигацию, чтобы окно не закрылось
        event.preventDefault();
      }
    });

    // Обрабатываем закрытие окна пользователем
    this.authWindow.on('closed', () => {
      log.warn('Окно авторизации закрыто');
      
      // ⚠️ ВАЖНО: Не отклоняем Promise сразу, даем время для обработки custom scheme
      // Если Promise уже разрешен или отклонен, ничего не делаем
      if (this.authResolve || this.authReject) {
        // Добавляем задержку, чтобы custom scheme успел сработать
        setTimeout(() => {
          if (this.authReject) {
            log.warn('Promise еще не разрешен, отклоняем с ошибкой');
            this.authReject(new Error('Авторизация отменена пользователем'));
          }
        }, 500);
      }
      
      this.authWindow = null;
    });

    log.info('Окно OK Mini App открыто');
  }

  /**
   * Обработка результата авторизации от Mini App
   * Вызывается из preload скрипта при получении postMessage или из custom scheme handler
   *
   * @param {Object} message - Сообщение от Mini App
   */
  handleAuthResult(message) {
    log.info('Получен результат авторизации', { type: message.type, source: 'postMessage or custom scheme' });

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

    // Обработка ошибки авторизации
    if (message.type === 'OK_AUTH_ERROR') {
      const error = message.error;
      log.warn('OK_AUTH_ERROR получен', { code: error.code, message: error.message });

      // Уведомляем renderer процесс об ошибке
      notifyRenderer('ok-auth-error', {
        provider: 'ok',
        error: error.message,
        code: error.code,
        authorized: false
      });

      if (this.authReject) {
        this.authReject(new Error(error.message));
        // Очищаем ссылки на Promise
        this.authResolve = null;
        this.authReject = null;
      }
      this.closeAuthWindow();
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
      sessionSecret: authData.sessionSecret,
      expiresAt: authData.expiresAt,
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

      // OK авторизован, если есть userId, accessToken и sessionSecret
      const isOkAuthorized = !!(token &&
        typeof token.userId === 'string' && token.userId.trim() !== '' &&
        typeof token.accessToken === 'string' && token.accessToken.trim() !== '' &&
        typeof token.sessionSecret === 'string' && token.sessionSecret.trim() !== '');

      if (!isOkAuthorized) {
        const reason = !token
          ? 'OK не авторизован (нет токена)'
          : !token.userId
          ? 'OK не авторизован (нет userId)'
          : !token.accessToken
          ? 'OK не авторизован (нет accessToken)'
          : 'OK не авторизован (нет sessionSecret)';

        log.info('OK не авторизован', { reason, token: !!token, userId: token?.userId });

        return {
          success: true,
          authorized: false,
          userId: null,
          firstName: null,
          lastName: null,
          provider: token?.provider || null,
          platform: 'ok',
          message: reason
        };
      }

      log.info('Статус OK проверен', {
        provider: token.provider,
        authorized: true,
        userId: token.userId
      });

      return {
        success: true,
        authorized: true,
        userId: token.userId,
        firstName: token.firstName || null,
        lastName: token.lastName || null,
        provider: token.provider || 'ok',
        platform: 'ok',
        message: 'OK авторизован'
      };
    } catch (error) {
      log.error('Ошибка при получении статуса OK', { error: error.message });
      return {
        success: true,
        authorized: false,
        userId: null,
        firstName: null,
        lastName: null,
        provider: null,
        error: error.message,
        platform: 'ok',
        message: `Ошибка при проверке статуса: ${error.message}`
      };
    }
  }

  /**
   * Получение токена из БД
   * @returns {Promise<Object|null>} Данные токена или null
   */
  async getToken() {
    try {
      const token = await databaseService.getToken('ok');
      return token;
    } catch (error) {
      log.error('Ошибка при получении токена', { error: error.message });
      throw error;
    }
  }

  /**
   * Проверка авторизации
   * OK авторизован, если есть userId, accessToken и sessionSecret
   *
   * @returns {Promise<boolean>} true если авторизован
   */
  async isAuthorized() {
    try {
      const token = await this.getToken();
      return !!(token &&
        typeof token.userId === 'string' && token.userId.trim() !== '' &&
        typeof token.accessToken === 'string' && token.accessToken.trim() !== '' &&
        typeof token.sessionSecret === 'string' && token.sessionSecret.trim() !== '');
    } catch (error) {
      log.error('Ошибка при проверке авторизации', { error: error.message });
      return false;
    }
  }

  /**
   * Получение групп пользователя OK
   * ВАЖНО: OK API недоступен.
   * Публикация в OK доступна только через VK Mini App.
   *
   * @returns {Promise<Object>} Результат с пустым списком
   */
  async getGroups() {
    log.warn('OK API недоступен. Публикация в OK доступна только через VK Mini App.');
    return {
      success: true,
      groups: [],
      message: 'OK API недоступен. Публикация в OK доступна только через VK Mini App.'
    };
  }

  /**
   * Обработка результата авторизации через custom scheme (fallback)
   * Вызывается из main process при получении redirect через smmphoenix://ok-auth
   *
   * @param {string} payload - Закодированный payload с данными авторизации
   */
  handleCustomSchemeRedirect(payload) {
    log.info('Получен результат авторизации OK через custom scheme', { payloadLength: payload?.length });

    try {
      // Декодируем payload
      const decodedPayload = Buffer.from(payload, 'base64').toString('utf8');
      log.info('Payload декодирован', { decodedLength: decodedPayload?.length });
      
      const result = JSON.parse(decodedPayload);
      log.info('Payload распарсен', { provider: result.provider, hasUserId: !!result.userId });

      // Формируем сообщение в формате API контракта
      const message = {
        type: 'OK_AUTH_SUCCESS',
        version: 1,
        payload: {
          provider: result.provider,
          userId: result.userId,
          accessToken: result.accessToken,
          sessionSecret: result.sessionSecret,
          expiresAt: result.expiresAt
        }
      };

      log.info('Сообщение сформировано для обработки', { type: message.type, hasPayload: !!message.payload });

      // Обрабатываем результат авторизации
      this.handleAuthResult(message);

    } catch (error) {
      log.error('Ошибка при обработке custom scheme redirect', { error: error.message, stack: error.stack });
      
      // Отправляем ошибку через Promise
      if (this.authReject) {
        this.authReject(new Error('Ошибка обработки данных авторизации'));
      }
      this.closeAuthWindow();
    }
  }

  /**
   * Валидация токена OK через API
   * @returns {Promise<Object>} Результат валидации
   */
  async validateToken() {
    log.info('Валидация токена OK...');

    try {
      const token = await this.getToken();
      if (!token) {
        log.warn('Токен OK не найден для валидации');
        return {
          success: false,
          valid: false,
          reason: 'Токен не найден'
        };
      }

      // Проверяем срок действия токена
      if (token.expiresAt && token.expiresAt < Date.now() / 1000) {
        log.warn('Токен OK истек', { expiresAt: token.expiresAt, now: Date.now() / 1000 });
        return {
          success: false,
          valid: false,
          reason: 'Токен истек'
        };
      }

      // Проверяем наличие необходимых полей
      if (!token.accessToken || !token.sessionSecret) {
        log.warn('Токен OK не содержит необходимых полей', {
          hasAccessToken: !!token.accessToken,
          hasSessionSecret: !!token.sessionSecret
        });
        return {
          success: false,
          valid: false,
          reason: 'Токен не содержит необходимых полей'
        };
      }

      // Проверяем токен через OK API (опционально, для проверки валидности)
      try {
        const crypto = require('crypto');
        const params = {
          application_key: process.env.OK_PUBLIC_KEY,
          method: 'users.getCurrentUser',
          format: 'json',
          access_token: token.accessToken
        };

        // Формируем подпись MD5
        const sortedKeys = Object.keys(params).sort();
        const signString = sortedKeys
          .map(key => `${key}=${params[key]}`)
          .join('');
        
        const signStringWithSecret = signString + token.sessionSecret;
        const signature = crypto
          .createHash('md5')
          .update(signStringWithSecret)
          .digest('hex');

        const urlParams = new URLSearchParams({
          ...params,
          sig: signature
        });
        const url = `https://api.ok.ru/fb.do?${urlParams.toString()}`;
        
        const response = await fetch(url);
        const data = await response.json();

        if (data.error_code) {
          log.warn('Токен OK не валиден', { errorCode: data.error_code, errorMsg: data.error_msg });
          return {
            success: false,
            valid: false,
            reason: `Ошибка API: ${data.error_msg || data.error_code}`
          };
        }

        log.info('Токен OK валиден', { userId: data.uid || token.userId });
        return {
          success: true,
          valid: true,
          userId: data.uid || token.userId,
          expiresAt: token.expiresAt
        };
      } catch (error) {
        log.error('Ошибка при проверке токена через OK API', { error: error.message });
        // Если не удалось проверить через API, считаем токен валидным, если срок действия не истек
        return {
          success: true,
          valid: true,
          userId: token.userId,
          expiresAt: token.expiresAt,
          warning: 'Не удалось проверить через API, проверка по сроку действия'
        };
      }
    } catch (error) {
      log.error('Ошибка при валидации токена OK', { error: error.message });
      return {
        success: false,
        valid: false,
        reason: `Ошибка валидации: ${error.message}`
      };
    }
  }

  /**
   * Выход из системы (удаление токенов OK)
   * @returns {Promise<Object>} Результат выхода
   */
  async logout() {
    log.info('Выход из OK...');

    try {
      await databaseService.deleteToken('ok');
      log.info('Токены OK удалены');
      return { success: true, platform: 'ok' };
    } catch (error) {
      log.error('Ошибка при выходе', { error: error.message });
      throw error;
    }
  }
}

// Экспортируем экземпляр сервиса
module.exports = new OKAuthService();
