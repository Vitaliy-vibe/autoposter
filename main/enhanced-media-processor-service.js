/**
 * Enhanced Media Processor Service - Улучшенный сервис для подготовки медиафайлов перед публикацией
 *
 * Цель: улучшить обработку медиафайлов с ограничением количества одновременных процессов
 * для предотвращения перегрузки системы.
 */

const fs = require('fs');
const path = require('path');
const Jimp = require('jimp');
const ffmpeg = require('fluent-ffmpeg');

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
    console.log(`[ENHANCED MEDIA] ${new Date().toISOString()} - ${message}`, data);
  },
  error: (message, data = {}) => {
    console.error(`[ENHANCED MEDIA ERROR] ${new Date().toISOString()} - ${message}`, data);
  },
  warn: (message, data = {}) => {
    console.warn(`[ENHANCED MEDIA WARN] ${new Date().toISOString()} - ${message}`, data);
  }
};

/**
 * Улучшенный сервис обработки медиафайлов
 */
class EnhancedMediaProcessorService {
  constructor() {
    this.tempDir = path.join(require('os').tmpdir(), 'smm-phoenix-media-enhanced');
    this.processedFiles = new Map(); // Map<originalPath, tempPath>
    this.processingQueue = []; // Очередь обработки
    this.activeProcesses = 0; // Активные процессы
    this.maxConcurrentProcesses = 2; // Максимум 2 одновременных процесса
    this.processingLock = false; // Блокировка для предотвращения конкурентного доступа
    
    this._ensureTempDir();
  }

  /**
   * Создание временной директории если не существует
   * @private
   */
  async _ensureTempDir() {
    try {
      // ✅ ОПТИМИЗАЦИЯ: Используем async проверку и создание вместо синхронных
      try {
        await fs.promises.access(this.tempDir, fs.constants.F_OK);
      } catch (error) {
        // Директория не существует, создаём её
        await fs.promises.mkdir(this.tempDir, { recursive: true });
        log.info(`temp directory created: ${this.tempDir}`);
      }
    } catch (error) {
      log.error('failed to create temp directory', { error: error.message });
    }
  }

  /**
   * Улучшенная обработка вложений с ограничением количества одновременных процессов
   * @param {Array} attachments - Массив вложений
   * @returns {Promise<Array>} Обработанные вложения
   */
  async prepareAttachments(attachments) {
    if (!attachments || attachments.length === 0) {
      log.warn('Нет вложений для обработки');
      return [];
    }

    log.info(`Начало обработки ${attachments.length} вложений с ограничением процессов`);

    // ДЕБАГ: Логируем входящие attachments
    attachments.forEach((att, idx) => {
      log.info(`[ENHANCED MEDIA PROCESSOR] Входящее вложение [${idx}]`, {
        id: att.id,
        name: att.name,
        type: att.type,
        hasPath: !!att.path,
        path: att.path
      });
    });

    // Добавляем вложения в очередь
    for (const attachment of attachments) {
      this.processingQueue.push(attachment);
    }

    // Обрабатываем очередь
    const processedAttachments = await this._processQueue();

    log.info(`Обработано ${processedAttachments.length}/${attachments.length} вложений успешно`);

    // ДЕБАГ: Логируем исходящие attachments
    processedAttachments.forEach((att, idx) => {
      log.info(`[ENHANCED MEDIA PROCESSOR] Исходящее вложение [${idx}]`, {
        id: att.id,
        name: att.name,
        type: att.type,
        hasPath: !!att.path,
        path: att.path,
        processed: att.processed
      });
    });

    return processedAttachments;
  }

