/**
 * Media Processor Service - Сервис для подготовки медиафайлов перед публикацией в VK
 * 
 * Функциональность:
 * - Проверка форматов файлов
 * - Конвертация изображений в JPG с заданными размерами
 * - Оптимизация качества изображений
 * - Валидация видео файлов (MVP: без перекодирования)
 * - Удаление метаданных (EXIF) из изображений
 * - Управление временными файлами
 * 
 * Требования VK:
 * - Изображения: максимальная сторона 4096px, формат JPG/PNG
 * - Видео: mp4, mov, максимальный размер 200MB (примерно)
 */

const fs = require('fs');
const path = require('path');
const Jimp = require('jimp');

/**
 * Константы для обработки изображений
 */
const IMAGE_CONFIG = {
  MAX_SIZE: 4096, // Максимальная сторона в пикселях
  DEFAULT_QUALITY: 85, // Качество JPG (80-85%)
  OUTPUT_FORMAT: 'jpeg' // Формат на выходе
};

/**
 * Константы для валидации видео
 */
const VIDEO_CONFIG = {
  ALLOWED_FORMATS: ['mp4', 'mov'],
  MAX_SIZE_BYTES: 200 * 1024 * 1024, // 200MB
  MAX_SIZE_MB: 200
};

/**
 * Логгер для сервиса
 */
const log = {
  info: (message, data = {}) => {
    console.log(`[MEDIA] ${new Date().toISOString()} - ${message}`, data);
  },
  error: (message, data = {}) => {
    console.error(`[MEDIA ERROR] ${new Date().toISOString()} - ${message}`, data);
  },
  warn: (message, data = {}) => {
    console.warn(`[MEDIA WARN] ${new Date().toISOString()} - ${message}`, data);
  }
};

/**
 * Сервис обработки медиафайлов
 */
class MediaProcessorService {
  constructor() {
    this.tempDir = path.join(require('os').tmpdir(), 'smm-phoenix-media');
    this.processedFiles = new Map(); // Map<originalPath, tempPath>
    this._ensureTempDir();
  }

  /**
   * Создание временной директории если не существует
   * @private
   */
  _ensureTempDir() {
    try {
      if (!fs.existsSync(this.tempDir)) {
        fs.mkdirSync(this.tempDir, { recursive: true });
        log.info(`temp directory created: ${this.tempDir}`);
      }
    } catch (error) {
      log.error('failed to create temp directory', { error: error.message });
    }
  }

  /**
   * Улучшенная обработка вложений для MAX
   * @param {Array} attachments - Массив вложений
   * @returns {Promise<Array>} Обработанные вложения
   */
  async prepareAttachments(attachments) {
    if (!attachments || attachments.length === 0) {
      log.warn('Нет вложений для обработки');
      return [];
    }

    log.info(`Начало обработки ${attachments.length} вложений`);

    const processedAttachments = [];

    for (const attachment of attachments) {
      try {
        const processed = await this.processAttachment(attachment);
        if (processed) {
          processedAttachments.push(processed);
        } else {
          log.warn('Вложение не обработано', { attachmentId: attachment.id });
        }
      } catch (error) {
        log.error('Ошибка обработки вложения', { error: error.message, attachmentId: attachment.id });
      }
    }

    log.info(`Обработано ${processedAttachments.length}/${attachments.length} вложений успешно`);
    return processedAttachments;
  }

  /**
   * Обработка отдельного attachment
   * @param {Object} attachment - Attachment для обработки
   * @returns {Promise<Object|null>} Обработанный attachment или null
   */
  async processAttachment(attachment) {
    if (!attachment || !attachment.path) {
      log.warn('attachment has no path', { attachmentId: attachment?.id });
      return null;
    }

    // Проверяем существование файла
    if (!fs.existsSync(attachment.path)) {
      log.warn('file not found', { path: attachment.path });
      return null;
    }

    log.info(`processing attachment: ${attachment.name}`);

    const ext = path.extname(attachment.path).toLowerCase().slice(1);

    // Обработка изображений
    if (this._isImageFile(ext)) {
      return await this.processImage(attachment, ext);
    }

    // Валидация видео (MVP: без перекодирования)
    if (this._isVideoFile(ext)) {
      return await this.validateVideo(attachment);
    }

    log.warn(`unsupported file type: ${ext}`, { name: attachment.name });
    return null;
  }

  /**
   * Проверка, является ли файл изображением
   * @param {string} ext - Расширение файла
   * @returns {boolean}
   * @private
   */
  _isImageFile(ext) {
    return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tiff'].includes(ext);
  }

  /**
   * Проверка, является ли файл видео
   * @param {string} ext - Расширение файла
   * @returns {boolean}
   * @private
   */
  _isVideoFile(ext) {
    return VIDEO_CONFIG.ALLOWED_FORMATS.includes(ext);
  }

