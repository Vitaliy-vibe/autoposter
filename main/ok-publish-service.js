/**
 * OK Publish Service - Сервис для публикации постов в Одноклассники (OK.ru)
 * 
 * Использует токен, полученный через VK ID Widget, для вызова OK API.
 * 
 * OK API Documentation:
 * - mediatopic.post: https://apiok.ru/ru/doc/methods/rest/mediatopic/mediatopic.post
 * - photosV2.upload: https://apiok.ru/ru/doc/methods/rest/photosV2/photosV2.upload
 */

const VK_CONFIG = require('./vk-config');
const databaseService = require('./database-service');
const fs = require('fs');
const FormData = require('form-data');
const mediaProcessorService = require('./media-processor-service');
require('dotenv').config();

// OK API Configuration
const OK_CONFIG = {
  appId: process.env.OK_APP_ID,
  publicKey: process.env.OK_PUBLIC_KEY,
  secretKey: process.env.OK_SECRET_KEY,
  redirectUri: process.env.OK_REDIRECT_URI
};

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[OK PUBLISH INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[OK PUBLISH ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[OK PUBLISH WARN] ${new Date().toISOString()} - ${message}`, safeData);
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
 * Сервис публикации в OK
 */
class OKPublishService {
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
   * Получение токена OK из БД
   * @returns {Promise<Object|null>} Данные токена или null
   */
  async getToken() {
    try {
      const token = await databaseService.getToken('ok');
      if (!token || !token.accessToken) {
        log.error('Токен OK не найден');
        return null;
      }
      return token;
    } catch (error) {
      log.error('Ошибка при получении токена OK', { error: error.message });
      return null;
    }
  }

  /**
   * Публикация поста в OK
   * Использует токен, полученный через VK ID Widget.
   * 
   * @param {Object} post - Объект поста
   * @returns {Promise<Object>} Результат публикации
   */
  async publishPost(post) {
    const postId = post.id;
    
    log.info(`[OK PUBLISH] Начало публикации поста`, {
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
    
    // Проверяем, есть ли targets для публикации
    const allTargets = post.targets || [];
    if (!Array.isArray(allTargets) || allTargets.length === 0) {
      log.warn(`[OK PUBLISH] Нет targets для публикации поста ${postId}`);
      return {
        success: false,
        error: 'No targets specified for publication'
      };
    }

    // Фильтруем только OK targets (используем platform вместо provider для надежности)
    const targets = allTargets.filter(t => t.platform === 'ok' || t.provider === 'ok');
    
    if (targets.length === 0) {
      log.warn(`[OK PUBLISH] Нет OK targets для публикации поста ${postId}`);
      return {
        success: false,
        error: 'No OK targets specified for publication'
      };
    }

    log.info(`[OK PUBLISH] Найдено ${targets.length} OK целей для публикации`, {
      targets: targets.map(t => ({ type: t.type, id: t.targetId, provider: t.provider }))
    });

    // Получаем токен OK
    const token = await this.getToken();
    if (!token) {
      log.error(`[OK PUBLISH] Токен OK не найден для поста ${postId}`);
      return {
        success: false,
        error: 'OK token not found. Please authorize first.'
      };
    }

    // Публикуем в каждый target
    const results = [];
    let hasSuccess = false;
    let hasError = false;

    for (const target of targets) {

      log.info(`[OK PUBLISH] Публикация в target: ${target.type}:${target.targetId}`);
      
      try {
        const result = await this.publishToTarget(post, target, token);
        results.push(result);
        
        if (result.success) {
          hasSuccess = true;
          log.info(`[OK PUBLISH] Успешная публикация в ${target.type}:${target.targetId}`);
        } else {
          hasError = true;
          log.error(`[OK PUBLISH] Ошибка публикации в ${target.type}:${target.targetId}`, { error: result.error || 'Unknown error' });
        }
      } catch (error) {
        hasError = true;
        log.error(`[OK PUBLISH] Исключение при публикации в ${target.type}:${target.targetId}`, { error: error.message });
        results.push({
          success: false,
          target,
          error: error.message
        });
      }
    }

    // Формируем общий результат
    let finalResult;
    if (hasSuccess && !hasError) {
      log.info(`[OK PUBLISH] Пост ${postId} успешно опубликован во все OK targets`);
      
      // Обновляем статус поста в БД
      const updatedPost = {
        ...post,
        status: 'published',
        publishedAt: new Date().toISOString()
      };
      
      await databaseService.savePost(updatedPost);
      
      finalResult = {
        success: true,
        postId,
        results
      };
    } else if (hasSuccess && hasError) {
      log.warn(`[OK PUBLISH] Пост ${postId} опубликован частично в OK`);
      finalResult = {
        success: true,
        partial: true,
        postId,
        results,
        message: 'Post published to some targets, but failed for others'
      };
    } else {
      log.error(`[OK PUBLISH] Пост ${postId} не опубликован ни в один OK target`);
      finalResult = {
        success: false,
        postId,
        results,
        error: 'Failed to publish to any OK target'
      };
    }

    this.publishing.delete(postId);
    log.info(`[OK PUBLISH] Завершена попытка публикации поста`, { postId });
    return finalResult;
  }

  /**
   * Публикация в конкретный target
   * @param {Object} post - Объект поста
   * @param {Object} target - Target для публикации
   * @param {Object} token - Токен OK
   * @returns {Promise<Object>} Результат публикации
   */
  async publishToTarget(post, target, token) {
    const { type, targetId } = target;
    
    // Проверяем тип target
    if (type !== 'ok_user' && type !== 'ok_group') {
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
      // Подготавливаем attachments для OK API
      const attachmentObjects = await this.prepareAttachments(processedAttachments, token, targetId);

      // Формируем параметры для mediatopic.post
      const params = {
        application_key: OK_CONFIG.publicKey,
        method: 'mediatopic.post',
        format: 'json',
        access_token: token.accessToken,
        type: 'USER_STATUS', // Тип записи
        attachment: JSON.stringify(attachmentObjects),
        text: post.content || ''
      };

      // Добавляем groupId для групп
      if (type === 'ok_group') {
        params.groupId = targetId;
      }

      // Формируем подпись MD5
      const crypto = require('crypto');
      const sortedKeys = Object.keys(params).sort();
      const signString = sortedKeys
        .map(key => `${key}=${params[key]}`)
        .join('');
      
      // Используем sessionSecret из токена (если есть) или секретный ключ приложения
      const signStringWithSecret = signString + (token.sessionSecret || process.env.OK_SECRET_KEY);
      const signature = crypto
        .createHash('md5')
        .update(signStringWithSecret)
        .digest('hex');

      // Формируем URL для запроса с подписью
      const urlParams = new URLSearchParams({
        ...params,
        sig: signature
      });
      const url = `https://api.ok.ru/fb.do?${urlParams.toString()}`;
      
      const response = await fetch(url);
      
      // Проверяем статус HTTP ответа
      if (!response.ok) {
        log.error('Ошибка HTTP при публикации в OK', { status: response.status, statusText: response.statusText, target });
        return {
          success: false,
          code: response.status,
          message: `HTTP error: ${response.status} ${response.statusText}`,
          target
        };
      }
      
      const data = await response.json();

      if (data.error_code) {
        return {
          success: false,
          code: data.error_code,
          message: data.error_msg || 'Unknown error',
          target
        };
      }

      if (data && data.post_id) {
        return {
          success: true,
          postId: data.post_id,
          target
        };
      }

      return {
        success: false,
        message: 'Unexpected response from OK API',
        target
      };
    } finally {
      // Очищаем временные файлы после публикации (успешной или неуспешной)
      await mediaProcessorService.cleanup(processedAttachments);
    }
  }

  /**
   * Подготовка attachments для публикации
   * @param {Array} attachments - Массив attachments
   * @param {Object} token - Токен OK
   * @param {string} targetId - ID target (userId или groupId)
   * @returns {Promise<Array>} Массив объектов attachments для OK API
   */
  async prepareAttachments(attachments, token, targetId) {
    const attachmentObjects = [];
    let successfulAttachments = 0;
    let failedAttachments = 0;

    for (const attachment of attachments) {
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
        const photoObject = await this.uploadPhoto(attachment, token, targetId);
        if (photoObject) {
          attachmentObjects.push(photoObject);
          successfulAttachments++;
        } else {
          failedAttachments++;
        }
      } else if (attachment.type === 'video') {
        // TODO: Реализовать загрузку видео (best effort)
        log.warn('Video upload not implemented yet for OK');
        failedAttachments++;
      }
    }

    // Логируем итог подготовки вложений
    log.info('Attachments preparation summary', {
      total: attachments.length,
      successful: successfulAttachments,
      failed: failedAttachments,
      attachmentsInPayload: attachmentObjects.length
    });

    return attachmentObjects;
  }

  /**
   * Загрузка фото в OK
   * @param {Object} attachment - Attachment с фото
   * @param {Object} token - Токен OK
   * @param {string} targetId - ID target
   * @returns {Promise<Object|null>} Объект фото для OK API или null
   */
  async uploadPhoto(attachment, token, targetId) {
    try {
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

      // 1. Получаем URL для загрузки
      const uploadUrl = await this.getPhotoUploadUrl(token, targetId);
      if (!uploadUrl) {
        log.error('Failed to get photo upload URL');
        return null;
      }

      // 2. Загружаем файл
      const uploadResult = await this.uploadFileToServer(uploadUrl, attachment.path);
      if (!uploadResult) {
        log.error('Failed to upload file');
        return null;
      }

      // Формируем объект attachment для OK API
      const photoObject = {
        type: 'photo',
        list: [
          {
            id: uploadResult.photo_id
          }
        ]
      };

      return photoObject;
    } catch (error) {
      log.error('Error uploading photo', { error: error.message, attachment });
      return null;
    }
  }

  /**
   * Получение URL сервера для загрузки фото
   * @param {Object} token - Токен OK
   * @param {string} targetId - ID target
   * @returns {Promise<string|null>} URL сервера или null
   */
  async getPhotoUploadUrl(token, targetId) {
    try {
      const params = {
        application_key: OK_CONFIG.publicKey,
        method: 'photosV2.getUploadUrl',
        format: 'json',
        access_token: token.accessToken,
        gid: targetId // ID группы или пользователя
      };

      // Формируем подпись MD5
      const crypto = require('crypto');
      const sortedKeys = Object.keys(params).sort();
      const signString = sortedKeys
        .map(key => `${key}=${params[key]}`)
        .join('');
      
      const signStringWithSecret = signString + (token.sessionSecret || process.env.OK_SECRET_KEY);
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
      
      // Проверяем статус HTTP ответа
      if (!response.ok) {
        log.error('Ошибка HTTP при получении URL загрузки фото', { status: response.status, statusText: response.statusText });
        return null;
      }
      
      const data = await response.json();

      if (data.error_code) {
        log.error('Error getting photo upload URL', { error: data });
        return null;
      }

      if (data && data.upload_url) {
        return data.upload_url;
      }

      return null;
    } catch (error) {
      log.error('Error in getPhotoUploadUrl', { error: error.message });
      return null;
    }
  }

  /**
   * Загрузка файла на сервер OK
   * @param {string} uploadUrl - URL сервера загрузки
   * @param {string} filePath - Путь к файлу
   * @returns {Promise<Object|null>} Результат загрузки или null
   */
  async uploadFileToServer(uploadUrl, filePath) {
    try {
      const formData = new FormData();
      formData.append('pic1', fs.createReadStream(filePath));

      const response = await fetch(uploadUrl, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (data.error_code) {
        log.error('Error uploading file', { error: data });
        return null;
      }

      if (data && data.photos && data.photos.length > 0) {
        return data.photos[0];
      }

      return null;
    } catch (error) {
      log.error('Error in uploadFileToServer', { error: error.message });
      return null;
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
module.exports = new OKPublishService();
