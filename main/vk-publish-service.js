/**
 * VK Publish Service - Сервис для публикации постов в VK
 * 
 * Функциональность:
 * - Публикация постов на личную страницу VK (wall.post)
 * - Публикация постов в группы VK (wall.post)
 * - Загрузка изображений (photos.getWallUploadServer -> upload -> photos.saveWallPhoto)
 * - Обработка ошибок VK API
 * 
 * VK API Documentation:
 * - wall.post: https://dev.vk.com/ru/reference/wall/post
 * - Загрузка файлов: https://dev.vk.com/ru/api/upload
 */

const VK_CONFIG = require('./vk-config');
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
    console.log(`[VK PUBLISH INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[VK PUBLISH ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[VK PUBLISH WARN] ${new Date().toISOString()} - ${message}`, safeData);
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
 * Сервис публикации в VK
 */
class VKPublishService {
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
   * Получение токена VK из БД
   * @returns {Promise<Object|null>} Данные токена или null
   */
  async getToken() {
    try {
      const token = await databaseService.getToken('vk');
      if (!token || !token.accessToken) {
        log.error('Токен VK не найден');
        return null;
      }
      return token;
    } catch (error) {
      log.error('Ошибка при получении токена VK', { error: error.message });
      return null;
    }
  }

  /**
   * Публикация поста в VK
   * @param {Object} post - Объект поста
   * @returns {Promise<Object>} Результат публикации
   */
  async publishPost(post) {
    const postId = post.id;
    
    log.info(`[VK PUBLISH] Начало публикации поста`, {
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
    log.info(`[VK PUBLISH] Start post ${postId}`);

    try {
      // Проверяем наличие токена
      const token = await this.getToken();
      if (!token) {
        log.error(`[VK PUBLISH] Error: No token for post ${postId}`);
        return { success: false, error: 'No VK token available' };
      }

      // Получаем targets для поста
      const allTargets = post.targets || [];
      
      // Фильтруем только VK targets (используем platform вместо provider для надежности)
      const targets = allTargets.filter(t => t.platform === 'vk' || t.provider === 'vk');
      
      if (targets.length === 0) {
        log.warn(`[VK PUBLISH] No VK targets for post ${postId}`);
        return { success: false, error: 'No VK targets specified' };
      }

      log.info(`[VK PUBLISH] Найдено ${targets.length} VK целей для публикации`, {
        targets: targets.map(t => ({ type: t.type, id: t.ownerId || t.targetId }))
      });

      // Публикуем в каждый target
      const results = [];
      let allSuccess = true;

      for (const target of targets) {
        log.info(`[VK PUBLISH] Target: ${target.type} ${target.ownerId || target.targetId}`);

        try {
          const result = await this.publishToTarget(post, target, token);
          results.push(result);

          if (!result.success) {
            allSuccess = false;
            // ✅ ИСПРАВЛЕНИЕ: используем result.error вместо result.code/message
            log.error(`[VK PUBLISH] Error: ${result.error || 'Unknown error'}`, { target });
          } else {
            log.info(`[VK PUBLISH] Success for target ${target.type} ${target.ownerId || target.targetId}`);
          }
        } catch (error) {
          allSuccess = false;
          results.push({ success: false, error: error.message, target });
          log.error(`[VK PUBLISH] Error: ${error.message}`, { target });
        }
      }

      // Обновляем статус поста только если все публикации успешны
      if (allSuccess) {
        log.info(`[VK PUBLISH] All targets published successfully for post ${postId}`);
        
        // Обновляем статус поста в БД
        const updatedPost = {
          ...post,
          status: 'published',
          publishedAt: new Date().toISOString()
        };
        
        await databaseService.savePost(updatedPost);
        
        return { success: true, results };
      } else {
        log.warn(`[VK PUBLISH] Some targets failed for post ${postId}`);
        return { success: false, error: 'Some targets failed', results };
      }
    } catch (error) {
      log.error(`[VK PUBLISH] Error: ${error.message}`, { postId });
      return { success: false, error: error.message };
    } finally {
      this.publishing.delete(postId);
      log.info(`[VK PUBLISH] Завершена попытка публикации поста`, { postId });
    }
  }

  /**
   * Публикация в конкретный target
   * @param {Object} post - Объект поста
   * @param {Object} target - Target для публикации
   * @param {Object} token - Токен VK
   * @returns {Promise<Object>} Результат публикации
   */
  async publishToTarget(post, target, token) {
    const { type, ownerId } = target;
    
    // Проверяем тип target
    if (type !== 'vk_user' && type !== 'vk_group') {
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
      // Подготавливаем attachments для VK API
      const attachmentStrings = await this.prepareAttachments(processedAttachments, token, ownerId);

      // Формируем параметры для wall.post
      const params = new URLSearchParams({
        access_token: token.accessToken,
        v: VK_CONFIG.apiVersion,
        owner_id: ownerId.toString(),
        message: post.content || ''
      });

      // Добавляем from_group для групп
      if (type === 'vk_group') {
        params.append('from_group', '1');
      }

      // Добавляем attachments если есть
      if (attachmentStrings.length > 0) {
        params.append('attachments', attachmentStrings.join(','));
      }

      // Вызываем wall.post
      const url = `https://api.vk.com/method/wall.post?${params.toString()}`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        return {
          success: false,
          code: data.error.error_code,
          message: data.error.error_msg || 'Unknown error',
          target
        };
      }

      if (data.response && data.response.post_id) {
        return {
          success: true,
          postId: data.response.post_id,
          target
        };
      }

      return {
        success: false,
        message: 'Unexpected response from VK API',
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
   * @param {Object} token - Токен VK
   * @param {number} ownerId - ID владельца стены
   * @returns {Promise<Array>} Массив строк attachments
   */
  async prepareAttachments(attachments, token, ownerId) {
    const attachmentStrings = [];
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
        const photoString = await this.uploadPhoto(attachment, token, ownerId);
        if (photoString) {
          attachmentStrings.push(photoString);
          successfulAttachments++;
        } else {
          failedAttachments++;
        }
      } else if (attachment.type === 'video') {
        const videoString = await this.uploadVideo(attachment, token, ownerId);
        if (videoString) {
          attachmentStrings.push(videoString);
          successfulAttachments++;
        } else {
          failedAttachments++;
        }
      }
    }

    // Логируем итог подготовки вложений
    log.info('Attachments preparation summary', {
      total: attachments.length,
      successful: successfulAttachments,
      failed: failedAttachments,
      attachmentsInPayload: attachmentStrings.length
    });

    return attachmentStrings;
  }

  /**
   * Загрузка видео в VK
   * @param {Object} attachment - Attachment с видео
   * @param {Object} token - Токен VK
   * @param {number} ownerId - ID владельца стены
   * @returns {Promise<string|null>} Строка видео (video{owner_id}_{video_id}) или null
   */
  async uploadVideo(attachment, token, ownerId) {
    try {
      // ЯВНАЯ ВАЛИДАЦИЯ: path обязателен
      if (!attachment.path) {
        const error = 'Attachment не содержит path. Файл не может быть загружен.';
        log.error('[VK VIDEO] ОШИБКА: Attachment has no path', { attachmentId: attachment.id });
        throw new Error(error);
      }

      // Проверяем, что path не пустой
      if (typeof attachment.path !== 'string' || attachment.path.trim() === '') {
        const error = 'Attachment path пустой или не строка. Файл не может быть загружен.';
        log.error('[VK VIDEO] ОШИБКА: Attachment path is empty', { attachmentId: attachment.id, path: attachment.path });
        throw new Error(error);
      }

      // Проверяем существование файла
      if (!fs.existsSync(attachment.path)) {
        const error = `Файл не найден по пути: ${attachment.path}. Убедитесь, что файл сохранен на диск.`;
        log.error('[VK VIDEO] ОШИБКА: File not found', { path: attachment.path, attachmentId: attachment.id });
        throw new Error(error);
      }

      log.info(`[VK VIDEO] Начало загрузки видео`, {
        attachmentId: attachment.id,
        path: attachment.path,
        size: attachment.size
      });

      // 1. Получаем URL для загрузки через video.save
      const videoSaveResult = await this.getVideoSaveUrl(token, ownerId, attachment);
      if (!videoSaveResult) {
        log.error('[VK VIDEO] Failed to get video save URL');
        return null;
      }

      // 2. Загружаем файл на upload_url
      const uploadResult = await this.uploadVideoFile(videoSaveResult.upload_url, attachment.path);
      if (!uploadResult) {
        log.error('[VK VIDEO] Failed to upload video file');
        return null;
      }

      // 3. Ждем обработки видео (polling)
      const videoId = await this.waitForVideoProcessing(token, videoSaveResult.video_id, ownerId);
      if (!videoId) {
        log.error('[VK VIDEO] Failed to wait for video processing');
        return null;
      }

      // Возвращаем строку видео
      const videoString = `video${ownerId}_${videoId}`;
      log.info(`[VK VIDEO] Видео успешно загружено: ${videoString}`);
      
      return videoString;
    } catch (error) {
      log.error('[VK VIDEO] Error uploading video', { error: error.message, attachment });
      return null;
    }
  }

  /**
   * Получение URL для загрузки видео через video.save
   * @param {Object} token - Токен VK
   * @param {number} ownerId - ID владельца стены
   * @param {Object} attachment - Attachment с видео
   * @returns {Promise<Object|null>} Результат с upload_url и video_id
   */
  async getVideoSaveUrl(token, ownerId, attachment) {
    try {
      const params = new URLSearchParams({
        access_token: token.accessToken,
        v: VK_CONFIG.apiVersion,
        name: attachment.name || 'video.mp4',
        description: '', // Можно добавить описание
        wallpost: '1', // Видео будет опубликовано на стене
        group_id: ownerId < 0 ? Math.abs(ownerId).toString() : '',
        is_private: '0'
      });

      // Добавляем ссылку на видео, если есть
      if (attachment.url) {
        params.append('link', attachment.url);
      }

      const url = `https://api.vk.com/method/video.save?${params.toString()}`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        log.error('[VK VIDEO] Error in video.save', { error: data.error });
        return null;
      }

      if (data.response && data.response.upload_url && data.response.video_id) {
        return {
          upload_url: data.response.upload_url,
          video_id: data.response.video_id
        };
      }

      return null;
    } catch (error) {
      log.error('[VK VIDEO] Error in getVideoSaveUrl', { error: error.message });
      return null;
    }
  }

  /**
   * Загрузка видеофайла на сервер VK
   * @param {string} uploadUrl - URL сервера загрузки
   * @param {string} filePath - Путь к файлу
   * @returns {Promise<Object|null>} Результат загрузки или null
   */
  async uploadVideoFile(uploadUrl, filePath) {
    try {
      const formData = new FormData();
      formData.append('video_file', fs.createReadStream(filePath));

      const response = await fetch(uploadUrl, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (data.error) {
        log.error('[VK VIDEO] Error uploading video file', { error: data.error });
        return null;
      }

      return data;
    } catch (error) {
      log.error('[VK VIDEO] Error in uploadVideoFile', { error: error.message });
      return null;
    }
  }

  /**
   * Ожидание обработки видео (polling)
   * @param {Object} token - Токен VK
   * @param {number} videoId - ID видео
   * @param {number} ownerId - ID владельца
   * @returns {Promise<number|null>} ID обработанного видео или null
   */
  async waitForVideoProcessing(token, videoId, ownerId) {
    const maxAttempts = 30; // Максимум 30 попыток
    const interval = 2000; // 2 секунды между попытками

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const params = new URLSearchParams({
          access_token: token.accessToken,
          v: VK_CONFIG.apiVersion,
          videos: `${ownerId}_${videoId}`,
          extended: '0'
        });

        const url = `https://api.vk.com/method/video.get?${params.toString()}`;
        
        const response = await fetch(url);
        const data = await response.json();

        if (data.error) {
          log.error('[VK VIDEO] Error in video.get', { error: data.error });
          return null;
        }

        if (data.response && data.response.items && data.response.items.length > 0) {
          const video = data.response.items[0];
          
          // Проверяем статус обработки
          if (video.processing === 0 || video.processing === false) {
            log.info(`[VK VIDEO] Видео обработано за ${attempt + 1} попыток`);
            return video.id;
          }
          
          log.info(`[VK VIDEO] Видео обрабатывается... попытка ${attempt + 1}/${maxAttempts}`);
        }
      } catch (error) {
        log.error('[VK VIDEO] Error in waitForVideoProcessing', { error: error.message });
      }

      // Ждем перед следующей попыткой
      if (attempt < maxAttempts - 1) {
        await new Promise(resolve => setTimeout(resolve, interval));
      }
    }

    log.error('[VK VIDEO] Video processing timeout');
    return null;
  }

