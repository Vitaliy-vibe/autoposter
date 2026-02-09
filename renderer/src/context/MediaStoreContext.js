/**
 * Media Store Context
 * 
 * Контекст для управления медиафайлами в SMM Phoenix.
 * 
 * Требования:
 * - Хранить ТОЛЬКО метаданные медиафайлов
 * - НЕ хранить файлы в памяти
 * - НЕ использовать File/Blob/base64
 * - Передавать ТОЛЬКО сериализуемые данные через IPC
 * 
 * Схема MediaItem:
 * {
 *   id: string
 *   type: 'image' | 'video'
 *   path: string        // абсолютный путь к файлу
 *   mime: string        // video/mp4, image/jpeg
 *   size: number        // bytes
 *   createdAt: number
 *   name: string
 *   width?: number
 *   height?: number
 *   duration?: number
 *   warnings: MediaWarning[]
 * }
 */

import React, { createContext, useContext, useState, useEffect } from 'react';

// Создаем контекст MediaStore
const MediaStoreContext = createContext(null);

// Хук для использования контекста MediaStore
export const useMediaStore = () => {
  const context = useContext(MediaStoreContext);
  if (!context) {
    throw new Error('useMediaStore должен использоваться внутри MediaStoreProvider');
  }
  return context;
};

/**
 * Провайдер контекста MediaStore
 */
export const MediaStoreProvider = ({ children }) => {
  const [mediaItems, setMediaItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  /**
   * Загрузка всех медиафайлов из store
   */
  const loadAllMedia = async () => {
    if (!window.electronAPI?.mediaStore) {
      console.error('[MediaStore] MediaStore API недоступен');
      return;
    }

    try {
      setLoading(true);
      const result = await window.electronAPI.mediaStore.getAll();
      
      if (result.success && result.media) {
        setMediaItems(result.media);
        console.log(`[MediaStore] Загружено ${result.media.length} медиафайлов`);
      }
    } catch (err) {
      console.error('[MediaStore] Ошибка при загрузке медиафайлов:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Добавить медиафайл в store
   * @param {string} sourcePath - Путь к исходному файлу
   * @returns {Promise<Object|null>} MediaItem или null
   */
  const addMedia = async (sourcePath) => {
    if (!window.electronAPI?.mediaStore) {
      console.error('[MediaStore] MediaStore API недоступен');
      return null;
    }

    try {
      setLoading(true);
      const result = await window.electronAPI.mediaStore.add(sourcePath);
      
      if (result.success && result.media) {
        setMediaItems(prev => [...prev, result.media]);
        console.log(`[MediaStore] Медиафайл добавлен: ${result.media.id}`);
        return result.media;
      }
      
      return null;
    } catch (err) {
      console.error('[MediaStore] Ошибка при добавлении медиафайла:', err);
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Добавить несколько медиафайлов в store
   * @param {string[]} sourcePaths - Массив путей к исходным файлам
   * @returns {Promise<Object[]>} Массив MediaItem
   */
  const addMultipleMedia = async (sourcePaths) => {
    if (!window.electronAPI?.mediaStore) {
      console.error('[MediaStore] MediaStore API недоступен');
      return [];
    }

    try {
      setLoading(true);
      const result = await window.electronAPI.mediaStore.addMultiple(sourcePaths);
      
      if (result.success && result.media) {
        setMediaItems(prev => [...prev, ...result.media]);
        console.log(`[MediaStore] Добавлено ${result.media.length} медиафайлов`);
        return result.media;
      }
      
      return [];
    } catch (err) {
      console.error('[MediaStore] Ошибка при добавлении медиафайлов:', err);
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  };

  /**
   * Получить медиафайл по ID
   * @param {string} id - ID медиафайла
   * @returns {Object|null} MediaItem или null
   */
  const getMedia = (id) => {
    return mediaItems.find(m => m.id === id) || null;
  };

  /**
   * Получить несколько медиафайлов по ID
   * @param {string[]} ids - Массив ID медиафайлов
   * @returns {Object[]} Массив MediaItem
   */
  const getMultipleMedia = (ids) => {
    return mediaItems.filter(m => ids.includes(m.id));
  };

  /**
   * Удалить медиафайл из store
   * @param {string} id - ID медиафайла
   * @returns {Promise<boolean>} true если удалено успешно
   */
  const deleteMedia = async (id) => {
    if (!window.electronAPI?.mediaStore) {
      console.error('[MediaStore] MediaStore API недоступен');
      return false;
    }

    try {
      setLoading(true);
      const result = await window.electronAPI.mediaStore.delete(id);
      
      if (result.success) {
        setMediaItems(prev => prev.filter(m => m.id !== id));
        console.log(`[MediaStore] Медиафайл удалён: ${id}`);
        return true;
      }
      
      return false;
    } catch (err) {
      console.error('[MediaStore] Ошибка при удалении медиафайла:', err);
      setError(err.message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Удалить несколько медиафайлов из store
   * @param {string[]} ids - Массив ID медиафайлов
   * @returns {Promise<number>} Количество удаленных файлов
   */
  const deleteMultipleMedia = async (ids) => {
    let deletedCount = 0;

    for (const id of ids) {
      const deleted = await deleteMedia(id);
      if (deleted) {
        deletedCount++;
      }
    }

    return deletedCount;
  };

  /**
   * Очистить неиспользуемые медиафайлы
   * @param {string[]} usedIds - Массив ID используемых медиафайлов
   * @returns {Promise<number>} Количество удаленных файлов
   */
  const cleanupUnusedMedia = async (usedIds) => {
    if (!window.electronAPI?.mediaStore) {
      console.error('[MediaStore] MediaStore API недоступен');
      return 0;
    }

    try {
      setLoading(true);
      const result = await window.electronAPI.mediaStore.cleanup(usedIds);
      
      if (result.success) {
        // Обновляем список медиафайлов
        await loadAllMedia();
        console.log(`[MediaStore] Очищено ${result.deletedCount} неиспользуемых медиафайлов`);
        return result.deletedCount;
      }
      
      return 0;
    } catch (err) {
      console.error('[MediaStore] Ошибка при очистке неиспользуемых медиафайлов:', err);
      setError(err.message);
      return 0;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Получить статистику media store
   * @returns {Promise<Object|null>} Статистика или null
   */
  const getStats = async () => {
    if (!window.electronAPI?.mediaStore) {
      console.error('[MediaStore] MediaStore API недоступен');
      return null;
    }

    try {
      const result = await window.electronAPI.mediaStore.getStats();
      
      if (result.success && result.stats) {
        return result.stats;
      }
      
      return null;
    } catch (err) {
      console.error('[MediaStore] Ошибка при получении статистики:', err);
      setError(err.message);
      return null;
    }
  };

  /**
   * Получить все изображения
   * @returns {Object[]} Массив изображений
   */
  const getImages = () => {
    return mediaItems.filter(m => m.type === 'image');
  };

  /**
   * Получить все видео
   * @returns {Object[]} Массив видео
   */
  const getVideos = () => {
    return mediaItems.filter(m => m.type === 'video');
  };

  // Загружаем медиафайлы при монтировании
  useEffect(() => {
    loadAllMedia();
  }, []);

  const value = {
    // Данные
    mediaItems,
    loading,
    error,
    
    // Методы
    loadAllMedia,
    addMedia,
    addMultipleMedia,
    getMedia,
    getMultipleMedia,
    deleteMedia,
    deleteMultipleMedia,
    cleanupUnusedMedia,
    getStats,
    getImages,
    getVideos
  };

  return (
    <MediaStoreContext.Provider value={value}>
      {children}
    </MediaStoreContext.Provider>
  );
};