  /**
   * Обработка изображения
   * @param {Object} attachment - Attachment с изображением
   * @param {string} ext - Расширение файла
   * @returns {Promise<Object|null>} Обработанный attachment
   */
  async processImage(attachment, ext) {
    try {
      const originalPath = attachment.path;
      const stats = fs.statSync(originalPath);
      const originalSize = stats.size;

      log.info(`image processing started: ${attachment.name}`, { 
        size: `${(originalSize / 1024).toFixed(2)} KB`,
        format: ext
      });

      // Загружаем изображение с помощью Jimp
      const image = await Jimp.read(originalPath);
      const { width, height } = image.bitmap;

      log.info(`image dimensions: ${width}x${height}`);

      // Проверяем, нужно ли изменять размер
      const maxDimension = Math.max(width, height);
      let needsResize = maxDimension > IMAGE_CONFIG.MAX_SIZE;
      let needsConvert = ext !== 'jpg' && ext !== 'jpeg';

      // Если файл уже соответствует требованиям, возвращаем как есть
      if (!needsResize && !needsConvert) {
        log.info(`image already meets requirements: ${attachment.name}`);
        return attachment;
      }

      // Генерируем имя временного файла
      const tempFileName = `${path.basename(originalPath, path.extname(originalPath))}_${Date.now()}.jpg`;
      const tempPath = path.join(this.tempDir, tempFileName);

      // Обрабатываем изображение
      let processedImage = image;

      // Изменяем размер если нужно
      if (needsResize) {
        const newWidth = width > height ? IMAGE_CONFIG.MAX_SIZE : Jimp.AUTO;
        const newHeight = height > width ? IMAGE_CONFIG.MAX_SIZE : Jimp.AUTO;
        
        processedImage = processedImage.resize(newWidth, newHeight);

        log.info(`image resized: ${width}x${height} → ${newWidth === Jimp.AUTO ? 'auto' : newWidth}x${newHeight === Jimp.AUTO ? 'auto' : newHeight}`);
      }

      // Удаляем метаданные (EXIF) - Jimp автоматически удаляет EXIF при загрузке
      // Конвертируем в JPG с заданным качеством
      processedImage.quality(IMAGE_CONFIG.DEFAULT_QUALITY);

      // Сохраняем во временный файл
      await processedImage.writeAsync(tempPath);

      const newStats = fs.statSync(tempPath);
      const newSize = newStats.size;

      log.info(`image converted to jpg`, { 
        oldSize: `${(originalSize / 1024).toFixed(2)} KB`,
        newSize: `${(newSize / 1024).toFixed(2)} KB`,
        quality: `${IMAGE_CONFIG.DEFAULT_QUALITY}%`
      });

      log.info(`temp file created: ${tempPath}`);

      // Сохраняем связь оригинального и временного файла
      this.processedFiles.set(originalPath, tempPath);

      // Возвращаем новый attachment с путем к обработанному файлу
      return {
        ...attachment,
        path: tempPath,
        originalPath: originalPath, // Сохраняем оригинальный путь
        processed: true,
        size: newSize
      };

    } catch (error) {
      log.error(`error processing image: ${attachment.name}`, { error: error.message });
      return null;
    }
  }

  /**
   * Валидация видео файла (MVP: без перекодирования)
   * @param {Object} attachment - Attachment с видео
   * @returns {Promise<Object|null>} Валидированный attachment или null
   */
  async validateVideo(attachment) {
    try {
      const stats = fs.statSync(attachment.path);
      const sizeBytes = stats.size;
      const sizeMB = sizeBytes / (1024 * 1024);

      log.info(`video validation: ${attachment.name}`, { 
        size: `${sizeMB.toFixed(2)} MB`
      });

      // Проверяем размер файла
      if (sizeBytes > VIDEO_CONFIG.MAX_SIZE_BYTES) {
        log.warn(`video skipped (too large): ${attachment.name}`, {
          size: `${sizeMB.toFixed(2)} MB`,
          maxSize: `${VIDEO_CONFIG.MAX_SIZE_MB} MB`
        });
        return null;
      }

      log.info(`video validated: ${attachment.name}`);
      
      // Возвращаем attachment как есть (без изменений)
      return attachment;

    } catch (error) {
      log.error(`error validating video: ${attachment.name}`, { error: error.message });
      return null;
    }
  }

  /**
   * Очистка временных файлов после публикации
   * @param {Array} attachments - Массив обработанных attachments
   */
  async cleanup(attachments) {
    if (!attachments || attachments.length === 0) {
      return;
    }

    log.info(`cleaning up ${attachments.length} attachments`);

    for (const attachment of attachments) {
      try {
        if (attachment.processed && attachment.path) {
          await this.deleteTempFile(attachment.path);
        }
      } catch (error) {
        log.error(`error cleaning up attachment: ${attachment.name}`, { error: error.message });
      }
    }

    log.info('cleanup completed');
  }

  /**
   * Удаление временного файла
   * @param {string} tempPath - Путь к временному файлу
   */
  async deleteTempFile(tempPath) {
    try {
      if (fs.existsSync(tempPath)) {
        fs.unlinkSync(tempPath);
        log.info(`temp file deleted: ${tempPath}`);
      }
    } catch (error) {
      log.error(`error deleting temp file: ${tempPath}`, { error: error.message });
    }
  }

  /**
   * Очистка всех временных файлов
   */
  async cleanupAll() {
    log.info('cleaning up all temp files');

    try {
      if (fs.existsSync(this.tempDir)) {
        const files = fs.readdirSync(this.tempDir);
        
        for (const file of files) {
          const filePath = path.join(this.tempDir, file);
          try {
            fs.unlinkSync(filePath);
            log.info(`temp file deleted: ${filePath}`);
          } catch (error) {
            log.error(`error deleting temp file: ${filePath}`, { error: error.message });
          }
        }

        log.info(`deleted ${files.length} temp files`);
      }
    } catch (error) {
      log.error('error cleaning up all temp files', { error: error.message });
    }

    this.processedFiles.clear();
  }

  /**
   * Получение статистики временных файлов
   * @returns {Object} Статистика
   */
  getStats() {
    const tempFilesCount = this.processedFiles.size;
    
    return {
      tempDir: this.tempDir,
      processedFilesCount: tempFilesCount
    };
  }
}

// Экспортируем экземпляр сервиса
module.exports = new MediaProcessorService();
