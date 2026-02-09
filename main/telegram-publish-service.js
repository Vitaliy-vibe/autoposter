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
   * Валидация вложения
   * @param {Object} attachment - Вложение для проверки
   * @returns {Object} Результат валидации { valid, error }
   */
  validateAttachment(attachment) {
    const fs = require('fs');
    const limits = {
      maxSize: 50 * 1024 * 1024, // 50 MB
      supportedImageFormats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
      supportedVideoFormats: ['mp4', 'mov', 'webm']
    };

    // Проверяем, что path существует для локальных файлов
    if (attachment.path && fs.existsSync(attachment.path)) {
      const stats = fs.statSync(attachment.path);
      if (stats.size > limits.maxSize) {
        return { valid: false, error: 'Attachment too large (max 50 MB)' };
      }
    } else if (attachment.size) {
      // Если это URL-вложение, проверяем size
      if (attachment.size > limits.maxSize) {
        return { valid: false, error: 'Attachment too large (max 50 MB)' };
      }
    }

    if (attachment.type === 'image') {
      const ext = attachment.path?.split('.').pop().toLowerCase() || attachment.name?.split('.').pop().toLowerCase();
      if (ext && !limits.supportedImageFormats.includes(ext)) {
        return { valid: false, error: `Unsupported image format: ${ext}` };
      }
    } else if (attachment.type === 'video') {
      const ext = attachment.path?.split('.').pop().toLowerCase() || attachment.name?.split('.').pop().toLowerCase();
      if (ext && !limits.supportedVideoFormats.includes(ext)) {
        return { valid: false, error: `Unsupported video format: ${ext}` };
      }
    }

    return { valid: true };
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
     
     // ДЕБАГ: Логируем все входящие targets
     log.info(`[TG PUBLISH] Входящие targets:`, {
       count: targets.length,
       providers: targets.map(t => `"${t.provider}"`).join(', '),
       platforms: targets.map(t => `"${t.platform}"`).join(', ')
     });
     if (targets.length > 0) {
       log.info(`[TG PUBLISH] Первый target:`, { ...targets[0] });
     }
     
     if (targets.length === 0) {
       log.warn(`[TG PUBLISH] No targets for post ${postId}`);
       return { success: false, error: 'No targets specified' };
     }

     // Фильтруем только Telegram targets (используем platform вместо provider для надежности)
     const tgTargets = targets.filter(t => t.platform === 'telegram' || t.provider === 'telegram');
     
     log.info(`[TG PUBLISH] ПОСЛЕ фильтра по platform/provider: осталось ${tgTargets.length} targets`);
     
     if (tgTargets.length === 0) {
       log.warn(`[TG PUBLISH] No Telegram targets for post ${postId}`);
       return { success: false, error: 'No Telegram targets specified' };
     }

     log.info(`[TG PUBLISH] Найдено ${tgTargets.length} целей Telegram для публикации`, {
       targets: tgTargets.map(t => ({ type: t.type, id: t.targetId }))
     });

     // Публикуем в каждый Telegram target
     const results = [];
     let successCount = 0;
     let failureCount = 0;

     for (const target of tgTargets) {
       log.info(`[TG PUBLISH] sending post ${postId} to ${target.targetId}`);

       try {
         const result = await this.publishToTarget(post, target, token);
         
         // Добавляем информацию о target в результат
         const detailedResult = {
           ...result,
           targetId: target.targetId,
           targetType: target.type,
           platform: 'telegram'
         };
         
         // ДЕБАГ: Логируем результат для каждого target
         log.info(`[TG PUBLISH] Результат для target ${target.targetId}:`, {
           success: result.success,
           error: result.error,
           code: result.code
         });
         
         results.push(detailedResult);

         if (!result.success) {
           failureCount++;
           // ✅ ИСПРАВЛЕНИЕ: используем result.error вместо result.message/code
           log.error(`[TG PUBLISH] error: ${result.error || 'Unknown error'}`, { target });
         } else {
           successCount++;
           log.info(`[TG PUBLISH] success for post ${postId} to ${target.targetId}`);
         }
       } catch (error) {
         failureCount++;
         results.push({
           success: false,
           error: error.message,
           targetId: target.targetId,
           targetType: target.type,
           platform: 'telegram'
         });
         log.error(`[TG PUBLISH] error ${error.message}`, { target });
       }
     }

     // Детализированный результат публикации
     const totalTargets = tgTargets.length;
     const allSuccess = failureCount === 0;
     const partialSuccess = successCount > 0 && failureCount > 0;
     
     if (allSuccess) {
       log.info(`[TG PUBLISH] All targets published successfully for post ${postId}`);

       // Обновляем статус поста в БД
       const updatedPost = {
         ...post,
         status: 'published',
         publishedAt: new Date().toISOString()
       };

       await databaseService.savePost(updatedPost);

       return {
         success: true,
         results,
         summary: {
           total: totalTargets,
           success: successCount,
           failure: failureCount,
           status: 'all_success'
         }
       };
     } else if (partialSuccess) {
       log.warn(`[TG PUBLISH] Partial success for post ${postId}: ${successCount}/${totalTargets} targets published`);
       return {
         success: false,
         error: 'Partial success: some targets failed',
         results,
         summary: {
           total: totalTargets,
           success: successCount,
           failure: failureCount,
           status: 'partial_success'
         }
       };
     } else {
       log.warn(`[TG PUBLISH] All targets failed for post ${postId}`);
       return {
         success: false,
         error: 'All targets failed',
         results,
         summary: {
           total: totalTargets,
           success: successCount,
           failure: failureCount,
           status: 'all_failed'
         }
       };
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
    try {
      // Детальное логирование входящих данных
      const { type, targetId, chatId: rawChatId, externalId } = target;
      log.info(`[TG PUBLISH] Входящий target:`, {
        id: target.id,
        type,
        provider: target.provider,
        platform: target.platform,
        targetId,
        targetIdType: typeof targetId,
        chatId: rawChatId,
        chatIdType: typeof rawChatId,
        externalId,
        externalIdType: typeof externalId,
        postId: post.id
      });

      // Получаем chatId из доступных полей
      // Для Telegram: targetId (number, например -1001255306251) > chatId > externalId
      // Логируем все возможные источники для отладки
      const possibleChatIdSources = {
        targetId: { value: target.targetId, type: typeof target.targetId },
        chatId: { value: target.chatId, type: typeof target.chatId },
        externalId: { value: target.externalId, type: typeof target.externalId }
      };
      log.info(`[TG PUBLISH] Возможные источники chatId:`, possibleChatIdSources);
      
      // Используем targetId как основной источник для Telegram
      let chatId = target.targetId;
      
      log.info(`[TG PUBLISH] Итоговый chatId ДО преобразования:`, { chatId, type: typeof chatId });

      // Если chatId undefined/null, пробуем альтернативные источники
      if (chatId === undefined || chatId === null) {
        chatId = target.chatId ?? target.externalId;
        log.info(`[TG PUBLISH] Используем fallback chatId:`, { chatId, type: typeof chatId });
      }

      // Если chatId строка - пробуем преобразовать в число
      if (typeof chatId === 'string') {
        chatId = parseInt(chatId, 10);
        log.info(`[TG PUBLISH] Преобразовали chatId из строки в число:`, { chatId, isNaN: isNaN(chatId) });

        if (isNaN(chatId)) {
          log.error(`[TG PUBLISH] chatId cannot be parsed to number`, {
            originalChatId: target.targetId ?? target.chatId ?? target.externalId,
            type: typeof (target.targetId ?? target.chatId ?? target.externalId)
          });
          return {
            success: false,
            error: `Invalid chatId: cannot parse to number`,
            code: 'INVALID_CHAT_ID'
          };
        }
      }

      // Валидация: chatId ДОЛЖЕН быть числом
      if (typeof chatId !== 'number') {
        log.error(`[TG PUBLISH] chatId must be number`, {
          chatId,
          chatIdType: typeof chatId
        });
        return {
          success: false,
          error: `chatId must be number, got ${typeof chatId}`,
          code: 'INVALID_CHAT_ID_TYPE'
        };
      }

      log.info(`[TG PUBLISH] ✅ Final validated chatId: ${chatId} (type: ${typeof chatId})`);

      // Проверяем тип target (поддерживаем как старые, так и новые типы)
      // Старые типы: tg_channel, tg_group
      // Новые типы: telegram_channel, telegram_chat
      const validTypes = ['tg_channel', 'tg_group', 'telegram_channel', 'telegram_chat'];
      if (!validTypes.includes(type)) {
        log.error(`[TG PUBLISH] Неподдерживаемый тип target: ${type}`);
        return { success: false, error: `Unsupported target type: ${type}`, code: 'INVALID_TARGET_TYPE' };
      }

      // Подготавливаем и обрабатываем media-файлы перед публикацией
      let processedAttachments = [];
      try {
        processedAttachments = await mediaProcessorService.prepareAttachments(post.attachments || []);
      } catch (error) {
        log.error('[TG PUBLISH] Error preparing media files', { error: error.message });
        return { success: false, error: 'Failed to prepare media files', code: 'MEDIA_PREP_ERROR' };
      }

      try {
        const caption = post.content || '';
        const attachments = processedAttachments;

        // Определяем метод отправки в зависимости от количества и типа медиа
        log.info(`[TG PUBLISH] Attachments ready: count=${attachments.length}`, {
          types: attachments.map((a, i) => `${i}: type="${a.type}", path="${a.path.slice(-50)}"`)
        });

        if (attachments.length === 0) {
          // Текстовое сообщение
          log.info(`[TG PUBLISH] Sending text message for post ${post.id}`);
          const result = await this.sendMessage(token.accessToken, chatId, caption);
          return result;
        } else if (attachments.length === 1) {
          // Один медиафайл
          const attachment = attachments[0];
          log.info(`[TG PUBLISH] Single attachment: type="${attachment.type}", path="${attachment.path}"`);

          if (attachment.type === 'image') {
            log.info(`[TG PUBLISH] Sending photo for post ${post.id} to chatId ${chatId}`);
            const result = await this.sendPhoto(token.accessToken, chatId, attachment.path, caption);
            return result;
          } else if (attachment.type === 'video') {
            log.info(`[TG PUBLISH] Sending video for post ${post.id} to chatId ${chatId}`);
            const result = await this.sendVideo(token.accessToken, chatId, attachment.path, caption);
            return result;
          } else {
            log.error(`[TG PUBLISH] Unsupported attachment type: ${attachment.type}`);
            return { success: false, error: `Unsupported attachment type: ${attachment.type}`, code: 'INVALID_ATTACHMENT_TYPE' };
          }
        } else {
          // Несколько медиафайлов - отправляем как media group
          const result = await this.sendMediaGroup(token.accessToken, chatId, attachments, caption);
          return result;
        }
      } catch (error) {
        log.error('[TG PUBLISH] Critical error in publishToTarget', {
          error: error.message,
          stack: error.stack,
          chatId,
          postId: post.id
        });
        return {
          success: false,
          error: error.message,
          code: 'PUBLISH_ERROR'
        };
      } finally {
        // Очищаем временные файлы после публикации (успешной или неуспешной)
        await mediaProcessorService.cleanup(processedAttachments);
      }
    } catch (error) {
      log.error('[TG PUBLISH] Error in publishToTarget validation', {
        error: error.message,
        stack: error.stack,
        target
      });
      return {
        success: false,
        error: error.message,
        code: 'VALIDATION_ERROR'
      };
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

      log.info(`[TG API] Ответ от Telegram sendMessage:`, {
        ok: data.ok,
        status: response.status,
        error_code: data.error_code,
        description: data.description,
        chatId: chatId,
        textLength: (text || '').length
      });

      if (!data.ok) {
        log.error(`[TG API] Ошибка Telegram API:`, {
          error_code: data.error_code,
          description: data.description,
          chatId: chatId
        });
        return {
          success: false,
          code: data.error_code,
          error: data.description || 'Unknown error'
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

      log.info(`[TG API] Ответ от Telegram sendPhoto:`, {
        ok: data.ok,
        status: response.status,
        error_code: data.error_code,
        description: data.description,
        chatId: chatId,
        filePath: filePath,
        captionLength: (caption || '').length
      });

      if (!data.ok) {
        log.error(`[TG API] Ошибка Telegram sendPhoto:`, {
          error_code: data.error_code,
          description: data.description,
          chatId: chatId
        });
        return {
          success: false,
          code: data.error_code,
          error: data.description || 'Unknown error'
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

      log.info(`[TG API] Ответ от Telegram sendVideo:`, {
        ok: data.ok,
        status: response.status,
        error_code: data.error_code,
        description: data.description,
        chatId: chatId,
        filePath: filePath,
        captionLength: (caption || '').length
      });

      if (!data.ok) {
        log.error(`[TG API] Ошибка Telegram sendVideo:`, {
          error_code: data.error_code,
          description: data.description,
          chatId: chatId
        });
        return {
          success: false,
          code: data.error_code,
          error: data.description || 'Unknown error'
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
          error: data.description || 'Unknown error'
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
