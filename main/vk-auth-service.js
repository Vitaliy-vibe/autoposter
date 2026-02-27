/**
 * VK Auth Service - OAuth 2.0 для VK в Electron Desktop-приложении
 *
 * Используется Implicit Flow с кастомным протоколом redirect (smmphoenix://auth)
 *
 * ПОЧЕМУ Implicit Flow:
 * - Не требует хранения client_secret (безопасно для Electron)
 * - Токен возвращается сразу в URL fragment
 * - Поддерживается VK для standalone приложений
 * - Кастомный протокол надежнее localhost (нет конфликтов портов)
 *
 * VK OAuth Documentation: https://dev.vk.com/api/access-token/implicit-flow-user
 */

const { BrowserWindow, session, protocol } = require('electron');
const databaseService = require('./database-service');
const config = require('./config');
const { createModuleLogger } = require('./logger');

// Создаём логгер для модуля
const log = createModuleLogger('VK Auth');

/**
 * Сервис авторизации VK
 * 
 * ГИБРИДНЫЙ ПОДХОД:
 * - VK Mini App: Используется VK Bridge (VKWebAppGetAuthToken)
 * - Electron Desktop: Используется OAuth 2.0 Implicit Flow
 */
class VKAuthService {
  constructor() {
    this.authWindow = null;
    this.authPromise = null;
    this.protocolRegistered = false;
    this.oauthStates = new Map(); // Хранилище state для защиты от CSRF
  }

  /**
   * Регистрация кастомного протокола для redirect
   * Примечание: протокол уже зарегистрирован в main/index.js (строки 236-247)
   * Обработчик протокола также зарегистрирован в main/index.js после app.whenReady()
   */
  registerProtocol() {
    // Протокол и обработчик уже зарегистрированы в main/index.js
    // Этот метод оставлен для совместимости API
    if (!this.protocolRegistered) {
      this.protocolRegistered = true;
      log.info('Протокол smmphoenix уже зарегистрирован в main/index.js');
    }
  }

  /**
   * Запуск процесса авторизации (ГИБРИДНЫЙ ПОДХОД)
   * @param {Object} options - Опции авторизации
   * @param {boolean} options.forceOAuth - Принудительно использовать OAuth (для Electron)
   * @returns {Promise<Object>} Результат авторизации с токеном
   */
  async startAuth(options = {}) {
    const { forceOAuth = false } = options;
    
    log.info('Запуск авторизации VK...', { forceOAuth });

    // ГИБРИДНЫЙ ПОДХОД:
    // 1. Если токен передан напрямую (от VK Bridge через renderer)
    if (options.accessToken) {
      log.info('Авторизация через токен (VK Bridge)');
      return this.authWithToken(options.accessToken, options.userId);
    }

    // 2. Проверяем, есть ли pre-configured токен в .env
    if (config.vk.accessToken) {
      log.info('Используется pre-configured токен VK');

      // Формируем данные токена из конфигурации
      const tokenData = {
        accessToken: config.vk.accessToken,
        refreshToken: null,
        expiresAt: null, // Бессрочный токен
        userId: config.vk.userId || null,
        createdAt: Date.now()
      };

      // Сохраняем токен в БД
      try {
        await this.saveToken(tokenData);

        // Получаем информацию о пользователе через VK API
        const userInfo = await this.getUserInfo();

        log.info('Pre-configured токен сохранён', { userId: tokenData.userId });

        return {
          success: true,
          userId: tokenData.userId,
          firstName: userInfo?.first_name || null,
          lastName: userInfo?.last_name || null,
          platform: 'vk'
        };
      } catch (error) {
        log.error('Ошибка при сохранении pre-configured токена', { error: error.message });
        throw error;
      }
    }

    // 3. OAuth 2.0 Implicit Flow для Electron Desktop
    if (forceOAuth || !options.useBridge) {
      log.info('Авторизация через OAuth 2.0 Implicit Flow (Electron Desktop)');
      return this.startOAuth();
    }

    // 4. По умолчанию используем OAuth для Desktop
    log.info('Авторизация через OAuth 2.0 (по умолчанию)');
    return this.startOAuth();
  }

