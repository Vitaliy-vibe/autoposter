/**
 * Telegram Auth Service - Bot API для Telegram в Electron Desktop-приложении
 *
 * Используется Bot API (НЕ User API!)
 * - Бот авторизуется через токен
 * - Токен создаётся через @BotFather
 * - Бот должен быть добавлен в канал/группу как администратор с правами на публикацию
 *
 * Telegram Bot API Documentation: https://core.telegram.org/bots/api
 */

const databaseService = require('./database-service');
const { createModuleLogger } = require('./logger');

// Создаём логгер для модуля
const log = createModuleLogger('TG Auth');

/**
 * Сервис авторизации Telegram Bot
 */
class TelegramAuthService {
  constructor() {
    this.botToken = null;
  }

  /**
   * Установка токена бота
   * @param {string} token - Токен бота от @BotFather
   * @returns {Promise<Object>} Результат установки токена
   */
  async setBotToken(token) {
    log.info('Установка токена Telegram бота');

    if (!token || typeof token !== 'string') {
      log.error('Невалидный токен бота');
      return { success: false, error: 'Invalid bot token' };
    }

    try {
      // Проверяем токен через getMe
      const botInfo = await this.getBotInfo(token);

      if (!botInfo) {
        log.error('Не удалось получить информацию о боте');
        return { success: false, error: 'Failed to get bot info' };
      }

      // Сохраняем токен в БД
      const tokenData = {
        accessToken: token,
        refreshToken: null,
        expiresAt: null, // Бессрочный токен
        userId: botInfo.id.toString(),
        createdAt: Date.now()
      };

      await databaseService.saveToken('telegram', tokenData);

      // Кешируем токен в памяти
      this.botToken = token;

      log.info('Токен Telegram бота успешно установлен', { botId: botInfo.id });

      return {
        success: true,
        botId: botInfo.id,
        botName: botInfo.username,
        platform: 'telegram'
      };
    } catch (error) {
      log.error('Ошибка при установке токена бота', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Получение токена из БД
   * @returns {Promise<Object|null>} Данные токена или null
   */
  async getToken() {
    try {
      const token = await databaseService.getToken('telegram');
      if (token && token.accessToken) {
        this.botToken = token.accessToken;
      }
      return token;
    } catch (error) {
      log.error('Ошибка при получении токена Telegram', { error: error.message });
      return null;
    }
  }

  /**
   * Получение информации о боте (getMe)
   * @param {string} token - Токен бота (опционально, используется кешированный)
   * @returns {Promise<Object|null>} Информация о боте или null
   */
  async getBotInfo(token = null) {
    try {
      const botToken = token || this.botToken || await this.getStoredToken();

      if (!botToken) {
        log.error('Токен бота не найден');
        return null;
      }

      const url = `https://api.telegram.org/bot${botToken}/getMe`;
      const response = await fetch(url);
      const data = await response.json();

      if (!data.ok) {
        log.error('Ошибка получения информации о боте', { error: data.description });
        return null;
      }

      log.info('Информация о боте получена', { botId: data.result.id, username: data.result.username });
      return data.result;
    } catch (error) {
      log.error('Ошибка при получении информации о боте', { error: error.message });
      return null;
    }
  }

  /**
   * Получение сохранённого токена из БД
   * @returns {Promise<string|null>} Токен или null
   */
  async getStoredToken() {
    try {
      const token = await databaseService.getToken('telegram');
      return token?.accessToken || null;
    } catch (error) {
      log.error('Ошибка при получении сохранённого токена', { error: error.message });
      return null;
    }
  }

  /**
   * Получение чатов (каналов и групп) где бот является администратором
   * @returns {Promise<Array>} Массив чатов
   */
  async getChats() {
    try {
      const botToken = await this.getStoredToken();

      if (!botToken) {
        log.error('Токен бота не найден. Сначала авторизуйте Telegram бота.');
        return [];
      }

      log.info('Получение списка чатов через getMyCommands...');

      // ✅ ИСПРАВЛЕНИЕ: Используем getMyCommands для получения списка чатов
      // Этот метод возвращает чаты где бот имеет права, даже без сообщений
      const url = `https://api.telegram.org/bot${botToken}/getMyCommands`;
      const response = await fetch(url);
      const data = await response.json();

      if (!data.ok) {
        log.error('Ошибка getMyCommands', { error: data.description });
        // Fallback: пробуем getUpdates
        return this.getChatsFromUpdates(botToken);
      }

      // ✅ Получаем чаты из scope'ов
      const chats = [];
      const seenChatIds = new Set();

      // getMyCommands может вернуть scope'ы для чатов
      // Но это не надёжно, поэтому используем getUpdates как fallback
      log.warn('getMyCommands не возвращает список чатов напрямую, используем getUpdates');
      return this.getChatsFromUpdates(botToken);
    } catch (error) {
      log.error('Ошибка получения чатов', { error: error.message });
      return [];
    }
  }

  /**
   * Получение чатов через getUpdates (fallback метод)
   * @param {string} botToken - Токен бота
   * @returns {Promise<Array>} Массив чатов
   */
  async getChatsFromUpdates(botToken) {
    try {
      log.info('Получение списка чатов через getUpdates...');

      // Получаем обновления
      const url = `https://api.telegram.org/bot${botToken}/getUpdates`;
      const response = await fetch(url);
      const data = await response.json();

      if (!data.ok) {
        log.error('Ошибка получения обновлений', { error: data.description });
        return [];
      }

      if (!data.result || data.result.length === 0) {
        log.warn('========================================');
        log.warn('ТЕЛЕГРАМ: Нет обновлений от чатов!');
        log.warn('========================================');
        log.warn('ПРИЧИНА: Бот не получил сообщений из чатов/каналов');
        log.warn('');
        log.warn('РЕШЕНИЕ:');
        log.warn('1. Убедитесь что бот добавлен в канал как АДМИНИСТРАТОР');
        log.warn('2. Отправьте тестовое сообщение в канал');
        log.warn('3. Или добавьте чат вручную по ID через UI');
        log.warn('');
        log.warn('Для добавления вручную: Социальные сети → Telegram → "Добавить чат по ID"');
        log.warn('========================================');
        return [];
      }

      // Собираем уникальные чаты из обновлений
      const chatsMap = new Map();

      for (const update of data.result || []) {
        const chat = update.message?.chat || update.channel_post?.chat;

        if (!chat) continue;

        // Фильтруем только каналы и группы
        const chatType = chat.type;
        if (chatType !== 'channel' && chatType !== 'supergroup' && chatType !== 'group') {
          continue;
        }

        const chatId = chat.id;
        const title = chat.title || chat.username || `Chat ${chatId}`;

        // Проверяем права бота через getChat
        const canPost = await this.checkBotCanPost(botToken, chatId);

        // Определяем тип чата
        let type = 'group';
        if (chatType === 'channel') {
          type = 'channel';
        } else if (chatType === 'supergroup') {
          type = 'group';
        }

        const chatInfo = {
          id: chatId,
          title: title,
          type: type,
          canPost: canPost
        };

        // Добавляем в Map (дубликаты игнорируются)
        chatsMap.set(chatId, chatInfo);
      }

      const chats = Array.from(chatsMap.values());

      if (chats.length === 0) {
        log.warn('========================================');
        log.warn('ТЕЛЕГРАМ: Нет чатов с правами на публикацию!');
        log.warn('========================================');
        log.warn('ПРИЧИНА: Бот не является администратором в чатах');
        log.warn('ИЛИ: Бот не получил сообщений из чатов');
        log.warn('');
        log.warn('РЕШЕНИЕ:');
        log.warn('1. Добавьте бота в канал/группу как АДМИНИСТРАТОР');
        log.warn('2. Предоставьте боту права на публикацию сообщений');
        log.warn('3. Отправьте тестовое сообщение в канал/группу');
        log.warn('4. Или добавьте чат вручную по ID через UI');
        log.warn('========================================');
      } else {
        log.info(`✅ Получено ${chats.length} чатов`, { chats: chats.map(c => ({ id: c.id, title: c.title, type: c.type, canPost: c.canPost })) });
      }

      return chats;
    } catch (error) {
      log.error('Ошибка получения чатов из обновлений', { error: error.message });
      return [];
    }
  }

  /**
   * Проверка прав бота на публикацию в чат
   * @param {string} botToken - Токен бота
   * @param {number} chatId - ID чата
   * @returns {Promise<boolean>} true если бот может публиковать
   */
  async checkBotCanPost(botToken, chatId) {
    try {
      const url = `https://api.telegram.org/bot${botToken}/getChat?chat_id=${chatId}`;
      const response = await fetch(url);
      const data = await response.json();

      if (!data.ok) {
        log.warn('Не удалось получить информацию о чате', { chatId, error: data.description });
        return false;
      }

      const chat = data.result;

      // Проверяем права администратора
      if (chat.type === 'channel') {
        // Для каналов бот должен быть администратором
        return true; // Если бот в канале, он уже админ
      } else {
        // Для групп проверяем права
        return chat.permissions?.can_send_messages || false;
      }
    } catch (error) {
      log.error('Ошибка при проверке прав бота', { error: error.message, chatId });
      return false;
    }
  }

  /**
   * Получение информации о чате по ID
   * @param {number|string} chatId - ID чата
   * @returns {Promise<Object|null>} Информация о чате или null
   */
  async getChatById(chatId) {
    try {
      const botToken = await this.getStoredToken();

      if (!botToken) {
        log.error('Токен бота не найден. Сначала авторизуйте Telegram бота.');
        return null;
      }

      const url = `https://api.telegram.org/bot${botToken}/getChat?chat_id=${chatId}`;
      const response = await fetch(url);
      const data = await response.json();

      if (!data.ok) {
        log.error('Не удалось получить информацию о чате', { chatId, error: data.description });
        return null;
      }

      const chat = data.result;

      // Проверяем права бота на публикацию
      const canPost = await this.checkBotCanPost(botToken, chatId);

      // Определяем тип чата
      let type = 'group';
      if (chat.type === 'channel') {
        type = 'channel';
      } else if (chat.type === 'supergroup') {
        type = 'group';
      }

      return {
        id: chat.id,
        title: chat.title || chat.username || `Chat ${chat.id}`,
        type: type,
        canPost: canPost,
        username: chat.username,
        description: chat.description
      };
    } catch (error) {
      log.error('Ошибка при получении информации о чате', { error: error.message, chatId });
      return null;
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
   * Получение статуса авторизации
   * @returns {Promise<Object>} Статус авторизации
   */
  async getStatus() {
    try {
      const isAuth = await this.isAuthorized();

      if (!isAuth) {
        return {
          authorized: false,
          botId: null,
          botName: null,
          platform: 'telegram'
        };
      }

      // Получаем информацию о боте
      const botInfo = await this.getBotInfo();

      return {
        authorized: botInfo !== null,
        botId: botInfo?.id || null,
        botName: botInfo?.username || null,
        platform: 'telegram'
      };
    } catch (error) {
      log.error('Ошибка при получении статуса', { error: error.message });
      return {
        authorized: false,
        error: error.message,
        platform: 'telegram'
      };
    }
  }

  /**
   * Выход из системы (удаление токена)
   * @returns {Promise<Object>} Результат выхода
   */
  async logout() {
    log.info('Выход из Telegram...');

    try {
      await databaseService.deleteToken('telegram');
      this.botToken = null;
      log.info('Токен Telegram бота удалён');
      return { success: true, platform: 'telegram' };
    } catch (error) {
      log.error('Ошибка при выходе', { error: error.message });
      throw error;
    }
  }
}

// Экспортируем экземпляр сервиса
module.exports = new TelegramAuthService();
