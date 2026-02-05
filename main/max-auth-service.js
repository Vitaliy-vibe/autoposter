/**
 * MaxAuthService - Сервис для работы с MAX Bot API
 * 
 * ВАЖНО: MAX Bot API работает только в Node.js (server-to-server)
 * НЕЛЬЗЯ вызывать из renderer/browser
 * 
 * Документация:
 * - https://dev.max.ru/docs/chatbots/bots-coding/prepare
 * - https://dev.max.ru/docs/chatbots/bots-coding/library/js
 * 
 * Архитектура:
 * React UI → IPC → Electron Main (Node.js) → MAX Bot API
 */

const { Bot } = require('@maxhub/max-bot-api');
const databaseService = require('./database-service');

/**
 * MAX getMyInfo() real response (validated):
 * {
 *   "user_id": 177376216,
 *   "username": "crazyautoposts",
 *   "name": "MAX Бот",
 *   "is_bot": true
 * }
 *
 * ВАЖНО: Это реальная ПЛАСКАЯ структура ответа MAX API.
 * НЕЛЬЗЯ использовать info.user.id или info.user.username
 * НУЖНО использовать: info.user_id → botId, info.username || info.name → botName
 */

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[MAX AUTH SERVICE] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[MAX AUTH SERVICE] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[MAX AUTH SERVICE] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Сервис авторизации MAX Bot API
 */
class MaxAuthService {
  constructor() {
    this.bot = null;
    this.API_TIMEOUT = 30000; // 30 секунд
  }

  /**
   * Создание экземпляра бота MAX
   * @param {string} token - Токен бота
   * @returns {Bot} Экземпляр Bot из @maxhub/max-bot-api
   */
  createBot(token) {
    log.info('Создание экземпляра бота MAX');
    return new Bot(token);
  }

  /**
   * Валидация токена через MAX Bot API
   * Использует ТОЛЬКО bot.api.getMyInfo() для проверки токена
   *
   * @param {string} token - Токен бота для проверки
   * @returns {Promise<{ success: boolean, bot?: object, error?: string }>}
   */
  async validateToken(token) {
    log.info('Начало валидации токена MAX');

    if (!token || typeof token !== 'string') {
      const error = 'Некорректный токен бота';
      log.error(error, { hasToken: !!token });
      return { success: false, error };
    }

    try {
      // Создаём экземпляр бота
      const bot = this.createBot(token);
      
      console.log('[MAX] validateToken: calling getMyInfo()');

      // Используем Promise с таймаутом
      const getMePromise = bot.api.getMyInfo();
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Timeout при запросе к MAX API')), this.API_TIMEOUT);
      });

      // Вызываем getMyInfo() с таймаутом
      const me = await Promise.race([getMePromise, timeoutPromise]);

      // Логируем RAW ответ для анализа структуры
      console.log('================ MAX getMyInfo RAW ================');
      console.log(me);
      console.log(JSON.stringify(me, null, 2));
      console.log('===================================================');

      // Проверяем результат
      if (!me) {
        const error = 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.';
        log.error(error, { hasMe: !!me });
        return { success: false, error };
      }

      // ИСПРАВЛЕНИЕ: Используем ПЛАСКУЮ структуру MAX API (me.user_id, me.username || me.name)
      // НЕЛЬЗЯ использовать me.user.id или me.user.username
      let botId = null;
      let botName = null;

      // Проверяем ПЛАСКУЮ структуру ответа MAX API
      if (me.user_id) {
        botId = me.user_id;
        botName = me.username || me.name || null;
      } else if (me.id) {
        // Fallback для совместимости (если структура изменится)
        botId = me.id;
        botName = me.username || me.name || null;
      }

      console.log('[MAX] validateToken: parsed', { botId, botName, rawKeys: Object.keys(me) });

      // ЖЁСТКИЙ КОНТРОЛЬ: success: true ТОЛЬКО ЕСЛИ botId и botName валидны
      if (!botId || (typeof botId !== 'string' && typeof botId !== 'number')) {
        const error = 'MAX identity validation failed: botId is missing or invalid. Available fields: ' + Object.keys(me).join(', ');
        log.error(error, { rawResponse: me });
        return { success: false, error };
      }

      if (!botName || typeof botName !== 'string' || botName.trim() === '') {
        const error = 'MAX identity validation failed: botName is missing or empty';
        log.error(error, { rawResponse: me });
        return { success: false, error };
      }

      log.info('Токен MAX валиден', {
        botId: String(botId),
        botName: botName
      });

      return {
        success: true,
        bot: {
          id: String(botId),
          name: botName,
          username: me.username || me.name || botName
        }
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Определяем тип ошибки
      if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
        log.error('Токен MAX недействителен', { error: errorMessage });
        return { success: false, error: 'Неверный токен авторизации' };
      }
      