  /**
   * Авторизация через токен (полученный от VK Bridge)
   * @param {string} accessToken - Токен доступа от VK Bridge
   * @param {number} userId - ID пользователя от VK Bridge
   * @returns {Promise<Object>} Результат авторизации
   */
  async authWithToken(accessToken, userId = null) {
    try {
      log.info('Авторизация через токен VK Bridge');

      // Формируем данные токена
      const tokenData = {
        accessToken,
        refreshToken: null,
        expiresAt: null, // Токен VK Bridge бессрочный
        userId: userId ? String(userId) : null,
        createdAt: Date.now()
      };

      // Если userId не передан, получаем через VK API
      if (!userId) {
        const userInfo = await this.getUserInfo(accessToken);
        if (userInfo?.id) {
          tokenData.userId = String(userInfo.id);
          tokenData.firstName = userInfo.first_name;
          tokenData.lastName = userInfo.last_name;
        }
      }

      // Сохраняем токен в БД
      await this.saveToken(tokenData);

      log.info('Токен VK Bridge сохранён', { userId: tokenData.userId });

      return {
        success: true,
        userId: tokenData.userId,
        firstName: tokenData.firstName || null,
        lastName: tokenData.lastName || null,
        platform: 'vk'
      };
    } catch (error) {
      log.error('Ошибка при авторизации через токен', { error: error.message });
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Запуск OAuth 2.0 Implicit Flow для Electron Desktop
   * @returns {Promise<Object>} Результат авторизации
   */
  async startOAuth() {
    // Регистрируем протокол если еще не зарегистрирован
    if (!this.protocolRegistered) {
      this.registerProtocol();
    }

    // Если уже есть активное окно авторизации, возвращаем существующий promise
    if (this.authWindow && !this.authWindow.isDestroyed()) {
      log.warn('Окно авторизации уже открыто');
      return this.authPromise;
    }

    // Создаем Promise для разрешения авторизации
    this.authPromise = new Promise((resolve, reject) => {
      this.authResolve = resolve;
      this.authReject = reject;

      // Формируем URL авторизации
      const authUrl = this.buildAuthUrl();
      log.info('Открытие окна авторизации', { url: authUrl });

      // Создаем модальное окно авторизации
      this.authWindow = new BrowserWindow({
        width: 600,
        height: 700,
        modal: true,
        parent: BrowserWindow.getFocusedWindow() || null,
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true
        }
      });

      // Перехватываем навигацию для обработки redirect
      this.authWindow.webContents.on('will-navigate', (event, url) => {
        if (url.startsWith(config.vk.redirectUri)) {
          event.preventDefault();
          this.handleRedirect(new URL(url).hash);
        }
      });

      // Перехватываем перенаправления
      this.authWindow.webContents.on('did-redirect-navigation', (event, url) => {
        if (url.startsWith(config.vk.redirectUri)) {
          this.handleRedirect(new URL(url).hash);
        }
      });

      // Обработка закрытия окна пользователем (отмена авторизации)
      this.authWindow.on('closed', () => {
        log.info('Окно авторизации закрыто');
        this.authWindow = null;

        // Если авторизация не завершена, отклоняем promise
        if (this.authPromise) {
          this.authReject(new Error('Авторизация отменена пользователем'));
          this.authPromise = null;
        }
      });

      // Загружаем страницу авторизации
      this.authWindow.loadURL(authUrl)
        .then(() => {
          this.authWindow.show();
          log.info('Окно авторизации открыто');
        })
        .catch((error) => {
          log.error('Ошибка при загрузке страницы авторизации', { error: error.message });
          this.authReject(error);
          this.cleanup();
        });
    });

    return this.authPromise;
  }

  /**
   * Формирование URL авторизации
   * @returns {string} URL для авторизации
   */
  buildAuthUrl() {
    const params = new URLSearchParams({
      client_id: config.vk.clientId,
      redirect_uri: config.vk.redirectUri,
      display: config.vk.display,
      scope: config.vk.scope,
      response_type: config.vk.responseType,
      v: config.vk.apiVersion,
      state: this.generateState()
    });

    return `${config.vk.authUrl}?${params.toString()}`;
  }

  /**
   * Генерация state для защиты от CSRF
   * @returns {string} Случайная строка state
   */
  generateState() {
    const state = Math.random().toString(36).substring(2, 15) + 
                  Math.random().toString(36).substring(2, 15);
    
    // Сохраняем state с меткой времени (timeout 10 минут)
    const stateData = {
      value: state,
      timestamp: Date.now(),
      timeout: 10 * 60 * 1000 // 10 минут
    };
    
    this.oauthStates.set(state, stateData);
    log.info('CSRF state сгенерирован и сохранен');
    
    return state;
  }

  /**
   * Проверка state для защиты от CSRF
   * @param {string} state - State из redirect
   * @returns {boolean} true если state валиден
   */
  validateState(state) {
    if (!state) {
      log.error('CSRF: state отсутствует в redirect');
      return false;
    }

    const stateData = this.oauthStates.get(state);
    
    if (!stateData) {
      log.error('CSRF: state не найден в хранилище (возможна CSRF атака)');
      return false;
    }

    // Проверяем timeout
    const now = Date.now();
    if (now - stateData.timestamp > stateData.timeout) {
      log.error('CSRF: state истёк (timeout)');
      this.oauthStates.delete(state);
      return false;
    }

    // State валиден, удаляем его из хранилища (одноразовое использование)
    this.oauthStates.delete(state);
    log.info('CSRF: state успешно проверен');
    
    return true;
  }

  /**
   * Обработка redirect с токеном
   * @param {string} hash - URL hash с параметрами (например, #access_token=xxx&expires_in=0&user_id=123&state=xyz)
   */
  async handleRedirect(hash) {
    log.info('Получен redirect с токеном');

    // Парсим параметры из hash
    const params = this.parseHashParams(hash);

    // ЗАЩИТА ОТ CSRF: Проверяем state
    if (!this.validateState(params.state)) {
      const error = 'CSRF validation failed - Invalid or missing state';
      log.error('Ошибка валидации CSRF', { error });
      this.authReject(new Error(error));
      this.cleanup();
      return;
    }

    if (params.error) {
      const error = params.error_description || params.error;
      log.error('Ошибка авторизации', { error });
      this.authReject(new Error(`VK Auth Error: ${error}`));
      this.cleanup();
      return;
    }

    if (!params.access_token) {
      log.error('Токен не получен в redirect');
      this.authReject(new Error('Access token not received'));
      this.cleanup();
      return;
    }

    // Формируем данные токена
    const tokenData = {
      accessToken: params.access_token,
      refreshToken: null, // Implicit Flow не возвращает refresh_token
      expiresAt: params.expires_in && params.expires_in !== '0' 
        ? new Date(Date.now() + parseInt(params.expires_in) * 1000).toISOString()
        : null, // 0 означает бессрочный токен
      userId: params.user_id || params.user_id?.toString() || null,
      createdAt: Date.now()
    };

    log.info('Токен получен успешно', { userId: tokenData.userId });

    try {
      // Сохраняем токен в БД
      await this.saveToken(tokenData);

      // Получаем информацию о пользователе через VK ID API
      const userInfo = await this.getUserInfoFromVkId(tokenData.accessToken);
      
      // Определяем provider (vk или ok)
      const provider = userInfo?.provider || 'vk';
      log.info('Provider определён через VK ID', { provider, userId: tokenData.userId });

      // VK ID - это ЕДИНЫЙ аккаунт для VK и OK
      // Создаём identity OK ТОЛЬКО если provider === 'ok'
      if (provider === 'ok') {
        log.info('Создаём identity OK через VK ID (login only) - provider = ok');
        
        // Создаём identity OK (login only) - сохраняем VK ID access_token
        // ВАЖНО: VK ID access_token НЕ работает с OK API, но он используется для определения авторизации OK
        const okIdentity = {
          userId: tokenData.userId,
          firstName: userInfo?.firstName || null,
          lastName: userInfo?.lastName || null,
          avatar: userInfo?.avatar || null,
          email: userInfo?.email || null,
          provider: 'ok',
          createdAt: new Date().toISOString()
        };
        
        // Сохраняем identity OK в БД с VK ID access_token
        // accessToken используется для определения авторизации OK (не для OK API)
        await databaseService.saveToken('ok', {
          accessToken: tokenData.accessToken, // Сохраняем VK ID access_token для определения авторизации OK
          refreshToken: tokenData.refreshToken,
          expiresAt: tokenData.expiresAt,
          userId: okIdentity.userId,
          firstName: okIdentity.firstName,
          lastName: okIdentity.lastName,
          provider: 'ok',
          createdAt: Date.now()
        });
        
        log.info('Identity OK создан с VK ID access_token', { userId: okIdentity.userId });
      } else {
        log.info('Provider = vk, identity OK НЕ создаётся', { provider, userId: tokenData.userId });
        // Удаляем identity OK если он существует (случай, когда пользователь ранее был авторизован через OK)
        try {
          await databaseService.deleteToken('ok');
          log.info('Identity OK удалён (provider = vk)');
        } catch (error) {
          // Игнорируем ошибку, если identity OK не существовал
          log.info('Identity OK не существовал, удаление не требуется');
        }
      }

      // Закрываем окно авторизации
      if (this.authWindow && !this.authWindow.isDestroyed()) {
        this.authWindow.close();
      }
      
      // Разрешаем promise с результатом
      this.authResolve({
        success: true,
        userId: tokenData.userId,
        firstName: userInfo?.firstName || null,
        lastName: userInfo?.lastName || null,
        platform: provider === 'ok' ? 'ok' : 'vk',
        provider: provider
      });
      
      this.cleanup();
    } catch (error) {
      log.error('Ошибка при обработке авторизации', { error: error.message });
      this.authReject(error);
      this.cleanup();
    }
  }

  /**
   * Парсинг параметров из URL hash
   * @param {string} hash - URL hash (например, #access_token=xxx&user_id=123)
   * @returns {Object} Объект с параметрами
   */
  parseHashParams(hash) {
    const params = {};
    
    if (!hash || hash === '#') {
      return params;
    }

    // Удаляем ведущий #
    const queryString = hash.substring(1);
    
    // Парсим параметры
    queryString.split('&').forEach(pair => {
      const [key, value] = pair.split('=');
      if (key) {
        params[decodeURIComponent(key)] = value ? decodeURIComponent(value) : '';
      }
    });

    return params;
  }

  /**
   * Сохранение токена в БД
   * @param {Object} tokenData - Данные токена
   * @returns {Promise}
   */
  async saveToken(tokenData) {
    log.info('Сохранение токена VK в БД');
    
    try {
      await databaseService.saveToken('vk', tokenData);
      log.info('Токен VK успешно сохранён');
      return { success: true };
    } catch (error) {
      log.error('Ошибка при сохранении токена', { error: error.message });
      throw error;
    }
  }

  /**
   * Получение токена из БД
   * @returns {Promise<Object|null>} Данные токена или null
   */
  async getToken() {
    try {
      const token = await databaseService.getToken('vk');
      return token;
    } catch (error) {
      log.error('Ошибка при получении токена', { error: error.message });
      throw error;
    }
  }

  /**
   * Проверка авторизации
   * @returns {Promise<boolean>} true если авторизован
   */
  async isAuthorized() {
    try {
      const token = await this.getToken();
      return token !== null && token.accessToken !== null;
    } catch (error) {
      log.error('Ошибка при проверке авторизации', { error: error.message });
      return false;
    }
  }

  /**
   * Проверка валидности токена через VK API
   * @returns {Promise<Object>} Результат проверки { valid, userId, error }
   */
  async validateToken() {
    try {
      const token = await this.getToken();
      
      if (!token || !token.accessToken) {
        return { valid: false, error: 'No token found' };
      }

      // Проверяем срок действия токена
      if (token.expiresAt) {
        const expiresAt = new Date(token.expiresAt);
        if (expiresAt < new Date()) {
          log.warn('Токен истёк', { expiresAt: token.expiresAt });
          return { valid: false, error: 'Token expired' };
        }
      }

      // Проверяем токен через VK API
      const validateUrl = `https://api.vk.com/method/users.get?access_token=${token.accessToken}&v=${config.vk.apiVersion}`;
      
      const response = await fetch(validateUrl);
      const data = await response.json();

      if (data.error) {
        log.error('Ошибка валидации токена через VK API', { error: data.error });
        return { valid: false, error: data.error.error_msg || 'Invalid token' };
      }

      if (data.response && data.response.length > 0) {
        log.info('Токен валиден', { userId: data.response[0].id });
        return { 
          valid: true, 
          userId: data.response[0].id,
          firstName: data.response[0].first_name,
          lastName: data.response[0].last_name
        };
      }

      return { valid: false, error: 'Unknown error' };
    } catch (error) {
      log.error('Ошибка при валидации токена', { error: error.message });
      return { valid: false, error: error.message };
    }
  }

  /**
   * Получение статуса авторизации с валидацией токена
   * @returns {Promise<Object>} Статус авторизации
   */
  async getStatus() {
    try {
      const isAuth = await this.isAuthorized();
      
      if (!isAuth) {
        return {
          authorized: false,
          userId: null,
          platform: 'vk'
        };
      }

      // Дополнительно валидируем токен
      const validation = await this.validateToken();
      
      return {
        authorized: validation.valid,
        userId: validation.userId || null,
        firstName: validation.firstName || null,
        lastName: validation.lastName || null,
        error: validation.error || null,
        platform: 'vk'
      };
    } catch (error) {
      log.error('Ошибка при получении статуса', { error: error.message });
      return {
        authorized: false,
        error: error.message,
        platform: 'vk'
      };
    }
  }

  /**
   * Выход из системы (удаление токена)
   * @returns {Promise<Object>} Результат выхода
   */
  async logout() {
    log.info('Выход из VK...');
    
    try {
      await databaseService.deleteToken('vk');
      log.info('Токен VK удалён');
      return { success: true, platform: 'vk' };
    } catch (error) {
      log.error('Ошибка при выходе', { error: error.message });
      throw error;
    }
  }

  /**
   * Очистка ресурсов после авторизации
   */
  cleanup() {
    this.authPromise = null;
    this.authResolve = null;
    this.authReject = null;
    // authWindow закрывается отдельно
  }

  /**
   * Получение информации о пользователе VK
   * @returns {Promise<Object|null>} Информация о пользователе
   */
  async getUserInfo() {
    try {
      const token = await this.getToken();
      
      if (!token || !token.accessToken) {
        return null;
      }

      const url = `https://api.vk.com/method/users.get?access_token=${token.accessToken}&v=${config.vk.apiVersion}&fields=photo_200`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        log.error('Ошибка получения информации о пользователе', { error: data.error });
        return null;
      }

      if (data.response && data.response.length > 0) {
        return data.response[0];
      }

      return null;
    } catch (error) {
      log.error('Ошибка при получении информации о пользователе', { error: error.message });
      return null;
    }
  }

