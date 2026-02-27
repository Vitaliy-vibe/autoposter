/**
 * Media Store Service
 * 
 * Сервис для управления медиафайлами в SMM Phoenix.
 * 
 * Функциональность:
 * - Хранение метаданных медиафайлов в базе данных
 * - Копирование файлов в директорию userData/media/
 * - Управление жизненным циклом медиафайлов
 * - Предоставление API для работы с медиа
 * 
 * Требования:
 * - НЕ хранить файлы в памяти
 * - НЕ использовать File/Blob/base64 в renderer
 * - Хранить ТОЛЬКО метаданные в БД
 * - Передавать ТОЛЬКО сериализуемые данные через IPC
 */

const fs = require('fs');
const path = require('path');
const databaseService = require('./database-service');
const mediaInspectorService = require('./media-inspector-service');

/**
 * Логгер для media store
 */
const log = {
  info: (message, data = {}) => {
    console.log(`[MEDIA STORE] ${new Date().toISOString()} - ${message}`, data);
  },
  error: (message, data = {}) => {
    console.error(`[MEDIA STORE ERROR] ${new Date().toISOString()} - ${message}`, data);
  },
  warn: (message, data = {}) => {
    console.warn(`[MEDIA STORE WARN] ${new Date().toISOString()} - ${message}`, data);
  }
};

/**
 * Сервис управления медиафайлами
 */
class MediaStoreService {
  constructor() {
    this.mediaDir = null;
    this._ensureMediaDir();
  }

  /**
   * Создание директории для медиафайлов
   * @private
   */
  async _ensureMediaDir() {
    try {
      const { app } = require('electron');
      const userDataPath = app.getPath('userData');
      this.mediaDir = path.join(userDataPath, 'media');
      
      await fs.promises.mkdir(this.mediaDir, { recursive: true }).catch(() => {
        // Игнорируем ошибку если директория уже существует
      });
      log.info(`media directory ensured: ${this.mediaDir}`);
    } catch (error) {
      log.error('failed to create media directory', { error: error.message });
    }
  }

