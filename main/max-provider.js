/**
 * MaxProvider - Провайдер для мессенджера MAX
 * 
 * Реализует интерфейс MessengerProvider для MAX:
 * - connect() - Подключение к MAX API
 * - sendMessage(chatId, payload) - Отправка сообщения через MAX бота
 * - onMessage(callback) - Подписка на входящие сообщения (Long Polling)
 * - disconnect() - Отключение от MAX
 * 
 * MAX API Documentation:
 * - https://dev.max.ru/docs/chatbots/bots-coding/prepare
 * - https://dev.max.ru/docs/chatbots/bots-coding/library/js
 */

const MessengerProvider = require('./messenger-provider');
const maxAuthService = require('./max-auth-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[MAX PROVIDER INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[MAX PROVIDER ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[MAX PROVIDER WARN] ${new Date().toISOString()} - ${message}`, safeData);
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
 * Провайдер для мессенджера MAX
 */
class MaxProvider extends MessengerProvider {
  constructor() {
    super();
    this.apiBaseUrl = 'https://platform-api.max.ru';
    this.pollingInterval = null;
    this.pollingTimeout = 30000; // 30 секунд timeout для long polling
    this.lastEventId = null;
    this.token = null;
    this.botInfo = null;
    this.isPolling = false;
  }

  /**
   * Подключение к MAX API
   * @returns {Promise<Object>} Результат подключения
   */
  async connect() {
    log.info('Подключение к MAX Provider...');

    try {
      // Получаем токен бота через maxAuthService (использует bot.api.getMyInfo())
      const tokenData = await maxAuthService.getToken();

      if (!tokenData || !tokenData.accessToken) {
        throw new Error('MAX bot token not found');
      }

      // Проверяем, что botId действительно получен
      if (!tokenData.userId) {
        throw new Error('MAX botId not found in token data. Token may be invalid.');
      }

      // ЖЁСТКИЙ КОНТРОЛЬ: проверяем botName
      const botName = tokenData.firstName;
      if (!botName || typeof botName !== 'string' || botName.trim() === '') {
        throw new Error('MAX botName not found or empty in token data. Token may be invalid.');
      }

      this.token = tokenData.accessToken;

      // Используем данные из токена, который уже был валидирован при сохранении
      // Валидация происходит в saveToken() через maxAuthService.validateToken()
      // connect() вызывается только после успешной валидации
      this.botInfo = {
        user_id: tokenData.userId,
        name: botName
      };

      console.log('[MAX Provider] Connected with botId:', this.botInfo.user_id, 'botName:', this.botInfo.name);

      log.info('MAX Provider подключён', {
        botId: this.botInfo.user_id,
        botName: this.botInfo.name
      });

      this.connected = true;
      this.resetReconnectAttempts();

      // Запускаем Long Polling для получения событий
      await this.startPolling();

      return {
        success: true,
        botId: this.botInfo.user_id,
        botName: this.botInfo.name,
        platform: 'max'
      };
    } catch (error) {
      log.error('Ошибка при подключении к MAX Provider', { error: error.message });
      this.connected = false;
      this.botInfo = null;
      throw error;
    }
  }

  /**
   * Запуск Long Polling для получения событий
   */
  async startPolling() {
    if (this.isPolling) {
      log.warn('Long Polling уже запущен');
      return;
    }

    this.isPolling = true;
    log.info('Запуск Long Polling для MAX');

    // Запускаем первый цикл polling
    this.pollEvents();

    // Устанавливаем интервал для периодического polling
    this.pollingInterval = setInterval(() => {
      this.pollEvents();
    }, this.pollingTimeout);
  }

  /**
   * Остановка Long Polling
   */
  stopPolling() {
    if (!this.isPolling) {
      return;
    }

    this.isPolling = false;
    
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }

    log.info('Long Polling остановлен');
  }

  /**
   * Polling событий от MAX API
   */
  async pollEvents() {
    if (!this.connected || !this.token) {
      return;
    }

    try {
      // Формируем URL для получения событий
      const url = new URL(`${this.apiBaseUrl}/events`);
      
      // Добавляем параметры для long polling
      if (this.lastEventId) {
        url.searchParams.append('last_event_id', this.lastEventId);
      }
      
      url.searchParams.append('timeout', this.pollingTimeout / 1000);

      log.info('Запрос событий MAX', { url: url.toString() });

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Authorization': this.token,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        // Обработка ошибок авторизации
        if (response.status === 401) {
          log.error('Токен MAX недействителен', { status: response.status });
          this.connected = false;
          await this.handleReconnect();
          return;
        }
        
        // Временные ошибки - игнорируем, попробуем в следующий раз
        if (response.status === 429 || response.status >= 500) {
          log.warn('Временная ошибка при получении событий', { status: response.status });
          return;
        }

        throw new Error(`Failed to get events: ${response.status}`);
      }

      const data = await response.json();

      // Обработка полученных событий
      if (data.events && Array.isArray(data.events)) {
        for (const event of data.events) {
          await this.handleEvent(event);
        }
      }
    } catch (error) {
      log.error('Ошибка при polling событий', { error: error.message });
      
      // Попытка переподключения при ошибках сети
      if (this.canReconnect()) {
        await this.handleReconnect();
      }
    }
  }

  /**
   * Обработка события от MAX API
   * @param {Object} event - Событие от MAX API
   */
  async handleEvent(event) {
    log.info('Обработка события MAX', { eventType: event.type, eventId: event.id });

    // Сохраняем ID последнего события
    if (event.id) {
      this.lastEventId = event.id;
    }

    // Обработка события message_created
    if (event.type === 'message_created') {
      await this.handleMessageCreated(event);
    }
    // Можно добавить обработку других типов событий
    else if (event.type === 'message_edited') {
      await this.handleMessageEdited(event);
    } else if (event.type === 'message_deleted') {
      await this.handleMessageDeleted(event);
    }
  }

  /**
   * Обработка события message_created
   * @param {Object} event - Событие message_created
   */
  async handleMessageCreated(event) {
    try {
      const message = event.message || event.data?.message;
      
      if (!message) {
        log.warn('Событие message_created не содержит сообщение', { event });
        return;
      }

      // Формируем унифицированный формат сообщения
      const normalizedMessage = {
        id: message.message_id || message.id,
        chatId: message.chat_id,
        text: message.text || '',
        from: {
          id: message.from_id || message.user_id,
          name: message.from_name || message.user_name || 'Unknown'
        },
        timestamp: message.timestamp || message.created_at || new Date().toISOString(),
        platform: 'max',
        attachments: message.attachments || [],
        raw: message // Сохраняем исходные данные для отладки
      };

      log.info('Входящее сообщение MAX', {
        messageId: normalizedMessage.id,
        chatId: normalizedMessage.chatId,
        from: normalizedMessage.from.name
      });

      // Уведомляем всех подписчиков
      this.notifyMessage(normalizedMessage);
    } catch (error) {
      log.error('Ошибка при обработке message_created', { error: error.message, event });
    }
  }

  /**
   * Обработка события message_edited
   * @param {Object} event - Событие message_edited
   */
  async handleMessageEdited(event) {
    log.info('Сообщение отредактировано', { eventId: event.id });
    // TODO: Реализовать при необходимости
  }

  /**
   * Обработка события message_deleted
   * @param {Object} event - Событие message_deleted
   */
  async handleMessageDeleted(event) {
    log.info('Сообщение удалено', { eventId: event.id });
    // TODO: Реализовать при необходимости
  }

  /**
   * Отправка сообщения через MAX бота
   * @param {string} chatId - ID чата
   * @param {Object} payload - Payload сообщения
   * @returns {Promise<Object>} Результат отправки
   */
  async sendMessage(chatId, payload) {
    log.info('Отправка сообщения MAX', { chatId });

    try {
      if (!this.connected || !this.token) {
        throw new Error('MAX Provider not connected');
      }

      const url = `${this.apiBaseUrl}/messages/send`;
      
      const requestBody = {
        chat_id: chatId,
        ...payload
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': this.token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();

      if (!response.ok) {
        log.error('Ошибка отправки сообщения', {
          status: response.status,
          error: data
        });
        throw new Error(data.message || 'Failed to send message');
      }

      log.info('Сообщение отправлено успешно', {
        chatId,
        messageId: data.message_id
      });

      return {
        success: true,
        messageId: data.message_id,
        platform: 'max'
      };
    } catch (error) {
      log.error('Ошибка при отправке сообщения', { error: error.message, chatId });
      throw error;
    }
  }

  /**
   * Обработка переподключения
   */
  async handleReconnect() {
    if (!this.canReconnect()) {
      log.error('Достигнут лимит попыток переподключения');
      this.connected = false;
      this.stopPolling();
      return;
    }

    this.incrementReconnectAttempts();
    const delay = this.reconnectDelay * this.reconnectAttempts;
    
    log.warn(`Попытка переподключения ${this.reconnectAttempts}/${this.maxReconnectAttempts}`, {
      delay
    });

    await new Promise(resolve => setTimeout(resolve, delay));

    try {
      await this.connect();
    } catch (error) {
      log.error('Ошибка при переподключении', { error: error.message });
    }
  }

  /**
   * Отключение от MAX
   * @returns {Promise<Object>} Результат отключения
   */
  async disconnect() {
    log.info('Отключение от MAX Provider...');

    try {
      // Останавливаем Long Polling
      this.stopPolling();

      // Очищаем состояние
      this.connected = false;
      this.token = null;
      this.botInfo = null;
      this.lastEventId = null;
      this.resetReconnectAttempts();

      log.info('MAX Provider отключён');

      return {
        success: true,
        platform: 'max'
      };
    } catch (error) {
      log.error('Ошибка при отключении от MAX Provider', { error: error.message });
      throw error;
    }
  }

  /**
   * Получение статуса провайдера
   * @returns {Object} Статус провайдера
   */
  getStatus() {
    return {
      ...super.getStatus(),
      botId: this.botInfo?.user_id || null,
      botName: this.botInfo?.name || null,
      isPolling: this.isPolling && this.connected && this.botInfo?.user_id !== null,
      lastEventId: this.lastEventId
    };
  }
}

// Экспортируем экземпляр провайдера
module.exports = new MaxProvider();