  /**
   * Загрузка фото на стену VK
   * @param {Object} attachment - Attachment с фото
   * @param {Object} token - Токен VK
   * @param {number} ownerId - ID владельца стены
   * @returns {Promise<string|null>} Строка фото (photo{owner_id}_{id}) или null
   */
  async uploadPhoto(attachment, token, ownerId) {
    try {
      // ЯВНАЯ ВАЛИДАЦИЯ: path обязателен
      if (!attachment.path) {
        const error = 'Attachment не содержит path. Файл не может быть загружен.';
        log.error('[VK PHOTO] ОШИБКА: Attachment has no path', { attachmentId: attachment.id });
        throw new Error(error);
      }

      // Проверяем, что path не пустой
      if (typeof attachment.path !== 'string' || attachment.path.trim() === '') {
        const error = 'Attachment path пустой или не строка. Файл не может быть загружен.';
        log.error('[VK PHOTO] ОШИБКА: Attachment path is empty', { attachmentId: attachment.id, path: attachment.path });
        throw new Error(error);
      }

      // Проверяем существование файла
      if (!fs.existsSync(attachment.path)) {
        const error = `Файл не найден по пути: ${attachment.path}. Убедитесь, что файл сохранен на диск.`;
        log.error('[VK PHOTO] ОШИБКА: File not found', { path: attachment.path, attachmentId: attachment.id });
        throw new Error(error);
      }

      // 1. Получаем URL для загрузки
      const uploadServerUrl = await this.getWallUploadServer(token, ownerId);
      if (!uploadServerUrl) {
        log.error('Failed to get wall upload server');
        return null;
      }

      // 2. Загружаем файл
      const uploadResult = await this.uploadFileToServer(uploadServerUrl, attachment.path);
      if (!uploadResult) {
        log.error('Failed to upload file');
        return null;
      }

      // 3. Сохраняем фото
      const savedPhoto = await this.saveWallPhoto(token, ownerId, uploadResult);
      if (!savedPhoto) {
        log.error('Failed to save wall photo');
        return null;
      }

      // Возвращаем строку фото
      return `photo${savedPhoto.owner_id}_${savedPhoto.id}`;
    } catch (error) {
      log.error('Error uploading photo', { error: error.message, attachment });
      return null;
    }
  }