  /**
   * Добавить медиафайл в store
   * @param {string} sourcePath - Путь к исходному файлу
   * @returns {Promise<Object|null>} MediaItem или null
   */
  async addMedia(sourcePath) {
    try {
      // Проверяем существование исходного файла (async)
      try {
        await fs.promises.access(sourcePath, fs.constants.F_OK);
      } catch (error) {
        log.error('source file not found', { path: sourcePath });
        return null;
      }

      // Получаем метаданные файла (async)
      const meta = await mediaInspectorService.inspectMedia(sourcePath);
      if (!meta) {
        log.error('failed to inspect media', { path: sourcePath });
        return null;
      }

      // Генерируем уникальное имя файла
      const ext = path.extname(sourcePath);
      const uniqueName = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}${ext}`;
      const targetPath = path.join(this.mediaDir, uniqueName);

      // Копируем файл в директорию media (async)
      await fs.promises.copyFile(sourcePath, targetPath);
      log.info(`file copied to media store`, {
        from: sourcePath,
        to: targetPath
      });

      // Создаем MediaItem
      const mediaItem = {
        id: meta.id,
        type: meta.type,
        path: targetPath,
        mime: meta.mimeType,
        size: meta.size,
        createdAt: Date.now(),
        name: meta.name,
        width: meta.width,
        height: meta.height,
        duration: meta.duration,
        warnings: meta.warnings || []
      };

      // Сохраняем в базу данных
      await this._saveMediaItem(mediaItem);
      
      log.info(`media item added`, { id: mediaItem.id, type: mediaItem.type });
      
      return mediaItem;
    } catch (error) {
      log.error('error adding media', { error: error.message, path: sourcePath });
      return null;
    }
  }

  /**
   * Добавить несколько медиафайлов в store (параллельно)
   * @param {string[]} sourcePaths - Массив путей к исходным файлам
   * @returns {Promise<Object[]>} Массив MediaItem
   */
  async addMultipleMedia(sourcePaths) {
    // Обрабатываем файлы параллельно с Promise.all
    const results = await Promise.all(
      sourcePaths.map(async (sourcePath) => {
        return await this.addMedia(sourcePath);
      })
    );

    // Фильтруем null значения
    const mediaItems = results.filter(item => item !== null);

    log.info(`added ${mediaItems.length}/${sourcePaths.length} media items`);
    return mediaItems;
  }

  /**
   * Получить медиафайл по ID
   * @param {string} id - ID медиафайла
   * @returns {Promise<Object|null>} MediaItem или null
   */
  async getMedia(id) {
    try {
      const result = await databaseService.getMedia(id);
      if (result && result.success) {
        return result.media;
      }
      return null;
    } catch (error) {
      log.error('error getting media', { error: error.message, id });
      return null;
    }
  }

  /**
   * Получить несколько медиафайлов по ID
   * @param {string[]} ids - Массив ID медиафайлов
   * @returns {Promise<Object[]>} Массив MediaItem
   */
  async getMultipleMedia(ids) {
    const mediaItems = [];

    for (const id of ids) {
      const mediaItem = await this.getMedia(id);
      if (mediaItem) {
        mediaItems.push(mediaItem);
      }
    }

    return mediaItems;
  }

  /**
   * Получить все медиафайлы
   * @returns {Promise<Object[]>} Массив всех MediaItem
   */
  async getAllMedia() {
    try {
      const result = await databaseService.getAllMedia();
      if (result && result.success) {
        return result.media;
      }
      return [];
    } catch (error) {
      log.error('error getting all media', { error: error.message });
      return [];
    }
  }

  /**
   * Удалить медиафайл из store
   * @param {string} id - ID медиафайла
   * @returns {Promise<boolean>} true если удалено успешно
   */
  async deleteMedia(id) {
    try {
      // Получаем медиафайл
      const mediaItem = await this.getMedia(id);
      if (!mediaItem) {
        log.warn('media not found', { id });
        return false;
      }

      // Удаляем файл (async)
      try {
        await fs.promises.unlink(mediaItem.path);
        log.info(`file deleted`, { path: mediaItem.path });
      } catch (error) {
        // Игнорируем ошибку если файл уже удален
        if (error.code !== 'ENOENT') {
          log.error('error deleting file', { error: error.message, path: mediaItem.path });
        }
      }

      // Удаляем из базы данных
      await databaseService.deleteMedia(id);
      
      log.info(`media item deleted`, { id });
      return true;
    } catch (error) {
      log.error('error deleting media', { error: error.message, id });
      return false;
    }
  }

  /**
   * Удалить несколько медиафайлов из store
   * @param {string[]} ids - Массив ID медиафайлов
   * @returns {Promise<number>} Количество удаленных файлов
   */
  async deleteMultipleMedia(ids) {
    let deletedCount = 0;

    for (const id of ids) {
      const deleted = await this.deleteMedia(id);
      if (deleted) {
        deletedCount++;
      }
    }

    log.info(`deleted ${deletedCount}/${ids.length} media items`);
    return deletedCount;
  }

  /**
   * Очистить неиспользуемые медиафайлы
   * @param {string[]} usedIds - Массив ID используемых медиафайлов
   * @returns {Promise<number>} Количество удаленных файлов
   */
  async cleanupUnusedMedia(usedIds) {
    try {
      const allMedia = await this.getAllMedia();
      const unusedMedia = allMedia.filter(m => !usedIds.includes(m.id));
      
      const deletedCount = await this.deleteMultipleMedia(
        unusedMedia.map(m => m.id)
      );
      
      log.info(`cleaned up ${deletedCount} unused media items`);
      return deletedCount;
    } catch (error) {
      log.error('error cleaning up unused media', { error: error.message });
      return 0;
    }
  }

  /**
   * Сохранить MediaItem в базу данных
   * @param {Object} mediaItem - MediaItem для сохранения
   * @private
   */
  async _saveMediaItem(mediaItem) {
    try {
      await databaseService.saveMedia(mediaItem);
    } catch (error) {
      log.error('error saving media item', { error: error.message, id: mediaItem.id });
      throw error;
    }
  }

  /**
   * Получить статистику media store
   * @returns {Promise<Object>} Статистика
   */
  async getStats() {
    try {
      const allMedia = await this.getAllMedia();
      const totalSize = allMedia.reduce((sum, m) => sum + (m.size || 0), 0);
      const imageCount = allMedia.filter(m => m.type === 'image').length;
      const videoCount = allMedia.filter(m => m.type === 'video').length;

      return {
        totalItems: allMedia.length,
        imageCount,
        videoCount,
        totalSize,
        mediaDir: this.mediaDir
      };
    } catch (error) {
      log.error('error getting stats', { error: error.message });
      return {
        totalItems: 0,
        imageCount: 0,
        videoCount: 0,
        totalSize: 0,
        mediaDir: this.mediaDir
      };
    }
  }
}

// Экспортируем экземпляр сервиса
module.exports = new MediaStoreService();