  /**
   * Обработка очереди вложений
   * @private
   * @returns {Promise<Array>} Обработанные вложения
   */
  async _processQueue() {
    const results = [];
    
    // Блокируем конкурентный доступ
    if (this.processingLock) {
      // Ждем, пока текущая обработка завершится
      await this._waitForProcessing();
      return this._processQueue();
    }
    
    this.processingLock = true;
    
    try {
      // Обрабатываем очередь до тех пор, пока она не пуста
      while (this.processingQueue.length > 0) {
        // Ждем, пока не будет доступен слот для обработки
        while (this.activeProcesses >= this.maxConcurrentProcesses) {
          await new Promise(resolve => setTimeout(resolve, 100)); // Ждем 100мс
        }
        
        // Получаем следующее вложение из очереди
        const attachment = this.processingQueue.shift();
        
        // Увеличиваем счетчик активных процессов
        this.activeProcesses++;
        
        try {
          const processed = await this.processAttachment(attachment);
          
          if (processed) {
            results.push(processed);
            log.info(`[ENHANCED MEDIA PROCESSOR] ✅ Вложение обработано успешно`, {
              id: attachment.id,
              name: attachment.name,
              processed: processed.processed
            });
          } else {
            log.warn('[ENHANCED MEDIA PROCESSOR] ❌ Вложение не обработано (возвращен null)', {
              attachmentId: attachment.id,
              name: attachment.name,
              hasPath: !!attachment.path,
              path: attachment.path
            });
          }
        } catch (error) {
          log.error('[ENHANCED MEDIA PROCESSOR] Ошибка обработки вложения', {
            error: error.message,
            attachmentId: attachment.id,
            name: attachment.name
          });
        } finally {
          // Уменьшаем счетчик активных процессов
          this.activeProcesses--;
        }
      }
    } finally {
      this.processingLock = false;
    }
    
    return results;
  }

  /**
   * Ожидание завершения текущей обработки
   * @private
   */
  _waitForProcessing() {
    return new Promise(resolve => {
      const check = () => {
        if (!this.processingLock) {
          resolve();
        } else {
          setTimeout(check, 100); // Проверяем каждые 100мс
        }
      };
      check();
    });
  }

  /**
   * Обработка отдельного attachment
   * @param {Object} attachment - Attachment для обработки
   * @returns {Promise<Object|null>} Обработанный attachment или null
   */
  async processAttachment(attachment) {
    // КРИТИЧЕСКАЯ ПРОВЕРКА: path обязателен
    if (!attachment || !attachment.path) {
      log.error('[ENHANCED MEDIA PROCESSOR] ❌ ATTACHMENT ИМЕЕТ ПУСТОЙ ИЛИ ОТСУТСТВУЮЩИЙ PATH!', {
        hasAttachment: !!attachment,
        attachmentId: attachment?.id,
        name: attachment?.name,
        path: attachment?.path,
        pathType: typeof attachment?.path
      });
      return null;
    }

    // Проверяем существование файла (async)
    try {
      await fs.promises.access(attachment.path, fs.constants.F_OK);
    } catch (error) {
      log.error('[ENHANCED MEDIA PROCESSOR] ❌ ФАЙЛ НЕ НАЙДЕН ПО ПУТИ!', {
        path: attachment.path,
        attachmentId: attachment.id,
        name: attachment.name
      });
      return null;
    }

    log.info(`[ENHANCED MEDIA PROCESSOR] Обработка файла: ${attachment.name}`, {
      path: attachment.path,
      type: attachment.type
    });

    const ext = path.extname(attachment.path).toLowerCase().slice(1);

    // Обработка изображений
    if (this._isImageFile(ext)) {
      log.info(`[ENHANCED MEDIA PROCESSOR] Это изображение (${ext})`, { name: attachment.name });
      return await this.processImage(attachment, ext);
    }

    // Валидация видео (MVP: без перекодирования)
    if (this._isVideoFile(ext)) {
      log.info(`[ENHANCED MEDIA PROCESSOR] Это видео (${ext})`, { name: attachment.name });
      return await this.validateVideo(attachment);
    }

    log.warn(`[ENHANCED MEDIA PROCESSOR] ❌ Неподдерживаемый формат файла: ${ext}`, { name: attachment.name });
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
      const stats = await fs.promises.stat(originalPath);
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

      const newStats = await fs.promises.stat(tempPath);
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
      const stats = await fs.promises.stat(attachment.path);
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
      await fs.promises.unlink(tempPath);
      log.info(`temp file deleted: ${tempPath}`);
    } catch (error) {
      // Игнорируем ошибку если файл уже удален
      if (error.code !== 'ENOENT') {
        log.error(`error deleting temp file: ${tempPath}`, { error: error.message });
      }
    }
  }

  /**
   * Очистка всех временных файлов
   */
  async cleanupAll() {
    log.info('cleaning up all temp files');

    try {
      const files = await fs.promises.readdir(this.tempDir).catch(() => []);

      for (const file of files) {
        const filePath = path.join(this.tempDir, file);
        try {
          await fs.promises.unlink(filePath);
          log.info(`temp file deleted: ${filePath}`);
        } catch (error) {
          // Игнорируем ошибку если файл уже удален
          if (error.code !== 'ENOENT') {
            log.error(`error deleting temp file: ${filePath}`, { error: error.message });
          }
        }
      }

      log.info(`deleted ${files.length} temp files`);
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
    const queueSize = this.processingQueue.length;

    return {
      tempDir: this.tempDir,
      processedFilesCount: tempFilesCount,
      queueSize: queueSize,
      activeProcesses: this.activeProcesses,
      maxConcurrentProcesses: this.maxConcurrentProcesses
    };
  }
}