  /**
   * Получение URL сервера для загрузки фото на стену
   * @param {Object} token - Токен VK
   * @param {number} ownerId - ID владельца стены
   * @returns {Promise<string|null>} URL сервера или null
   */
  async getWallUploadServer(token, ownerId) {
    try {
      const params = new URLSearchParams({
        access_token: token.accessToken,
        v: VK_CONFIG.apiVersion,
        group_id: ownerId < 0 ? Math.abs(ownerId).toString() : ''
      });

      const url = `https://api.vk.com/method/photos.getWallUploadServer?${params.toString()}`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        log.error('Error getting wall upload server', { error: data.error });
        return null;
      }

      if (data.response && data.response.upload_url) {
        return data.response.upload_url;
      }

      return null;
    } catch (error) {
      log.error('Error in getWallUploadServer', { error: error.message });
      return null;
    }
  }

  /**
   * Загрузка файла на сервер VK
   * @param {string} uploadUrl - URL сервера загрузки
   * @param {string} filePath - Путь к файлу
   * @returns {Promise<Object|null>} Результат загрузки или null
   */
  async uploadFileToServer(uploadUrl, filePath) {
    try {
      const formData = new FormData();
      formData.append('photo', fs.createReadStream(filePath));

      const response = await fetch(uploadUrl, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (data.error) {
        log.error('Error uploading file', { error: data.error });
        return null;
      }

      return data;
    } catch (error) {
      log.error('Error in uploadFileToServer', { error: error.message });
      return null;
    }
  }

  /**
   * Сохранение фото на стене
   * @param {Object} token - Токен VK
   * @param {number} ownerId - ID владельца стены
   * @param {Object} uploadResult - Результат загрузки
   * @returns {Promise<Object|null>} Сохранённое фото или null
   */
  async saveWallPhoto(token, ownerId, uploadResult) {
    try {
      const params = new URLSearchParams({
        access_token: token.accessToken,
        v: VK_CONFIG.apiVersion,
        user_id: ownerId > 0 ? ownerId.toString() : ''
      });

      // Добавляем параметры из uploadResult
      if (uploadResult.photo) {
        params.append('photo', uploadResult.photo);
      }
      if (uploadResult.server) {
        params.append('server', uploadResult.server.toString());
      }
      if (uploadResult.hash) {
        params.append('hash', uploadResult.hash);
      }

      const url = `https://api.vk.com/method/photos.saveWallPhoto?${params.toString()}`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        log.error('Error saving wall photo', { error: data.error });
        return null;
      }

      if (data.response && data.response.length > 0) {
        return data.response[0];
      }

      return null;
    } catch (error) {
      log.error('Error in saveWallPhoto', { error: error.message });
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
module.exports = new VKPublishService();
