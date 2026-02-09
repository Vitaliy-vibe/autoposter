/**
 * Утилита для работы с хранилищем данных
 * Автоматически определяет платформу и использует соответствующий API:
 * - Electron: window.electronAPI.settings
 * - Браузер/VK Mini App: localStorage/sessionStorage
 */

import { isElectron } from './platform';

const log = {
  info: (message) => console.log(`[Storage INFO] ${new Date().toISOString()} - ${message}`),
  error: (message) => console.error(`[Storage ERROR] ${new Date().toISOString()} - ${message}`),
  warn: (message) => console.warn(`[Storage WARN] ${new Date().toISOString()} - ${message}`)
};

/**
 * Получает значение из хранилища
 * @param {string} key - Ключ для хранения
 * @param {any} defaultValue - Значение по умолчанию, если ключ не найден
 * @returns {Promise<any>}
 */
export async function getStorage(key, defaultValue = null) {
  try {
    // В Electron используем electronAPI.settings
    if (isElectron() && window.electronAPI?.settings) {
      const result = await window.electronAPI.settings.get(key);
      if (result.success && result.value) {
        try {
          return JSON.parse(result.value);
        } catch (e) {
          return result.value;
        }
      }
      return defaultValue;
    }

    // В браузере/VK Mini App используем localStorage
    // Проверяем доступность localStorage
    try {
      const value = localStorage.getItem(key);
      if (value !== null) {
        try {
          return JSON.parse(value);
        } catch (e) {
          return value;
        }
      }
      return defaultValue;
    } catch (error) {
      log.warn(`localStorage недоступен для ключа ${key}: ${error.message}`);
      return defaultValue;
    }
  } catch (error) {
    log.error(`Ошибка получения значения ${key} из хранилища: ${error.message}`);
    return defaultValue;
  }
}

/**
 * Сохраняет значение в хранилище
 * @param {string} key - Ключ для хранения
 * @param {any} value - Значение для сохранения
 * @returns {Promise<boolean>}
 */
export async function setStorage(key, value) {
  try {
    const serializedValue = typeof value === 'string' ? value : JSON.stringify(value);

    // В Electron используем electronAPI.settings
    if (isElectron() && window.electronAPI?.settings) {
      await window.electronAPI.settings.save(key, serializedValue);
      log.info(`Значение ${key} сохранено в Electron storage`);
      return true;
    }

    // В браузере/VK Mini App используем localStorage
    try {
      localStorage.setItem(key, serializedValue);
      log.info(`Значение ${key} сохранено в localStorage`);
      return true;
    } catch (error) {
      log.warn(`localStorage недоступен для ключа ${key}: ${error.message}`);
      return false;
    }
  } catch (error) {
    log.error(`Ошибка сохранения значения ${key} в хранилище: ${error.message}`);
    return false;
  }
}

/**
 * Удаляет значение из хранилища
 * @param {string} key - Ключ для удаления
 * @returns {Promise<boolean>}
 */
export async function removeStorage(key) {
  try {
    // В Electron используем electronAPI.settings
    if (isElectron() && window.electronAPI?.settings) {
      await window.electronAPI.settings.delete(key);
      log.info(`Значение ${key} удалено из Electron storage`);
      return true;
    }

    // В браузере/VK Mini App используем localStorage
    try {
      localStorage.removeItem(key);
      log.info(`Значение ${key} удалено из localStorage`);
      return true;
    } catch (error) {
      log.warn(`localStorage недоступен для удаления ключа ${key}: ${error.message}`);
      return false;
    }
  } catch (error) {
    log.error(`Ошибка удаления значения ${key} из хранилища: ${error.message}`);
    return false;
  }
}

/**
 * Очищает все значения из хранилища (только для текущего приложения)
 * @returns {Promise<boolean>}
 */
export async function clearStorage() {
  try {
    // В Electron используем electronAPI.settings
    if (isElectron() && window.electronAPI?.settings) {
      // В Electron нет метода clearAll, поэтому очищаем по ключам
      const keys = [
        'smm-phoenix-posts',
        'smm-phoenix-vk-account',
        'smm-phoenix-vk-targets',
        'smm-phoenix-telegram-account',
        'smm-phoenix-telegram-targets',
        'smm-phoenix-ok-account',
        'smm-phoenix-ok-targets',
        'smm-phoenix-max-account',
        'smm-phoenix-max-targets'
      ];
      
      for (const key of keys) {
        await window.electronAPI.settings.delete(key);
      }
      log.info('Все значения удалены из Electron storage');
      return true;
    }

    // В браузере/VK Mini App используем localStorage
    try {
      localStorage.clear();
      log.info('Все значения удалены из localStorage');
      return true;
    } catch (error) {
      log.warn(`localStorage недоступен для очистки: ${error.message}`);
      return false;
    }
  } catch (error) {
    log.error(`Ошибка очистки хранилища: ${error.message}`);
    return false;
  }
}

/**
 * Проверяет доступность хранилища
 * @returns {boolean}
 */
export function isStorageAvailable() {
  try {
    // Проверка для Electron
    if (isElectron() && window.electronAPI?.settings) {
      return true;
    }

    // Проверка для localStorage
    const test = '__storage_test__';
    try {
      localStorage.setItem(test, test);
      localStorage.removeItem(test);
      return true;
    } catch (error) {
      return false;
    }
  } catch (error) {
    return false;
  }
}

/**
 * Получает информацию о хранилище
 * @returns {Object}
 */
export function getStorageInfo() {
  const info = {
    platform: isElectron() ? 'Electron' : 'Browser/VK Mini App',
    available: isStorageAvailable()
  };

  if (!isElectron()) {
    try {
      info.localStorageAvailable = true;
      info.localStorageKeys = Object.keys(localStorage);
      info.localStorageSize = JSON.stringify(localStorage).length;
    } catch (error) {
      info.localStorageAvailable = false;
      info.localStorageError = error.message;
    }
  }

  return info;
}