      if (errorMessage.includes('Timeout')) {
        log.error('Таймаут при запросе к MAX API', { error: errorMessage });
        return { success: false, error: 'Превышено время ожидания ответа от MAX API' };
      }
      
      if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ENOTFOUND')) {
        log.error('Ошибка соединения с MAX API', { error: errorMessage });
        return { success: false, error: 'Не удалось соединиться с MAX API. Проверьте подключение к интернету.' };
      }

      log.error('Неизвестная ошибка при валидации токена', { error: errorMessage });
      return { success: false, error: `Ошибка валидации токена: ${errorMessage}` };
    }
  }

  /**
   * Сохранение токена бота MAX с валидацией
   * 
   * @param {string} token - Токен бота
   * @param {string|null} botName - Имя бота (опционально)
   * @returns {Promise<{ success: boolean, botId?: string, botName?: string, error?: string }>}
   */
  async saveToken(token, botName = null) {
    log.info('Сохранение токена бота MAX');

    // Валидируем токен через API
    const validation = await this.validateToken(token);

    // ЖЁСТКИЙ КОНТРОЛЬ: проверяем success И наличие validation.bot с валидными полями
    if (!validation.success) {
      log.error('[MAX AUTH] Валидация токена не прошла', { error: validation.error });
      return { success: false, error: validation.error };
    }

    if (!validation.bot) {
      log.error('[MAX AUTH] Валидация прошла, но bot объект отсутствует', { validation });
      return {
        success: false,
        error: 'MAX bot data missing after validation. Token may be invalid or API changed.'
      };
    }

    // Дополнительная проверка полей bot
    if (!validation.bot.id || !validation.bot.name) {
      log.error('[MAX AUTH] Валидация прошла, но bot.id или bot.name отсутствуют', {
        botId: validation.bot.id,
        botName: validation.bot.name
      });
      return {
        success: false,
        error: 'MAX botId or botName missing after validation. Token may be invalid or API changed.'
      };
    }

    try {
      const tokenData = {
        accessToken: token,
        refreshToken: null,
        expiresAt: null, // Токен бота бессрочный
        userId: validation.bot.id,
        firstName: botName || validation.bot.name,
        lastName: null,
        provider: 'max',
        type: 'bot',
        can_publish: true,
        is_active: true,
        external_id: String(validation.bot.id),
        createdAt: Date.now()
      };

      await databaseService.saveToken('max', tokenData);

      log.info('[MAX AUTH] Токен бота MAX успешно сохранён', {
        userId: tokenData.userId,
        botName: tokenData.firstName
      });

      return {
        success: true,
        botId: tokenData.userId,
        botName: tokenData.firstName
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при сохранении токена бота', { error: errorMessage });
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Получение токена бота MAX из БД
   * @returns {Promise<{ accessToken: string, userId: string, firstName: string } | null>}
   */
  async getToken() {
    try {
      const token = await databaseService.getToken('max');
      if (!token || !token.accessToken) {
        log.warn('Токен бота MAX не найден');
        return null;
      }
      return {
        accessToken: token.accessToken,
        userId: token.userId,
        firstName: token.firstName
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при получении токена бота MAX', { error: errorMessage });
      return null;
    }
  }

  /**
   * Проверка авторизации бота
   * @returns {Promise<boolean>}
   */
  async isAuthorized() {
    try {
      const token = await this.getToken();
      return token !== null && token.accessToken !== null;
    } catch (error) {
      log.error('Ошибка при проверке авторизации бота', { error });
      return false;
    }
  }

  /**
   * Получение информации о боте
   * @returns {Promise<{ id: string, name: string } | null>}
   */
  async getBotInfo() {
    try {
      const token = await this.getToken();

      if (!token || !token.accessToken) {
        log.error('Токен бота не найден');
        return null;
      }

      const bot = this.createBot(token.accessToken);
      const me = await Promise.race([
        bot.api.getMyInfo(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Timeout')), this.API_TIMEOUT)
        )
      ]);

      // Логируем RAW ответ
      console.log('================ MAX getBotInfo RAW ================');
      console.log(me);
      console.log(JSON.stringify(me, null, 2));
      console.log('=====================================================');

      if (!me) {
        log.error('Не удалось получить информацию о боте');
        return null;
      }

      // ИСПРАВЛЕНИЕ: Используем ПЛАСКУЮ структуру MAX API (me.user_id, me.username || me.name)
      // НЕЛЬЗЯ использовать me.user.id или me.user.username
      let botId = null;
      let botName = null;

      // Проверяем ПЛАСКУЮ структуру ответа MAX API
      if (me.user_id) {
        botId = me.user_id;
        botName = me.username || me.name || null;
      } else if (me.id) {
        // Fallback для совместимости (если структура изменится)
        botId = me.id;
        botName = me.username || me.name || null;
      }

      // ЖЁСТКИЙ КОНТРОЛЬ: возвращаем null если botId или botName не валидны
      if (!botId || (typeof botId !== 'string' && typeof botId !== 'number')) {
        log.error('botId не найден или имеет неверный тип в ответе getMyInfo', { rawResponse: me });
        return null;
      }

      if (!botName || typeof botName !== 'string' || botName.trim() === '') {
        log.error('botName не найден или пуст в ответе getMyInfo', { rawResponse: me });
        return null;
      }

      return {
        id: String(botId),
        name: botName
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при получении информации о боте', { error: errorMessage });
      return null;
    }
  }

  /**
   * Получение статуса авторизации с валидацией токена
   * @returns {Promise<{ authorized: boolean, botId: string | null, botName: string | null, error: string | null, platform: 'max' }>}
   */
  async getStatus() {
    try {
      const isAuth = await this.isAuthorized();

      if (!isAuth) {
        return {
          authorized: false,
          botId: null,
          botName: null,
          error: null,
          platform: 'max'
        };
      }

      // Дополнительно валидируем токен
      const botInfo = await this.getBotInfo();

      if (!botInfo) {
        return {
          authorized: false,
          botId: null,
          botName: null,
          error: 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.',
          platform: 'max'
        };
      }

      return {
        authorized: true,
        botId: botInfo.id,
        botName: botInfo.name,
        error: null,
        platform: 'max'
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при получении статуса бота', { error: errorMessage });
      return {
        authorized: false,
        botId: null,
        botName: null,
        error: errorMessage,
        platform: 'max'
      };
    }
  }

  /**
   * Удаление токена бота (выход)
   * @returns {Promise<{ success: boolean, error?: string }>}
   */
  async logout() {
    try {
      await databaseService.deleteToken('max');
      log.info('Токен бота MAX удалён');
      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при удалении токена бота', { error: errorMessage });
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Получение экземпляра бота для использования в других сервисах
   * @returns {Promise<Bot | null>}
   */
  async getBotInstance() {
    try {
      const token = await this.getToken();

      if (!token || !token.accessToken) {
        return null;
      }

      if (!this.bot) {
        this.bot = this.createBot(token.accessToken);
      }

      return this.bot;
    } catch (error) {
      log.error('Ошибка при создании экземпляра бота', { error });
      return null;
    }
  }

  /**
   * Получение списка чатов MAX
   * @returns {Promise<{ success: boolean, chats?: Array, error?: string }>}
   */
  async getChats() {
    log.info('Получение списка чатов MAX');

    try {
      const token = await this.getToken();

      if (!token || !token.accessToken) {
        log.error('Токен бота MAX не найден');
        return { success: false, error: 'MAX bot token not found' };
      }

      if (!token.userId) {
        log.error('botId (userId) не найден в токене');
        return { success: false, error: 'MAX botId not found' };
      }

      const url = `${this.apiBaseUrl || 'https://platform-api.max.ru'}/chats`;

      log.info('Запрос к MAX API для получения чатов', { url, botId: token.userId });

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': token.accessToken,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();

      // Логируем полный ответ от API для отладки
      console.log('================ MAX getChats RAW RESPONSE ================');
      console.log('Status:', response.status, response.statusText);
      console.log('Response data:', JSON.stringify(data, null, 2));
      console.log('======================================================');

      if (!response.ok) {
        log.error('Ошибка при получении списка чатов', {
          status: response.status,
          statusText: response.statusText,
          error: data
        });
        return { success: false, error: data.message || 'Failed to get chats' };
      }

      log.info(`Получено ${data.chats?.length || 0} чатов MAX`);

      if (!data.chats || !Array.isArray(data.chats)) {
        log.warn('Поле chats отсутствует или не является массивом', { data });
        return { success: true, chats: [] };
      }

      // Логируем каждый чат для отладки
      data.chats.forEach((chat, index) => {
        log.info(`Чат #${index + 1}:`, {
          chat_id: chat.chat_id,
          title: chat.title,
          type: chat.type,
          status: chat.status
        });
      });

      return {
        success: true,
        chats: data.chats || []
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при получении списка чатов', { error: errorMessage });
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Сброс кэшированного экземпляра бота
   */
  resetBotInstance() {
    this.bot = null;
    log.info('Экземпляр бота сброшен');
  }
}

// Экспортируем singleton-экземпляр
module.exports = new MaxAuthService();
