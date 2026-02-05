/**
 * Telegram Publish Service - Сервис для публикации постов в Telegram
 * 
 * Функциональность:
 * - Публикация постов в Telegram каналы и группы
 * - Отправка сообщений (sendMessage)
 * - Отправка фото (sendPhoto)
 * - Отправка видео (sendVideo)
 * - Отправка группы медиа (sendMediaGroup)
 * - Обработка ошибок Telegram API
 * 
 * Telegram Bot API Documentation:
 * - sendMessage: https://core.telegram.org/bots/api#sendmessage
 * - sendPhoto: https://core.telegram.org/bots/api#sendphoto
 * - sendVideo: https://core.telegram.org/bots/api#sendvideo
 * - sendMediaGroup: https://core.telegram.org/bots/api#sendmediagroup
 */

const databaseService = require('./database-service');
const fs = require('fs');
const FormData = require('form-data');
const mediaProcessorService = require('./media-processor-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[TG PUBLISH INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[TG PUBLISH ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[TG PUBLISH WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'botToken'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Сервис публикации в Telegram
 */
class TelegramPublishService {
  constructor() {
    this.publishing = new Set(); // Set postId для отслеживания активных публикаций
  }

  /**
   * Получение токена Telegram из БД
   * @returns {Promise<Object|null>} Данные токена или null
   */
  async getToken() {
    try {
      const token = await databaseService.getToken('telegram');
      if (!token || !token.accessToken) {
        log.error('Токен Telegram не найден');
        return null;
      }
      return token;
    } catch (error) {
      log.error('Ошибка при получении токена Telegram', { error: error.message });
      return null;
    }
  }

  /**
   * Публикация поста в Telegram
   * @param {Object} post - Объект поста
   * @returns {Promise<Object>} Результат публикации
   */
  async publishPost(post) {
   const postId = post.id;

   log.info(`[TG PUBLISH] Начало публикации поста`, {
     postId,
     contentLength: post.content?.length || 0,
     attachmentsCount: post.attachments?.length || 0,
     targetsCount: post.targets?.length || 0,
     status: post.status
   });

   // Проверяем, не публикуется ли уже этот пост
   if (this.publishing.has(postId)) {
     log.warn(`[TG PUBLISH] Пост ${postId} уже публикуется`);
     return { success: false, error: 'Post is already being published' };
   }

   this.publishing.add(postId);
   log.info(`[TG PUBLISH] sending post ${postId}`);

   try {
     // Проверяем наличие токена
     const token = await this.getToken();
     if (!token) {
       log.error(`[TG PUBLISH] error: No token for post ${postId}`);
       return { success: false, error: 'No Telegram token available' };
     }

     // Получаем targets для поста
     const targets = post.targets || [];
     if (targets.length === 0) {
       log.warn(`[TG PUBLISH] No targets for post ${postId}`);
       return { success: false, error: 'No targets specified' };
     }

     // Фильтруем только Telegram targets
     const tgTargets = targets.filter(t => t.provider === 'telegram');
     if (tgTargets.length === 0) {
       log.warn(`[TG PUBLISH] No Telegram targets for post ${postId}`);
       return { success: false, error: 'No Telegram targets specified' };
     }

     log.info(`[TG PUBLISH] Найдено ${tgTargets.length} целей Telegram для публикации`, {
       targets: tgTargets.map(t => ({ type: t.type, id: t.targetId }))
     });

     // Публикуем в каждый Telegram target
     const results = [];
     let allSuccess = true;

     for (const target of tgTargets) {
       log.info(`[TG PUBLISH] sending post ${postId} to ${target.targetId}`);

       try {
         const result = await this.publishToTarget(post, target, token);
         results.push(result);

         if (!result.success) {
           allSuccess = false;
           log.error(`[TG PUBLISH] error ${result.code} ${result.message}`, { target });
         } else {
           log.info(`[TG PUBLISH] success for post ${postId} to ${target.targetId}`);
         }
       } catch (error) {
         allSuccess = false;
         results.push({ success: false, error: error.message, target });
         log.error(`[TG PUBLISH] error ${error.message}`, { target });
       }
     }

     // Обновляем статус поста только если все публикации успешны
     if (allSuccess) {
       log.info(`[TG PUBLISH] All targets published successfully for post ${postId}`);

       // Обновляем статус поста в БД
       const updatedPost = {
         ...post,
         status: 'published',
         publishedAt: new Date().toISOString()
       };

       await databaseService.savePost(updatedPost);

       return { success: true, results };
     } else {
       log.warn(`[TG PUBLISH] Some targets failed for post ${postId}`);
       return { success: false, error: 'Some targets failed', results };
     }
   } catch (error) {
     log.error(`[TG PUBLISH] error: ${error.message}`, { postId });
     return { success: false, error: error.message };
   } finally {
     this.publishing.delete(postId);
     log.info(`[TG PUBLISH] Завершена попытка публикации поста`, { postId });
   }
 }

  /**
   * Публикация в конкретный target
   * @param {Object} post - Объект поста
   * @param {Object} target - Target для публикации
   * @param {Object} token - Токен Telegram
   * @returns {Promise<Object>} Результат публикации
   */
  async publishToTarget(post, target, token) {
    const { type, targetId } = target;

    // Проверяем тип target
    if (type !== 'tg_channel' && type !== 'tg_group') {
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
      const caption = post.content || '';
      const attachments = processedAttachments;

      // Определяем метод отправки в зависимости от количества и типа медиа
      if (attachments.length === 0) {
        // Текстовое сообщение
        const result = await this.sendMessage(token.accessToken, targetId, caption);
        return result;
      } else if (attachments.length === 1) {
        // Один медиафайл
        const attachment = attachments[0];

        if (attachment.type === 'image') {
          const result = await this.sendPhoto(token.accessToken, targetId, attachment.path, caption);
          return result;
        } else if (attachment.type === 'video') {
          const result = await this.sendVideo(token.accessToken, targetId, attachment.path, caption);
          return result;
        } else {
          return { success: false, error: `Unsupported attachment type: ${attachment.type}` };
        }
      } else {
        // Несколько медиафайлов - отправляем как media group
        const result = await this.sendMediaGroup(token.accessToken, targetId, attachments, caption);
        return result;
      }
    } finally {
      // Очищаем временные файлы после публикации (успешной или неуспешной)
      await mediaProcessorService.cleanup(processedAttachments);
    }
  }

  /**
   * Отправка текстового сообщения
   * @param {string} botToken - Токен бота
   * @param {number} chatId - ID чата
   * @param {string} text - Текст сообщения
   * @returns {Promise<Object>} Результат отправки
   */
  async sendMessage(botToken, chatId, text) {
    try {
      const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

      const params = {
        chat_id: chatId,
        text: text || '',
        parse_mode: 'HTML'
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(params)
      });

      const data = await response.json();

      if (!data.ok) {
        return {
          success: false,
          code: data.error_code,
          message: data.description || 'Unknown error'
        };
      }

      return {
        success: true,
        messageId: data.result.message_id
      };
    } catch (error) {
      log.error('Error sending message', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Отправка фото
   * @param {string} botToken - Токен бота
   * @param {number} chatId - ID чата
   * @param {string} filePath - Путь к файлу
   * @param {string} caption - Подпись к фото
   * @returns {Promise<Object>} Результат отправки
   */
  async sendPhoto(botToken, chatId, filePath, caption) {
    try {
      // Проверяем существование файла
      if (!fs.existsSync(filePath)) {
        log.warn('File not found', { path: filePath });
        return { success: false, error: 'File not found' };
      }

      const url = `https://api.telegram.org/bot${botToken}/sendPhoto`;

      const formData = new FormData();
      formData.append('chat_id', chatId.toString());
      formData.append('photo', fs.createReadStream(filePath));

      if (caption) {
        formData.append('caption', caption);
        formData.append('parse_mode', 'HTML');
      }

      const response = await fetch(url, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (!data.ok) {
        return {
          success: false,
          code: data.error_code,
          message: data.description || 'Unknown error'
        };
      }

      return {
        success: true,
        messageId: data.result.message_id
      };
    } catch (error) {
      log.error('Error sending photo', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Отправка видео
   * @param {string} botToken - Токен бота
   * @param {number} chatId - ID чата
   * @param {string} filePath - Путь к файлу
   * @param {string} caption - Подпись к видео
   * @returns {Promise<Object>} Результат отправки
   */
  async sendVideo(botToken, chatId, filePath, caption) {
    try {
      // Проверяем существование файла
      if (!fs.existsSync(filePath)) {
        log.warn('File not found', { path: filePath });
        return { success: false, error: 'File not found' };
      }

      const url = `https://api.telegram.org/bot${botToken}/sendVideo`;

      const formData = new FormData();
      formData.append('chat_id', chatId.toString());
      formData.append('video', fs.createReadStream(filePath));

      if (caption) {
        formData.append('caption', caption);
        formData.append('parse_mode', 'HTML');
      }

      const response = await fetch(url, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (!data.ok) {
        return {
          success: false,
          code: data.error_code,
          message: data.description || 'Unknown error'
        };
      }

      return {
        success: true,
        messageId: data.result.message_id
      };
    } catch (error) {
      log.error('Error sending video', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Отправка группы медиа (альбом)
   * @param {string} botToken - Токен бота
   * @param {number} chatId - ID чата
   * @param {Array} attachments - Массив attachments
   * @param {string} caption - Подпись (добавляется к первому медиа)
   * @returns {Promise<Object>} Результат отправки
   */
  async sendMediaGroup(botToken, chatId, attachments, caption) {
    try {
      const url = `https://api.telegram.org/bot${botToken}/sendMediaGroup`;

      const formData = new FormData();
      formData.append('chat_id', chatId.toString());

      // Добавляем медиа в группу (максимум 10)
      const media = [];

      for (let i = 0; i < Math.min(attachments.length, 10); i++) {
        const attachment = attachments[i];

        // Проверяем существование файла
        if (!fs.existsSync(attachment.path)) {
          log.warn('File not found', { path: attachment.path });
          continue;
        }

        const mediaType = attachment.type === 'image' ? 'photo' : 'video';

        // Добавляем подпись только к первому медиа
        const mediaItem = {
          type: mediaType,
          media: `attach://${i}`
        };

        if (i === 0 && caption) {
          mediaItem.caption = caption;
          mediaItem.parse_mode = 'HTML';
        }

        media.push(mediaItem);

        // Добавляем файл в formData
        formData.append(i.toString(), fs.createReadStream(attachment.path));
      }

      formData.append('media', JSON.stringify(media));

      const response = await fetch(url, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (!data.ok) {
        return {
          success: false,
          code: data.error_code,
          message: data.description || 'Unknown error'
        };
      }

      return {
        success: true,
        messageIds: data.result.map(m => m.message_id)
      };
    } catch (error) {
      log.error('Error sending media group', { error: error.message });
      return { success: false, error: error.message };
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
module.exports = new TelegramPublishService();
