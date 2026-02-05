/**
 * MAX Publish Service - Сервис для публикации постов через MAX бота
 * 
 * Функциональность:
 * - Публикация постов через MAX бота
 * - Отправка сообщений в личные чаты и группы
 * - Загрузка и отправка изображений
 * - Обработка ошибок MAX API
 * 
 * MAX API Documentation:
 * - https://dev.max.ru/docs/chatbots/bots-coding/prepare
 * - API endpoint: https://platform-api.max.ru
 * - Authorization: Authorization: <token>
 */

const maxAuthService = require('./max-auth-service');
const databaseService = require('./database-service');
const mediaProcessorService = require('./media-processor-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[MAX PUBLISH INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[MAX PUBLISH ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[MAX PUBLISH WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'access_token'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Сервис публикации через MAX бота
 */
class MaxPublishService {
  constructor() {
    this.publishing = new Set(); // Set postId для отслеживания активных публикаций
    this.apiBaseUrl = 'https://platform-api.max.ru';
  }

  /**
   * Валидация вложения
   * @param {Object} attachment - Вложение для проверки
   * @returns {Object} Результат валидации { valid, error }
   */
  validateAttachment(attachment) {
    const limits = {
      maxSize: 50 * 1024 * 1024, // 50 MB
      supportedImageFormats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
      supportedVideoFormats: ['mp4', 'mov', 'webm']
    };

    if (attachment.size > limits.maxSize) {
      return { valid: false, error: 'Attachment too large (max 50 MB)' };
    }

    if (attachment.type === 'image') {
      const ext = attachment.path.split('.').pop().toLowerCase();
      if (!limits.supportedImageFormats.includes(ext)) {
        return { valid: false, error: `Unsupported image format: ${ext}` };
      }
    } else if (attachment.type === 'video') {
      const ext = attachment.path.split('.').pop().toLowerCase();
      if (!limits.supportedVideoFormats.includes(ext)) {
        return { valid: false, error: `Unsupported video format: ${ext}` };
      }
    }

    return { valid: true };
  }

  /**
   * Получение токена бота MAX
   * @returns {Promise<Object|null>} Данные токена или null
   */
  async getBotToken() {
    try {
      const token = await maxAuthService.getToken();
      
      // ЖЁСТКИЙ КОНТРОЛЬ: проверяем accessToken И userId (botId)
      if (!token || !token.accessToken) {
        log.error('[MAX PUBLISH] Токен бота MAX не найден');
        return null;
      }

      if (!token.userId) {
        log.error('[MAX PUBLISH] botId (userId) не найден в токене. Токен может быть недействителен.');
        return null;
      }
      
      return token;
    } catch (error) {
      log.error('[MAX PUBLISH] Ошибка при получении токена бота MAX', { error: error.message });
      return null;
    }
  }

  /**
   * Публикация поста через MAX бота
   * @param {Object} post - Объект поста
   * @returns {Promise<Object>} Результат публикации
   */
  async publishPost(post) {
    const postId = post.id;
    
    log.info(`[MAX PUBLISH] Начало публикации поста`, {
      postId,
      contentLength: post.content?.length || 0,
      attachmentsCount: post.attachments?.length || 0,
      targetsCount: post.targets?.length || 0,
      status: post.status
    });
    
    // Проверяем, не публикуется ли уже этот пост
    if (this.publishing.has(postId)) {
      log.warn(`Пост ${postId} уже публикуется`);
      return { success: false, error: 'Post is already being published' };
    }

    this.publishing.add(postId);
    log.info(`[MAX PUBLISH] Start post ${postId}`);

    try {
      // Проверяем наличие токена
      const token = await this.getBotToken();
      if (!token) {
        log.error(`[MAX PUBLISH] Error: No token for post ${postId}`);
        return { success: false, error: 'No MAX bot token available' };
      }

      // Получаем targets для поста
      const targets = post.targets || [];
      if (targets.length === 0) {
        log.warn(`[MAX PUBLISH] No targets for post ${postId}`);
        return { success: false, error: 'No targets specified' };
      }

      log.info(`[MAX PUBLISH] Найдено ${targets.length} целей для публикации`, {
        targets: targets.map(t => ({ type: t.type, id: t.type === 'max_bot' ? t.externalId : t.chatId }))
      });

      // Публикуем в каждый target
      const results = [];
      let allSuccess = true;

      for (const target of targets) {
        const targetChatId = target.type === 'max_bot' ? target.externalId : target.chatId;
        log.info(`[MAX PUBLISH] Target: ${target.type} ${targetChatId}`);
 
        try {
          const result = await this.publishToTarget(post, target, token);
          results.push(result);
 
          if (!result.success) {
            allSuccess = false;
            log.error(`[MAX PUBLISH] Error: ${result.message}`, { target });
          } else {
            log.info(`[MAX PUBLISH] Success for target ${target.type} ${targetChatId}`);
          }
        } catch (error) {
          allSuccess = false;
          results.push({ success: false, error: error.message, target });
          log.error(`[MAX PUBLISH] Error: ${error.message}`, { target });
        }
      }

      // Обновляем статус поста только если все публикации успешны
      if (allSuccess) {
        log.info(`[MAX PUBLISH] All targets published successfully for post ${postId}`);
        
        // Обновляем статус поста в БД
        const updatedPost = {
          ...post,
          status: 'published',
          publishedAt: new Date().toISOString()
        };
        
        await databaseService.savePost(updatedPost);
        
        return { success: true, results };
      } else {
        log.warn(`[MAX PUBLISH] Some targets failed for post ${postId}`);
        return { success: false, error: 'Some targets failed', results };
      }
    } catch (error) {
      log.error(`[MAX PUBLISH] Error: ${error.message}`, { postId });
      return { success: false, error: error.message };
    } finally {
      this.publishing.delete(postId);
      log.info(`[MAX PUBLISH] Завершена попытка публикации поста`, { postId });
    }
  }

  /**
   * Публикация в конкретный target
   * @param {Object} post - Объект поста
   * @param {Object} target - Target для публикации
   * @param {Object} token - Токен бота MAX
   * @returns {Promise<Object>} Результат публикации
   */
  async publishToTarget(post, target, token) {
    const { type, chatId, externalId } = target;
    
    // Проверяем тип target
    if (type !== 'max_chat' && type !== 'max_group' && type !== 'max_bot') {
      return { success: false, error: `Unsupported target type: ${type}` };
    }

    // Для MAX бота используем externalId как chatId
    const targetChatId = type === 'max_bot' ? externalId : chatId;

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

      // Для MAX бота используем externalId как chatId
      const targetChatId = type === 'max_bot' ? target.externalId : chatId;

      // Отправляем сообщение через MAX API
      const result = await this.sendMessage(targetChatId, messagePayload, token);

      return {
        success: true,
        messageId: result.message_id,
        target
      };
    } finally {
      // Очищаем временные файлы после публикации (успешной или неуспешной)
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
        // Валидируем вложение перед подготовкой
        const validation = this.validateAttachment(attachment);
        if (!validation.valid) {
          log.warn('Attachment validation failed', {
            error: validation.error,
            attachmentId: attachment.id
          });
          continue;
        }

        if (attachment.type === 'image') {
          // Для MAX бот API можно отправлять изображения как base64 или URL
          const imageAttachment = await this.prepareImageAttachment(attachment);
          if (imageAttachment) {
            payload.attachments.push(imageAttachment);
          }
        } else if (attachment.type === 'video') {
          // Подготовка видео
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
   * @param {Object} attachment - Attachment с изображением
   * @returns {Promise<Object|null>} Объект attachment или null
   */
  async prepareImageAttachment(attachment) {
    try {
      const fs = require('fs');
      
      // Проверяем наличие пути к файлу
      if (!attachment.path) {
        log.warn('Attachment has no path', { attachmentId: attachment.id });
        return null;
      }

      // Проверяем существование файла
      if (!fs.existsSync(attachment.path)) {
        log.warn('File not found', { path: attachment.path });
        return null;
      }

      // Читаем файл и конвертируем в base64
      const imageBuffer = fs.readFileSync(attachment.path);
      const base64Image = imageBuffer.toString('base64');

      // Определяем MIME тип
      const ext = attachment.path.split('.').pop().toLowerCase();
      const mimeTypes = {
        'jpg': 'image/jpeg',
        'jpeg': 'image/jpeg',
        'png': 'image/png',
        'gif': 'image/gif',
        'webp': 'image/webp'
      };
      const mimeType = mimeTypes[ext] || 'image/jpeg';

      return {
        type: 'image',
        content: `data:${mimeType};base64,${base64Image}`
      };
    } catch (error) {
      log.error('Error preparing image attachment', { error: error.message, attachment });
      return null;
    }
  }

  /**
   * Подготовка видео для отправки
   * @param {Object} attachment - Attachment с видео
   * @returns {Promise<Object|null>} Объект attachment или null
   */
  async prepareVideoAttachment(attachment) {
    try {
      const fs = require('fs');
      
      // Проверяем наличие пути к файлу
      if (!attachment.path) {
        log.warn('Video attachment has no path', { attachmentId: attachment.id });
        return null;
      }

      // Проверяем существование файла
      if (!fs.existsSync(attachment.path)) {
        log.warn('Video file not found', { path: attachment.path });
        return null;
      }

      // Проверяем размер видео
      const stats = fs.statSync(attachment.path);
      const maxSize = 50 * 1024 * 1024; // 50 MB
      
      if (stats.size > maxSize) {
        log.warn('Video too large', { size: stats.size, maxSize });
        return null;
      }

      // Читаем файл и конвертируем в base64
      const videoBuffer = fs.readFileSync(attachment.path);
      const base64Video = videoBuffer.toString('base64');

      // Определяем MIME тип
      const ext = attachment.path.split('.').pop().toLowerCase();
      const mimeTypes = {
        'mp4': 'video/mp4',
        'mov': 'video/quicktime',
        'webm': 'video/webm'
      };
      const mimeType = mimeTypes[ext] || 'video/mp4';

      return {
        type: 'video',
        content: `data:${mimeType};base64,${base64Video}`
      };
    } catch (error) {
      log.error('Error preparing video attachment', { error: error.message, attachment });
      return null;
    }
  }

  /**
   * Отправка сообщения через MAX API
   * @param {string} chatId - ID чата
   * @param {Object} payload - Payload сообщения
   * @param {Object} token - Токен бота MAX
   * @returns {Promise<Object>} Результат отправки
   */
  async sendMessage(chatId, payload, token) {
    try {
      const url = `${this.apiBaseUrl}/messages/send`;
      
      const requestBody = {
        chat_id: chatId,
        ...payload
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': token.accessToken,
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
   * Проверка статуса публикации
   * @param {string} postId - ID поста
   * @returns {boolean} true если пост публикуется
   */
  isPublishing(postId) {
    return this.publishing.has(postId);
  }
}

// Экспортируем экземпляр сервиса
module.exports = new MaxPublishService();