  /**
   * Получение информации о пользователе через VK ID API (oauth2/user_info)
   * VK ID API возвращает данные пользователя, включая provider (vk или ok)
   * @param {string} accessToken - Токен доступа VK ID
   * @returns {Promise<Object|null>} Информация о пользователе
   */
  async getUserInfoFromVkId(accessToken) {
    try {
      // VK ID API для получения профиля пользователя
      // Документация: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/intro/start-page
      const url = `https://id.vk.com/oauth2/user_info?access_token=${accessToken}&fields=first_name,last_name,pic200`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        log.error('Ошибка получения информации о пользователе через VK ID', { error: data.error });
        return null;
      }

      // VK ID возвращает данные пользователя, включая provider
      return {
        provider: data.provider || null, // 'vk' или 'ok'
        firstName: data.first_name || null,
        lastName: data.last_name || null,
        avatar: data.pic200 || null,
        email: data.email || null
      };
    } catch (error) {
      log.error('Ошибка при получении информации о пользователе через VK ID', { error: error.message });
      return null;
    }
  }

  /**
   * Получение групп пользователя VK
   * @returns {Promise<Object>} Результат с группами { success, groups, error }
   */
  async getGroups() {
    try {
      const token = await this.getToken();
      
      if (!token || !token.accessToken) {
        log.warn('Токен не найден при получении групп');
        return { success: false, groups: [], error: 'No token found' };
      }

      log.info('Запрос групп VK');

      // Формируем URL для получения групп
      const params = new URLSearchParams({
        access_token: token.accessToken,
        v: config.vk.apiVersion,
        extended: '1',
        filter: 'admin,editor,moderator'
      });

      const url = `https://api.vk.com/method/groups.get?${params.toString()}`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        log.error('Ошибка получения групп VK', { error: data.error });
        return { 
          success: false, 
          groups: [], 
          error: data.error.error_msg || 'Error fetching groups' 
        };
      }

      if (data.response && data.response.items) {
        const groups = data.response.items.map(group => ({
          id: group.id,
          name: group.name,
          screenName: group.screen_name || null,
          photo100: group.photo_100 || null,
          photo200: group.photo_200 || null,
          type: group.type || 'group',
          isAdmin: group.is_admin || false
        }));

        log.info('Группы VK получены успешно', { count: groups.length });
        return { success: true, groups };
      }

      return { success: true, groups: [] };
    } catch (error) {
      log.error('Ошибка при получении групп VK', { error: error.message });
      return { success: false, groups: [], error: error.message };
    }
  }
}

module.exports = new VKAuthService();
