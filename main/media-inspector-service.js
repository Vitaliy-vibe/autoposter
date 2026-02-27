/**
 * Media Inspector Service
 * 
 * Безопасный сервис для получения метаданных медиафайлов (изображения/видео)
 * без использования native-библиотек и без модификации файлов.
 * 
 * Разрешено:
 * - чтение файла
 * - MIME type
 * - размер файла
 * - базовые заголовки
 * 
 * Запрещено:
 * - декодирование
 * - обработка пикселей
 * - ресайз
 * - конвертация
 * - компрессия
 */

const fs = require('fs');
const path = require('path');

/**
 * Логгер для media inspector
 */
const log = {
  info: (message, data = {}) => {
    console.log(`[MEDIA] ${new Date().toISOString()} - ${message}`, data);
  },
  warn: (message, data = {}) => {
    console.warn(`[MEDIA] ${new Date().toISOString()} - ${message}`, data);
  },
  error: (message, data = {}) => {
    console.error(`[MEDIA] ${new Date().toISOString()} - ${message}`, data);
  }
};

/**
 * Поддерживаемые форматы изображений
 */
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'tiff', 'ico'];

/**
 * Поддерживаемые форматы видео
 */
const VIDEO_EXTENSIONS = ['mp4', 'mov', 'avi', 'mkv', 'webm', 'flv', 'wmv', 'm4v'];

/**
 * MIME типы для изображений
 */
const IMAGE_MIME_TYPES = {
  'jpg': 'image/jpeg',
  'jpeg': 'image/jpeg',
  'png': 'image/png',
  'gif': 'image/gif',
  'bmp': 'image/bmp',
  'webp': 'image/webp',
  'tiff': 'image/tiff',
  'ico': 'image/x-icon'
};

/**
 * MIME типы для видео
 */
const VIDEO_MIME_TYPES = {
  'mp4': 'video/mp4',
  'mov': 'video/quicktime',
  'avi': 'video/x-msvideo',
  'mkv': 'video/x-matroska',
  'webm': 'video/webm',
  'flv': 'video/x-flv',
  'wmv': 'video/x-ms-wmv',
  'm4v': 'video/mp4'
};

/**
 * Получить расширение файла
 * @param {string} filePath - Путь к файлу
 * @returns {string} - Расширение файла в нижнем регистре
 */
function getFileExtension(filePath) {
  const ext = path.extname(filePath).toLowerCase().replace('.', '');
  return ext;
}

/**
 * Получить MIME тип файла
 * @param {string} ext - Расширение файла
 * @param {string} type - Тип медиа ('image' | 'video')
 * @returns {string|null} - MIME тип или null
 */
function getMimeType(ext, type) {
  const mimeTypes = type === 'image' ? IMAGE_MIME_TYPES : VIDEO_MIME_TYPES;
  return mimeTypes[ext] || null;
}

/**
 * Определить тип медиа по расширению
 * @param {string} ext - Расширение файла
 * @returns {'image' | 'video' | null} - Тип медиа или null
 */
function getMediaType(ext) {
  if (IMAGE_EXTENSIONS.includes(ext)) {
    return 'image';
  }
  if (VIDEO_EXTENSIONS.includes(ext)) {
    return 'video';
  }
  return null;
}

/**
 * Безопасно прочитать размер файла
 * @param {string} filePath - Путь к файлу
 * @returns {Promise<number|null>} - Размер файла в байтах или null
 */
async function getFileSize(filePath) {
  try {
    const stats = await fs.promises.stat(filePath);
    return stats.size;
  } catch (error) {
    log.error(`Ошибка при получении размера файла: ${filePath}`, { error: error.message });
    return null;
  }
}

/**
 * Прочитать заголовок файла (первые N байт)
 * @param {string} filePath - Путь к файлу
 * @param {number} bytes - Количество байт для чтения
 * @returns {Promise<Buffer|null>} - Буфер с данными или null
 */
async function readFileHeader(filePath, bytes = 24) {
  try {
    const buffer = Buffer.alloc(bytes);
    const fd = await fs.promises.open(filePath, 'r');
    const { bytesRead } = await fd.read(buffer, 0, bytes, 0);
    await fd.close();
    return buffer.slice(0, bytesRead);
  } catch (error) {
    log.error(`Ошибка при чтении заголовка файла: ${filePath}`, { error: error.message });
    return null;
  }
}

/**
 * Определить размеры PNG изображения из заголовка
 * @param {Buffer} header - Заголовок файла
 * @returns {{width: number, height: number} | null} - Размеры или null
 */
