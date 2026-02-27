/**
 * Unified MaxProvider - Единый провайдер для всех операций MAX
 *
 * Архитектурные принципы:
 * 1. Provider - ЕДИНЫЙ источник истины для всех MAX операций
 * 2. Auth → Provider → Scheduler → Publish (строго)
 * 3. Provider не стартует без auth.success === true
 * 4. Scheduler не работает без Provider
 * 5. Publish не делает auth сам
 * 6. UI не врёт о статусе
 *
 * MAX API Documentation:
 * - https://dev.max.ru/docs/chatbots/bots-coding/prepare
 * - https://dev.max.ru/docs/chatbots/bots-coding/library/js
 */

const maxAuthService = require('./max-auth-service');
const databaseService = require('./database-service');
const { instance: mediaProcessorService } = require('./media-processor-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[UNIFIED MAX PROVIDER] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[UNIFIED MAX PROVIDER ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[UNIFIED MAX PROVIDER WARN] ${new Date().toISOString()} - ${message}`, safeData);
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
 * Единый провайдер для всех операций MAX
 */
class UnifiedMaxProvider {
  constructor() {
    this.apiBaseUrl = 'https://platform-api.max.ru';
    this.pollingInterval = null;
    this.pollingTimeout = 30000; // 30 секунд timeout для long polling
    this.lastEventId = null;
    this.token = null;
    this.botInfo = null;
    this.isPolling = false;
    this.connected = false;
    this.messageCallbacks = new Set();
  }

  /**
   * Авторизация через MAX Auth Service
   * @param {string} token - Токен бота
   * @param {string|null} botName - Имя бота (опционально)
   * @returns {Promise<Object>} Результат авторизации
   */
  async auth(token, botName = null) {
    log.info('Авторизация MAX...');

    const result = await maxAuthService.saveToken(token, botName);

    if (result.success) {
      console.log('[MAX Provider] Auth success: botId=' + result.botId + ', name=' + result.botName);
    }

    return result;
  }

  /**
   * Подключение к MAX API
   * Provider не стартует без auth.success === true
   * @returns {Promise<Object>} Результат подключения
   */
  async connect() {
    log.info('Подключение к Unified MaxProvider...');

    try {
      // Проверяем авторизацию
      const status = await maxAuthService.getStatus();

      if (!status.authorized) {
        throw new Error('MAX не авторизован. Сначала выполните auth().');
      }

      // ЖЁСТКИЙ КОНТРОЛЬ: success: true ТОЛЬКО ЕСЛИ botId и botName валидны
      if (!status.botId) {
        throw new Error('MAX botId не определён. Токен может быть недействителен.');
      }

      if (!status.botName || typeof status.botName !== 'string' || status.botName.trim() === '') {
        throw new Error('MAX botName не определён или пуст. Токен может быть недействителен.');
      }

      console.log('[MAX Provider] Connecting with botId:', status.botId, 'botName:', status.botName);

      // Получаем токен
      const tokenData = await maxAuthService.getToken();

      if (!tokenData || !tokenData.accessToken) {
        throw new Error('MAX bot token not found');
      }

      if (!tokenData.userId) {
        throw new Error('MAX botId not found in token data');
      }

      this.token = tokenData.accessToken;
      this.botInfo = {
        user_id: tokenData.userId,
        name: status.botName // Используем botName из статуса (уже валидирован)
      };

      console.log('[MAX Provider] Connected: botId=' + this.botInfo.user_id + ', botName=' + this.botInfo.name);

      log.info('Unified MaxProvider подключён', {
        botId: this.botInfo.user_id,
        botName: this.botInfo.name
      });

      this.connected = true;

      // Запускаем Long Polling для получения событий
      await this.startPolling();

      return {
        success: true,
        botId: this.botInfo.user_id,
        botName: this.botInfo.name,
        platform: 'max'
      };
    } catch (error) {
      log.error('Ошибка при подключении к Unified MaxProvider', { error: error.message });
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

    if (!this.connected || !this.botInfo?.user_id) {
      log.warn('Long Polling не может быть запущен: Provider не подключён или botId не определён');
      return;
    }

    this.isPolling = true;
    log.info('Запуск Long Polling для MAX');

    console.log('[MAX Provider] Polling started');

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
    if (!this.connected || !this.token || !this.botInfo?.user_id) {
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

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Authorization': this.token, // ✅ БЕЗ "Bearer"
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        // Обработка ошибок авторизации
        if (response.status === 401) {
          log.error('Токен MAX недействителен', { status: response.status });
          this.connected = false;
          this.stopPolling();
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
        raw: message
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
   * Подписка на входящие сообщения
   * @param {Function} callback - Callback для обработки сообщений
   * @returns {Function} Функция отписки
   */
  onMessage(callback) {
    this.messageCallbacks.add(callback);
    return () => this.messageCallbacks.delete(callback);
  }

  /**
   * Уведомление всех подписчиков о новом сообщении
   * @param {Object} message - Сообщение
   */
  notifyMessage(message) {
    for (const callback of this.messageCallbacks) {
      try {
        callback(message);
      } catch (error) {
        log.error('Ошибка в callback сообщения', { error: error.message });
      }
    }
  }

  /**
   * Публикация поста через MAX
   * Publish работает только через Provider
   * @param {Object} post - Объект поста
   * @returns {Promise<Object>} Результат публикации
   */
  async publishPost(post) {
    log.info('Публикация поста через Unified MaxProvider', { postId: post.id });

    if (!this.connected || !this.token || !this.botInfo?.user_id) {
      throw new Error('Unified MaxProvider не подключён. Сначала выполните connect().');
    }

    // Получаем targets для поста
    const targets = post.targets || [];
    if (targets.length === 0) {
      return { success: false, error: 'No targets specified' };
    }

    // Публикуем в каждый target
    const results = [];
    let allSuccess = true;

    for (const target of targets) {
      log.info(`Target: ${target.type} ${target.chatId}`);

      try {
        const result = await this.publishToTarget(post, target);
        results.push(result);

        if (!result.success) {
          allSuccess = false;
          // ✅ ИСПРАВЛЕНИЕ: используем result.error вместо result.message
          log.error(`Error: ${result.error || 'Unknown error'}`, { target });
        } else {
          log.info(`Success for target ${target.type} ${target.chatId}`);
        }
      } catch (error) {
        allSuccess = false;
        results.push({ success: false, error: error.message, target });
        log.error(`Error: ${error.message}`, { target });
      }
    }

    // Обновляем статус поста только если все публикации успешны
    if (allSuccess) {
      log.info(`All targets published successfully for post ${post.id}`);

      const updatedPost = {
        ...post,
        title: post.title || '', // ✅ ИСПРАВЛЕНИЕ: title обязателен для БД
        status: 'published',
        publishedAt: new Date().toISOString()
      };

      await databaseService.savePost(updatedPost);

      return { success: true, results };
    } else {
      log.warn(`Some targets failed for post ${post.id}`);
      return { success: false, error: 'Some targets failed', results };
    }
  }

  /**
   * Публикация в конкретный target
   * @param {Object} post - Объект поста
   * @param {Object} target - Target для публикации
   * @returns {Promise<Object>} Результат публикации
   */
  async publishToTarget(post, target) {
    const { type, chatId } = target;

    // Проверяем тип target
    if (type !== 'max_chat' && type !== 'max_group') {
      return { success: false, error: `Unsupported target type: ${type}` };
    }

    // Подготавливаем и обрабатываем media-файлы перед публикацией
    let processedAttachments = [];
    try {
      processedAttachments = await mediaProcessorService.prepareAttachments(post.attachments || []);
    } catch (error) {
      log.error('Error preparing media files', { error: error.message });
      return { success: false, error: 'Failed to prepare media files' };
    }

    try {
      // Подготавливаем сообщение для MAX API
      const messagePayload = await this.prepareMessage(post, processedAttachments);

      // Отправляем сообщение через MAX API
      const result = await this.sendMessage(chatId, messagePayload);

      return {
        success: true,
        messageId: result.message_id,
        target
      };
    } finally {
      // Очищаем временные файлы после публикации
      await mediaProcessorService.cleanup(processedAttachments);
    }
  }

  /**
   * Подготовка сообщения для отправки
   * @param {Object} post - Объект поста
   * @param {Array} attachments - Массив обработанных attachments
   * @returns {Promise<Object>} Payload для отправки
   */
  async prepareMessage(post, attachments) {
    const payload = {
      text: post.content || ''
    };

    // Если есть вложения, добавляем их
    if (attachments.length > 0) {
      payload.attachments = [];

      for (const attachment of attachments) {
        if (attachment.type === 'image') {
          const imageAttachment = await this.prepareImageAttachment(attachment);
          if (imageAttachment) {
            payload.attachments.push(imageAttachment);
          }
        } else if (attachment.type === 'video') {
          const videoAttachment = await this.prepareVideoAttachment(attachment);
          if (videoAttachment) {
            payload.attachments.push(videoAttachment);
          }
        }
      }
    }

    return payload;
  }

  /**
   * Подготовка изображения для отправки
   * Загружает файл через MAX Upload API и возвращает file_id
   * @param {Object} attachment - Attachment с изображением
   * @returns {Promise<Object|null>} Объект attachment или null
   */
  async prepareImageAttachment(attachment) {
    try {
      const fs = require('fs');

      if (!attachment.path || !fs.existsSync(attachment.path)) {
        log.warn('Attachment file not found', { path: attachment.path });
        return null;
      }

      // ✅ ЗАГРУЖАЕМ ФАЙЛ ЧЕРЕЗ MAX UPLOAD API
      const uploaded = await this.uploadFileToMax(attachment);
      
      if (uploaded) {
        return {
          type: 'image',
          payload: uploaded // { file_id: "..." } или { url: "..." }
        };
      }

      return null;
    } catch (error) {
      log.error('Error preparing image attachment', { error: error.message });
      return null;
    }
  }

  /**
   * Загрузка файла в MAX API через POST /uploads
   * @param {Object} attachment - Attachment для загрузки
   * @returns {Promise<Object|null>} { file_id: "..." } или { url: "..." }
   */
  async uploadFileToMax(attachment) {
    try {
      const fs = require('fs');
      const FormData = require('form-data');

      if (!attachment.path || !fs.existsSync(attachment.path)) {
        log.error('File not found for upload', { path: attachment.path });
        return null;
      }

      const form = new FormData();
      form.append('file', fs.createReadStream(attachment.path), attachment.name || 'file');

      const url = `${this.apiBaseUrl}/uploads`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: this.token // ✅ БЕЗ "Bearer"
          // Content-Type установится автоматически form-data
        },
        body: form
      });

      const data = await response.json();

      if (!response.ok) {
        log.error('MAX upload error', { 
          status: response.status, 
          error: data 
        });
        return null;
      }

      // ✅ MAX возвращает file_id или url
      if (data.file_id) {
        return { file_id: data.file_id };
      }
      
      if (data.url) {
        return { url: data.url };
      }

      log.error('MAX upload failed: no file_id or url in response', { data });
      return null;
    } catch (error) {
      log.error('Error uploading file to MAX', { error: error.message });
      return null;
    }
  }

  /**
   * Подготовка видео для отправки
   * Загружает файл через MAX Upload API и возвращает file_id
   * @param {Object} attachment - Attachment с видео
   * @returns {Promise<Object|null>} Объект attachment или null
   */
  async prepareVideoAttachment(attachment) {
    try {
      const fs = require('fs');

      if (!attachment.path || !fs.existsSync(attachment.path)) {
        log.warn('Video attachment file not found', { path: attachment.path });
        return null;
      }

      // Проверка размера (макс. 50MB)
      const stats = fs.statSync(attachment.path);
      const maxSize = 50 * 1024 * 1024; // 50 MB

      if (stats.size > maxSize) {
        log.warn('Video too large', { size: stats.size, maxSize });
        return null;
      }

      // ✅ ЗАГРУЖАЕМ ФАЙЛ ЧЕРЕЗ MAX UPLOAD API
      const uploaded = await this.uploadFileToMax(attachment);
      
      if (uploaded) {
        return {
          type: 'video',
          payload: uploaded // { file_id: "..." } или { url: "..." }
        };
      }

      return null;
    } catch (error) {
      log.error('Error preparing video attachment', { error: error.message });
      return null;
    }
  }

  /**
   * Отправка сообщения через MAX API
   * @param {string} chatId - ID чата
   * @param {Object} payload - Payload сообщения
   * @returns {Promise<Object>} Результат отправки
   */
  async sendMessage(chatId, payload) {
    try {
      // ✅ ПРАВИЛЬНЫЙ URL: POST /messages?chat_id={chat_id}
      // Согласно документации MAX API: https://dev.max.ru/docs-api/methods/POST/messages
      const url = `${this.apiBaseUrl}/messages?chat_id=${encodeURIComponent(String(chatId))}`;

      // ✅ Формируем правильный payload
      const requestBody = {
        text: payload.text || ''
      };

      // ✅ Добавляем attachments в правильном формате
      if (payload.attachments && payload.attachments.length > 0) {
        requestBody.attachments = payload.attachments.map(att => ({
          type: att.type,
          payload: att.payload // { file_id: "..." } или { url: "..." }
        }));
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': this.token, // ✅ БЕЗ "Bearer" - MAX API требует токен без префикса
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();

      if (!response.ok) {
        log.error('Error sending message', {
          status: response.status,
          error: data
        });
        throw new Error(data.message || 'Failed to send message');
      }

      log.info('Message sent successfully', {
        chatId,
        messageId: data.message_id
      });

      return data;
    } catch (error) {
      log.error('Error in sendMessage', { error: error.message, chatId });
      throw error;
    }
  }

  /**
   * Отключение от MAX
   * @returns {Promise<Object>} Результат отключения
   */
  async disconnect() {
    log.info('Отключение от Unified MaxProvider...');

    try {
      // Останавливаем Long Polling
      this.stopPolling();

      // Очищаем состояние
      this.connected = false;
      this.token = null;
      this.botInfo = null;
      this.lastEventId = null;

      log.info('Unified MaxProvider отключён');

      return {
        success: true,
        platform: 'max'
      };
    } catch (error) {
      log.error('Ошибка при отключении от Unified MaxProvider', { error: error.message });
      throw error;
    }
  }

  /**
   * Получение статуса провайдера
   * @returns {Object} Статус провайдера
   */
  getStatus() {
    return {
      connected: this.connected,
      botId: this.botInfo?.user_id || null,
      botName: this.botInfo?.name || null,
      isPolling: this.isPolling && this.connected && this.botInfo?.user_id !== null,
      lastEventId: this.lastEventId,
      platform: 'max'
    };
  }

  /**
   * Проверка готовности провайдера
   * @returns {boolean} true если провайдер готов к работе
   */
  isReady() {
    // ЖЁСТКИЙ КОНТРОЛЬ: провайдер готов только если connected, botId, botName и token валидны
    return (
      this.connected &&
      this.botInfo?.user_id !== null &&
      this.botInfo?.name !== null &&
      this.botInfo?.name !== '' &&
      this.token !== null
    );
  }
}

// Экспортируем экземпляр провайдера
module.exports = new UnifiedMaxProvider();
