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
      const allTargets = post.targets || [];
      
      // Фильтруем только MAX targets (используем platform вместо provider для надежности)
      const targets = allTargets.filter(t => t.platform === 'max' || t.provider === 'max');
      
      if (targets.length === 0) {
        log.warn(`[MAX PUBLISH] No MAX targets for post ${postId}`);
        return { success: false, error: 'No MAX targets specified' };
      }

      log.info(`[MAX PUBLISH] Найдено ${targets.length} MAX целей для публикации`, {
        targets: targets.map(t => ({ type: t.type, id: t.type === 'max_bot' ? t.externalId : t.chatId }))
      });

      // Публикуем в каждый target
      const results = [];
      let successCount = 0;
      let failureCount = 0;

      for (const target of targets) {
        const targetChatId = target.type === 'max_bot' ? target.externalId : target.chatId;
        log.info(`[MAX PUBLISH] Target: ${target.type} ${targetChatId}`);
 
        try {
          const result = await this.publishToTarget(post, target, token);
          
          // Добавляем информацию о target в результат
          const detailedResult = {
            ...result,
            targetId: targetChatId,
            targetType: target.type,
            platform: 'max'
          };
          
          results.push(detailedResult);
 
          if (!result.success) {
            failureCount++;
            // ✅ ИСПРАВЛЕНИЕ: используем result.error вместо result.message
            log.error(`[MAX PUBLISH] Error: ${result.error || 'Unknown error'}`, { target });
          } else {
            successCount++;
            log.info(`[MAX PUBLISH] Success for target ${target.type} ${targetChatId}`);
          }
        } catch (error) {
          failureCount++;
          results.push({
            success: false,
            error: error.message,
            targetId: targetChatId,
            targetType: target.type,
            platform: 'max'
          });
          log.error(`[MAX PUBLISH] Error: ${error.message}`, { target });
        }
      }

      // Детализированный результат публикации
      const totalTargets = targets.length;
      const allSuccess = failureCount === 0;
      const partialSuccess = successCount > 0 && failureCount > 0;
      
      if (allSuccess) {
        log.info(`[MAX PUBLISH] All targets published successfully for post ${postId}`);
        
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
        log.warn(`[MAX PUBLISH] Partial success for post ${postId}: ${successCount}/${totalTargets} targets published`);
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
        log.warn(`[MAX PUBLISH] All targets failed for post ${postId}`);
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
    try {
      // Детальное логирование входящих данных
      const { type, chatId: rawChatId, externalId, targetId } = target;
      log.info(`[MAX PUBLISH] Входящий target:`, {
        id: target.id,
        type,
        provider: target.provider,
        platform: target.platform,
        rawChatId,
        rawChatIdType: typeof rawChatId,
        externalId,
        externalIdType: typeof externalId,
        targetId,
        targetIdType: typeof targetId,
        postId: post.id
      });

      // Проверяем тип target
      if (type !== 'max_chat' && type !== 'max_group' && type !== 'max_bot') {
        log.error(`[MAX PUBLISH] Неподдерживаемый тип target: ${type}`);
        return { success: false, error: `Unsupported target type: ${type}`, code: 'INVALID_TARGET_TYPE' };
      }

      // Получаем targetChatId из доступных полей
      // Для MAX: chatId (string) для max_chat/max_group, externalId (string) для max_bot
      const possibleChatIdSources = {
        chatId: { value: rawChatId, type: typeof rawChatId },
        externalId: { value: externalId, type: typeof externalId },
        targetId: { value: targetId, type: typeof targetId }
      };
      log.info(`[MAX PUBLISH] Возможные источники targetChatId:`, possibleChatIdSources);
      
      // Для max_bot используем externalId, иначе chatId
      let targetChatId = type === 'max_bot' ? externalId : rawChatId;
      
      log.info(`[MAX PUBLISH] Итоговый targetChatId ДО очистки:`, { targetChatId, type: typeof targetChatId });

      // Если targetChatId undefined/null, пробуем альтернативные источники
      if (targetChatId === undefined || targetChatId === null) {
        if (type === 'max_bot') {
          targetChatId = rawChatId ?? targetId;
        } else {
          targetChatId = externalId ?? targetId;
        }
        log.info(`[MAX PUBLISH] Используем fallback targetChatId:`, { targetChatId, type: typeof targetChatId });
      }

      // Если targetChatId число - преобразуем в строку
      if (typeof targetChatId === 'number') {
        targetChatId = targetChatId.toString();
        log.info(`[MAX PUBLISH] Преобразовали targetChatId из числа в строку:`, { targetChatId });
      }

      // Если targetChatId строка - убираем лишние кавычки
      if (typeof targetChatId === 'string') {
        const cleanedChatId = targetChatId.replace(/^["']|["']$/g, '').trim();
        if (cleanedChatId !== targetChatId) {
          log.info(`[MAX PUBLISH] Очистили targetChatId от кавычек:`, {
            original: targetChatId,
            cleaned: cleanedChatId
          });
          targetChatId = cleanedChatId;
        }
      }

      // Валидация: chatId не должен быть пустым
      if (!targetChatId || (typeof targetChatId === 'string' && targetChatId.trim() === '')) {
        log.error(`[MAX PUBLISH] targetChatId is empty`, {
          type,
          targetChatId,
          originalChatId: rawChatId,
          originalExternalId: externalId
        });
        return {
          success: false,
          error: type === 'max_bot' ? 'externalId is empty' : 'chatId is empty',
          code: 'EMPTY_CHAT_ID'
        };
      }

      log.info(`[MAX PUBLISH] Final validated targetChatId: "${targetChatId}" (type: ${typeof targetChatId})`);

      // Подготавливаем и обрабатываем media-файлы перед публикацией
      let processedAttachments = [];
      try {
        processedAttachments = await mediaProcessorService.prepareAttachments(post.attachments || []);
      } catch (error) {
        log.error('[MAX PUBLISH] Error preparing media files', { error: error.message });
        return { success: false, error: 'Failed to prepare media files', code: 'MEDIA_PREP_ERROR' };
      }

      try {
        // Подготавливаем сообщение для MAX API
        const messagePayload = await this.prepareMessage(post, processedAttachments);

        log.info(`[MAX PUBLISH] Отправляем сообщение: type=${type}, targetChatId=${targetChatId}`);

        // Отправляем сообщение через MAX API
        const result = await this.sendMessage(targetChatId, messagePayload, token);

        return {
          success: true,
          messageId: result.message_id,
          target
        };
      } catch (error) {
        log.error('[MAX PUBLISH] Error publishing to target', {
          error: error.message,
          stack: error.stack,
          targetChatId,
          targetType: type
        });
        return { success: false, error: error.message, code: 'PUBLISH_ERROR', targetId: targetChatId };
      } finally {
        // Очищаем временные файлы после публикации (успешной или неуспешной)
        await mediaProcessorService.cleanup(processedAttachments);
      }
    } catch (error) {
      log.error('[MAX PUBLISH] Critical error in publishToTarget', {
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
   * Подготовка сообщения для отправки
   * @param {Object} post - Объект поста
   * @param {Array} attachments - Массив обработанных attachments
   * @returns {Promise<Object>} Payload для отправки
   */
  async prepareMessage(post, attachments) {
    const payload = {
      text: post.content || ''
    };

    // ✅ ИСПРАВЛЕНИЕ: Улучшенная обработка вложений
    if (attachments.length > 0) {
      payload.attachments = [];
      let successfulAttachments = 0;
      let failedAttachments = 0;

      for (const attachment of attachments) {
        try {
          // Валидируем вложение перед подготовкой
          const validation = this.validateAttachment(attachment);
          if (!validation.valid) {
            log.warn('Attachment validation failed', {
              error: validation.error,
              attachmentId: attachment.id,
              type: attachment.type
            });
            failedAttachments++;
            continue;
          }

          if (attachment.type === 'image') {
            // Для MAX бот API можно отправлять изображения как base64 или URL
            const imageAttachment = await this.prepareImageAttachment(attachment);
            if (imageAttachment) {
              payload.attachments.push(imageAttachment);
              successfulAttachments++;
            } else {
              failedAttachments++;
              log.warn('Failed to prepare image attachment', { attachmentId: attachment.id });
            }
          } else if (attachment.type === 'video') {
            // Подготовка видео
            const videoAttachment = await this.prepareVideoAttachment(attachment);
            if (videoAttachment) {
              payload.attachments.push(videoAttachment);
              successfulAttachments++;
            } else {
              failedAttachments++;
              log.warn('Failed to prepare video attachment', { attachmentId: attachment.id });
            }
          } else {
            log.warn('Unknown attachment type', { type: attachment.type, attachmentId: attachment.id });
            failedAttachments++;
          }
        } catch (error) {
          failedAttachments++;
          log.error('Error processing attachment', { error: error.message, attachmentId: attachment.id });
        }
      }

      // ✅ ИСПРАВЛЕНИЕ: Логируем итог подготовки вложений
      log.info('Attachments preparation summary', {
        total: attachments.length,
        successful: successfulAttachments,
        failed: failedAttachments,
        attachmentsInPayload: payload.attachments.length
      });

      // Если все вложения не удались, но текст есть - отправляем с текстом
      if (successfulAttachments === 0 && attachments.length > 0) {
        log.warn('All attachments failed to process, will send text only', {
          totalAttachments: attachments.length
        });
        delete payload.attachments;
      }
    }

    return payload;
  }

  /**
   * Подготовка изображения для отправки в MAX
   * @param {Object} attachment - Attachment с изображением
   * @returns {Promise<Object|null>} Объект attachment или null
   */
  async prepareImageAttachment(attachment) {
    try {
      const fs = require('fs');
      
      // ЯВНАЯ ВАЛИДАЦИЯ: path обязателен
      if (!attachment.path) {
        const error = 'Attachment не содержит path. Файл не может быть загружен.';
        log.error('[MAX IMAGE] ОШИБКА: Attachment has no path', { attachmentId: attachment.id });
        throw new Error(error);
      }

      // Проверяем, что path не пустой
      if (typeof attachment.path !== 'string' || attachment.path.trim() === '') {
        const error = 'Attachment path пустой или не строка. Файл не может быть загружен.';
        log.error('[MAX IMAGE] ОШИБКА: Attachment path is empty', { attachmentId: attachment.id, path: attachment.path });
        throw new Error(error);
      }

      // Если есть URL - используем его (предпочтительный способ для MAX)
      if (attachment.url) {
        log.info('[MAX IMAGE] Используем URL для изображения', { url: attachment.url });
        return {
          type: 'image',
          payload: {
            url: attachment.url
          }
        };
      }

      // Проверяем существование файла
      if (!fs.existsSync(attachment.path)) {
        const error = `Файл не найден по пути: ${attachment.path}. Убедитесь, что файл сохранен на диск.`;
        log.error('[MAX IMAGE] ОШИБКА: File not found', { path: attachment.path, attachmentId: attachment.id });
        throw new Error(error);
      }

      // Проверяем размер файла (MAX API может ограничивать размер base64)
      const stats = fs.statSync(attachment.path);
      const maxBase64Size = 5 * 1024 * 1024; // 5MB для base64
      
      if (stats.size > maxBase64Size) {
        log.warn('[MAX IMAGE] Файл слишком большой для base64', { 
          size: stats.size, 
          maxSize: maxBase64Size,
          path: attachment.path
        });
        // Для больших файлов пробуем загрузить через upload API
        return await this.uploadFileToMax(attachment, 'image');
      }

      // Читаем файл и конвертируем в base64 для маленьких файлов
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

      // Формат для MAX API: используем payload с URL или base64 data
      // MAX API ожидает { type: 'image', payload: { url: '...' } } или base64 в content
      return {
        type: 'image',
        payload: {
          content: `data:${mimeType};base64,${base64Image}`
        }
      };
    } catch (error) {
      log.error('Error preparing image attachment', { error: error.message, attachment });
      return null;
    }
  }

  /**
   * Подготовка видео для отправки в MAX
   * @param {Object} attachment - Attachment с видео
   * @returns {Promise<Object|null>} Объект attachment или null
   */
  async prepareVideoAttachment(attachment) {
    try {
      const fs = require('fs');
      
      // ЯВНАЯ ВАЛИДАЦИЯ: path обязателен
      if (!attachment.path) {
        const error = 'Attachment не содержит path. Файл не может быть загружен.';
        log.error('[MAX VIDEO] ОШИБКА: Attachment has no path', { attachmentId: attachment.id });
        throw new Error(error);
      }

      // Проверяем, что path не пустой
      if (typeof attachment.path !== 'string' || attachment.path.trim() === '') {
        const error = 'Attachment path пустой или не строка. Файл не может быть загружен.';
        log.error('[MAX VIDEO] ОШИБКА: Attachment path is empty', { attachmentId: attachment.id, path: attachment.path });
        throw new Error(error);
      }

      // Если есть URL - используем его (предпочтительный способ для MAX)
      if (attachment.url) {
        log.info('[MAX VIDEO] Используем URL для видео', { url: attachment.url });
        return {
          type: 'video',
          payload: {
            url: attachment.url
          }
        };
      }

      // Проверяем существование файла
      if (!fs.existsSync(attachment.path)) {
        const error = `Файл не найден по пути: ${attachment.path}. Убедитесь, что файл сохранен на диск.`;
        log.error('[MAX VIDEO] ОШИБКА: File not found', { path: attachment.path, attachmentId: attachment.id });
        throw new Error(error);
      }

      // Проверяем размер видео (видео обычно большие, base64 может не работать)
      const stats = fs.statSync(attachment.path);
      const maxSize = 50 * 1024 * 1024; // 50 MB
      const maxBase64Size = 5 * 1024 * 1024; // 5MB для base64
      
      if (stats.size > maxSize) {
        log.warn('Video too large', { size: stats.size, maxSize });
        return null;
      }

      // Для видео файлов больше 5MB - пробуем загрузить через upload API
      if (stats.size > maxBase64Size) {
        log.info('[MAX VIDEO] Файл слишком большой для base64, пробуем загрузить', { 
          size: stats.size, 
          maxBase64Size 
        });
        return await this.uploadFileToMax(attachment, 'video');
      }

      // Читаем файл и конвертируем в base64 для маленьких видео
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

      // Формат для MAX API: используем payload с base64 data
      return {
        type: 'video',
        payload: {
          content: `data:${mimeType};base64,${base64Video}`
        }
      };
    } catch (error) {
      log.error('Error preparing video attachment', { error: error.message, attachment });
      return null;
    }
  }

  /**
   * Загрузка файла на сервер MAX через Files API
   * @param {Object} attachment - Attachment с файлом
   * @param {string} type - Тип файла ('image' или 'video')
   * @returns {Promise<Object|null>} Объект attachment с URL или null
   */
  async uploadFileToMax(attachment, type) {
    try {
      const fs = require('fs');
      const FormData = require('form-data');
      
      log.info('[MAX UPLOAD] Начало загрузки файла на MAX', {
        type,
        path: attachment.path,
        name: attachment.name
      });

      // Проверяем существование файла
      if (!fs.existsSync(attachment.path)) {
        throw new Error(`Файл не найден: ${attachment.path}`);
      }

      // Получаем токен
      const token = await this.getBotToken();
      if (!token || !token.accessToken) {
        throw new Error('Не удалось получить токен MAX для загрузки файла');
      }

      // Формируем FormData для загрузки файла
      const formData = new FormData();
      formData.append('file', fs.createReadStream(attachment.path), attachment.name || `${type}_${Date.now()}`);

      // Загружаем файл на MAX API
      const uploadUrl = `${this.apiBaseUrl}/files/upload`;
      
      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'Authorization': token.accessToken,
          ...formData.getHeaders()
        },
        body: formData
      });

      if (!response.ok) {
        const errorText = await response.text();
        log.error('[MAX UPLOAD] Ошибка загрузки файла', { 
          status: response.status, 
          error: errorText 
        });
        throw new Error(`Ошибка загрузки файла: ${response.status}`);
      }

      const uploadResult = await response.json();
      
      log.info('[MAX UPLOAD] Файл загружен успешно', { result: uploadResult });

      // Если получили file_id или url - используем его в правильном формате для MAX API
      if (uploadResult.file_id) {
        return {
          type: type,
          payload: {
            file_id: uploadResult.file_id
          }
        };
      }

      if (uploadResult.url || uploadResult.file_url) {
        const url = uploadResult.url || uploadResult.file_url;
        return {
          type: type,
          payload: {
            url: url
          }
        };
      }

      // Если загрузка не удалась, пробуем вернуть base64 как fallback
      log.warn('[MAX UPLOAD] Не удалось загрузить файл, используем base64 fallback');
      
      const fileBuffer = fs.readFileSync(attachment.path);
      const base64Content = fileBuffer.toString('base64');
      
      const ext = attachment.path.split('.').pop().toLowerCase();
      const mimeTypes = {
        'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'png': 'image/png',
        'mp4': 'video/mp4', 'mov': 'video/quicktime', 'webm': 'video/webp'
      };
      const mimeType = mimeTypes[ext] || (type === 'image' ? 'image/jpeg' : 'video/mp4');

      return {
        type: type,
        payload: {
          content: `data:${mimeType};base64,${base64Content}`
        }
      };
    } catch (error) {
      log.error('[MAX UPLOAD] Критическая ошибка загрузки файла', { 
        error: error.message, 
        type, 
        path: attachment.path 
      });
      
      // Fallback: пробуем base64 даже для больших файлов
      try {
        const fs = require('fs');
        if (fs.existsSync(attachment.path)) {
          const fileBuffer = fs.readFileSync(attachment.path);
          const base64Content = fileBuffer.toString('base64');
          
          const ext = attachment.path.split('.').pop().toLowerCase();
          const mimeTypes = {
            'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'png': 'image/png',
            'mp4': 'video/mp4', 'mov': 'video/quicktime', 'webm': 'video/webp'
          };
          const mimeType = mimeTypes[ext] || (type === 'image' ? 'image/jpeg' : 'video/mp4');

          log.info('[MAX UPLOAD] Используем base64 fallback для файла', {
            type,
            size: fileBuffer.length
          });

          return {
            type: type,
            payload: {
              content: `data:${mimeType};base64,${base64Content}`
            }
          };
        }
      } catch (fallbackError) {
        log.error('[MAX UPLOAD] Fallback также не удался', { error: fallbackError.message });
      }
      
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
    // ✅ ИСПРАВЛЕНИЕ: Проверяем обязательные параметры
    if (!chatId) {
      const error = 'Missing chatId for message';
      log.error(error);
      throw new Error(error);
    }

    if (!token || !token.accessToken) {
      const error = 'Missing or invalid token';
      log.error(error);
      throw new Error(error);
    }

    if (!payload) {
      const error = 'Missing message payload';
      log.error(error);
      throw new Error(error);
    }

    try {
      const url = `${this.apiBaseUrl}/messages/send`;
      
      const requestBody = {
        chat_id: String(chatId),  // Убеждаемся что chatId строка
        ...payload
      };

      // ✅ ИСПРАВЛЕНИЕ: Логируем детали запроса для отладки
      log.info('Sending message to MAX API', {
        url,
        chatId: String(chatId),
        hasText: !!payload.text,
        attachmentsCount: payload.attachments?.length || 0,
        textLength: payload.text?.length || 0
      });

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': token.accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      // ✅ ИСПРАВЛЕНИЕ: Пытаемся распарсить JSON всегда
      let data;
      try {
        data = await response.json();
      } catch (parseError) {
        log.error('Failed to parse MAX API response as JSON', { 
          status: response.status,
          statusText: response.statusText,
          parseError: parseError.message
        });
        throw new Error(`Invalid response from MAX API (status ${response.status}): ${response.statusText}`);
      }

      if (!response.ok) {
        log.error('MAX API returned error', { 
          status: response.status,
          statusText: response.statusText,
          apiError: data?.error || data?.message || data?.description || 'Unknown error',
          fullResponse: data,
          requestBody: {
            chat_id: requestBody.chat_id,
            textLength: requestBody.text?.length || 0,
            attachmentsCount: requestBody.attachments?.length || 0
          }
        });
        throw new Error(data?.error?.message || data?.message || data?.description || `MAX API error ${response.status}`);
      }

      // ✅ ИСПРАВЛЕНИЕ: Проверяем что response содержит expected поля
      if (!data.message_id && !data.ok) {
        log.warn('MAX API response missing expected fields', { data });
      }

      log.info('Message sent successfully to MAX', { 
        chatId: String(chatId), 
        messageId: data.message_id || 'unknown',
        fullResponse: data
      });
      
      return data;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Error in sendMessage', { 
        error: errorMessage, 
        chatId: String(chatId),
        hasToken: !!token,
        hasPayload: !!payload
      });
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