function getPngDimensions(header) {
  try {
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    if (header.length < 24 || 
        header[0] !== 0x89 || header[1] !== 0x50 || header[2] !== 0x4E || header[3] !== 0x47) {
      return null;
    }
    // IHDR chunk starts at byte 8
    // Width is at bytes 16-19, height at 20-23 (big-endian)
    const width = header.readUInt32BE(16);
    const height = header.readUInt32BE(20);
    return { width, height };
  } catch (error) {
    return null;
  }
}

/**
 * Определить размеры JPEG изображения из заголовка
 * @param {Buffer} header - Заголовок файла
 * @returns {{width: number, height: number} | null} - Размеры или null
 */
function getJpegDimensions(header) {
  try {
    // JPEG signature: FF D8
    if (header.length < 4 || header[0] !== 0xFF || header[1] !== 0xD8) {
      return null;
    }
    // Need to scan for SOF0 marker (FF C0)
    // This is simplified - full implementation would need to read more data
    // For safety, we return null and don't try to parse
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * Определить размеры GIF изображения из заголовка
 * @param {Buffer} header - Заголовок файла
 * @returns {{width: number, height: number} | null} - Размеры или null
 */
function getGifDimensions(header) {
  try {
    // GIF signature: 47 49 46 38 (GIF8)
    if (header.length < 10 || 
        header[0] !== 0x47 || header[1] !== 0x49 || header[2] !== 0x46 || header[3] !== 0x38) {
      return null;
    }
    // Width is at bytes 6-7, height at 8-9 (little-endian)
    const width = header.readUInt16LE(6);
    const height = header.readUInt16LE(8);
    return { width, height };
  } catch (error) {
    return null;
  }
}

/**
 * Определить размеры BMP изображения из заголовка
 * @param {Buffer} header - Заголовок файла
 * @returns {{width: number, height: number} | null} - Размеры или null
 */
function getBmpDimensions(header) {
  try {
    // BMP signature: 42 4D (BM)
    if (header.length < 26 || header[0] !== 0x42 || header[1] !== 0x4D) {
      return null;
    }
    // Width is at bytes 18-21, height at 22-25 (little-endian)
    const width = header.readUInt32LE(18);
    const height = header.readUInt32LE(22);
    return { width, height };
  } catch (error) {
    return null;
  }
}

/**
 * Определить размеры WebP изображения из заголовка
 * @param {Buffer} header - Заголовок файла
 * @returns {{width: number, height: number} | null} - Размеры или null
 */
function getWebpDimensions(header) {
  try {
    // WebP signature: 52 49 46 46 ... 57 45 42 50 (RIFF...WEBP)
    if (header.length < 30 || 
        header[0] !== 0x52 || header[1] !== 0x49 || header[2] !== 0x46 || header[3] !== 0x46 ||
        header[8] !== 0x57 || header[9] !== 0x45 || header[10] !== 0x42 || header[11] !== 0x50) {
      return null;
    }
    // VP8/VP8L/VP8X chunk dimensions parsing is complex
    // For safety, we return null
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * Безопасно получить размеры изображения
 * @param {string} filePath - Путь к файлу
 * @param {string} ext - Расширение файла
 * @returns {Promise<{width: number, height: number} | null>} - Размеры или null
 */
async function getImageDimensions(filePath, ext) {
  try {
    const header = await readFileHeader(filePath, 30);
    if (!header) {
      return null;
    }

    switch (ext) {
      case 'png':
        return getPngDimensions(header);
      case 'jpg':
      case 'jpeg':
        return getJpegDimensions(header);
      case 'gif':
        return getGifDimensions(header);
      case 'bmp':
        return getBmpDimensions(header);
      case 'webp':
        return getWebpDimensions(header);
      default:
        return null;
    }
  } catch (error) {
    log.warn(`Не удалось получить размеры изображения: ${filePath}`, { error: error.message });
    return null;
  }
}

/**
 * Получить длительность видео из заголовка (ограниченная поддержка)
 * @param {string} filePath - Путь к файлу
 * @param {string} ext - Расширение файла
 * @returns {number | null} - Длительность в секундах или null
 */
function getVideoDuration(filePath, ext) {
  try {
    // Для безопасного получения длительности видео требуется декодирование
    // что запрещено по требованиям задачи
    // Возвращаем null - это допустимо
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * Проверить изображение на соответствие ограничениям
 * @param {number} size - Размер файла в байтах
 * @returns {Object} - Объект с предупреждениями
 */
function checkImageWarnings(size) {
  const warnings = [];
  const maxSize = 20 * 1024 * 1024; // 20 MB

  if (size > maxSize) {
    warnings.push({
      type: 'size',
      message: `Изображение превышает рекомендуемый размер (${formatSize(size)} > 20MB)`,
      severity: 'warning'
    });
  }

  return warnings;
}

/**
 * Проверить видео на соответствие ограничениям
 * @param {number} size - Размер файла в байтах
 * @returns {Object} - Объект с предупреждениями
 */
function checkVideoWarnings(size) {
  const warnings = [];
  const maxSize = 200 * 1024 * 1024; // 200 MB

  if (size > maxSize) {
    warnings.push({
      type: 'size',
      message: `Видео превышает рекомендуемый размер (${formatSize(size)} > 200MB)`,
      severity: 'warning'
    });
  }

  return warnings;
}

/**
 * Форматировать размер файла в человекочитаемый формат
 * @param {number} bytes - Размер в байтах
 * @returns {string} - Отформатированный размер
 */
function formatSize(bytes) {
  if (!bytes || bytes === 0) return '0 Б';
  const k = 1024;
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

/**
 * Инспектировать изображение
 * @param {string} filePath - Путь к файлу
 * @returns {Promise<Object|null>} - Объект MediaMeta или null
 */
async function inspectImage(filePath) {
  try {
    const ext = getFileExtension(filePath);
    const fileName = path.basename(filePath);
    const size = await getFileSize(filePath);

    if (size === null) {
      log.warn(`Не удалось получить размер изображения: ${filePath}`);
      return null;
    }

    const dimensions = await getImageDimensions(filePath, ext);
    const warnings = checkImageWarnings(size);

    const meta = {
      id: `media_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: fileName,
      path: filePath,
      type: 'image',
      size: size,
      width: dimensions?.width || undefined,
      height: dimensions?.height || undefined,
      duration: undefined,
      mimeType: getMimeType(ext, 'image'),
      warnings: warnings
    };

    if (dimensions) {
      log.info(`inspected image: ${dimensions.width}x${dimensions.height}, size=${formatSize(size)}`, { path: filePath });
    } else {
      log.info(`inspected image: size=${formatSize(size)}`, { path: filePath });
    }

    return meta;
  } catch (error) {
    log.error(`Ошибка при инспекции изображения: ${filePath}`, { error: error.message });
    return null;
  }
}

/**
 * Инспектировать видео
 * @param {string} filePath - Путь к файлу
 * @returns {Promise<Object|null>} - Объект MediaMeta или null
 */
async function inspectVideo(filePath) {
  try {
    const ext = getFileExtension(filePath);
    const fileName = path.basename(filePath);
    const size = await getFileSize(filePath);

    if (size === null) {
      log.warn(`Не удалось получить размер видео: ${filePath}`);
      return null;
    }

    const duration = getVideoDuration(filePath, ext);
    const warnings = checkVideoWarnings(size);

    const meta = {
      id: `media_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: fileName,
      path: filePath,
      type: 'video',
      size: size,
      width: undefined,
      height: undefined,
      duration: duration || undefined,
      mimeType: getMimeType(ext, 'video'),
      warnings: warnings
    };

    if (duration) {
      log.info(`inspected video: duration=${duration}s size=${formatSize(size)}`, { path: filePath });
    } else {
      log.info(`inspected video: size=${formatSize(size)}`, { path: filePath });
    }

    return meta;
  } catch (error) {
    log.error(`Ошибка при инспекции видео: ${filePath}`, { error: error.message });
    return null;
  }
}

/**
 * Инспектировать медиафайл (автоматическое определение типа)
 * @param {string} filePath - Путь к файлу
 * @returns {Promise<Object|null>} - Объект MediaMeta или null
 */
async function inspectMedia(filePath) {
  try {
    const ext = getFileExtension(filePath);
    const mediaType = getMediaType(ext);

    if (mediaType === 'image') {
      return await inspectImage(filePath);
    } else if (mediaType === 'video') {
      return await inspectVideo(filePath);
    } else {
      log.warn(`skipped meta (unsupported): ${filePath}`, { ext });
      return null;
    }
  } catch (error) {
    log.error(`Ошибка при инспекции медиафайла: ${filePath}`, { error: error.message });
    return null;
  }
}

/**
 * Инспектировать несколько файлов (параллельно)
 * @param {string[]} filePaths - Массив путей к файлам
 * @returns {Promise<Object[]>} - Массив объектов MediaMeta
 */
async function inspectMultiple(filePaths) {
  // Обрабатываем файлы параллельно с Promise.all для максимальной производительности
  const results = await Promise.all(
    filePaths.map(async (filePath) => {
      const meta = await inspectMedia(filePath);
      return meta;
    })
  );

  // Фильтруем null значения
  return results.filter(meta => meta !== null);
}

module.exports = {
  inspectImage,
  inspectVideo,
  inspectMedia,
  inspectMultiple,
  IMAGE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  formatSize
};