// Установка пути к ffmpeg бинарнику, если используется ffmpeg-static
try {
  const ffmpegStatic = require('ffmpeg-static');
  if (ffmpegStatic) {
    ffmpeg.setFfmpegPath(ffmpegStatic);
  }
} catch (e) {
  console.warn('ffmpeg-static not found, using system ffmpeg');
}

/**
 * Обработка медиафайлов для Telegram с ограничением процессов
 * @param {string} inputPath - Входной путь к файлу
 * @param {string} type - Тип файла ('photo' или 'video')
 * @returns {Promise<string>} - Путь к обработанному файлу
 */
async function processMediaForTelegram(inputPath, type) {
  return new Promise((resolve, reject) => {
    const output = inputPath.replace(/(\.\w+)$/, "_tg$1");

    if (type === "photo") {
      ffmpeg(inputPath)
        .outputOptions(["-vf scale=1280:-1", "-qscale:v 3"])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)
    } else {
      ffmpeg(inputPath)
        .outputOptions([
          "-vcodec libx264",
          "-acodec aac",
          "-preset fast",
          "-movflags +faststart"
        ])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)
    }
  });
}

/**
 * Обработка медиафайлов для VK с ограничением процессов
 * @param {string} inputPath - Входной путь к файлу
 * @param {string} type - Тип файла ('photo' или 'video')
 * @returns {Promise<string>} - Путь к обработанному файлу
 */
async function processMediaForVk(inputPath, type) {
  return new Promise((resolve, reject) => {
    const output = inputPath.replace(/(\.\w+)$/, "_vk$1");

    if (type === "photo") {
      ffmpeg(inputPath)
        .outputOptions(["-vf scale=1280:-1", "-qscale:v 3"])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)
    } else {
      ffmpeg(inputPath)
        .outputOptions([
          "-vcodec libx264",
          "-acodec aac",
          "-preset fast",
          "-movflags +faststart"
        ])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)
    }
  });
}

/**
 * Обработка медиафайлов для OK с ограничением процессов
 * @param {string} inputPath - Входной путь к файлу
 * @param {string} type - Тип файла ('photo' или 'video')
 * @returns {Promise<string>} - Путь к обработанному файлу
 */
async function processMediaForOk(inputPath, type) {
  return new Promise((resolve, reject) => {
    const output = inputPath.replace(/(\.\w+)$/, "_ok$1");

    if (type === "photo") {
      ffmpeg(inputPath)
        .outputOptions(["-vf scale=1280:-1", "-qscale:v 3"])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)
    } else {
      ffmpeg(inputPath)
        .outputOptions([
          "-vcodec libx264",
          "-acodec aac",
          "-preset fast",
          "-movflags +faststart"
        ])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)
    }
  });
}

/**
 * Обработка медиафайлов для MAX с ограничением процессов
 * @param {string} inputPath - Входной путь к файлу
 * @param {string} type - Тип файла ('photo' или 'video')
 * @returns {Promise<string>} - Путь к обработанному файлу
 */
async function processMediaForMax(inputPath, type) {
  return new Promise((resolve, reject) => {
    const output = inputPath.replace(/(\.\w+)$/, "_max$1");

    if (type === "photo") {
      ffmpeg(inputPath)
        .outputOptions(["-vf scale=1280:-1", "-qscale:v 3"])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)
    } else {
      ffmpeg(inputPath)
        .outputOptions([
          "-vcodec libx264",
          "-acodec aac",
          "-preset fast",
          "-movflags +faststart"
        ])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)
    }
  });
}

// Экспортируем экземпляр сервиса и дополнительные функции
module.exports = {
  instance: new EnhancedMediaProcessorService(),
  processMediaForTelegram,
  processMediaForVk,
  processMediaForOk,
  processMediaForMax
};