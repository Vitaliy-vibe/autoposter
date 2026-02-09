/**
 * Electron API Utilities - Безопасный доступ к Electron IPC API
 * 
 * Предотвращает ошибки при недоступности electronAPI
 * и обеспечивает graceful degradation
 */

/**
 * Проверяет, доступен ли Electron API
 * @returns {boolean} true если API доступен
 */
export const isElectronAPIAvailable = () => {
  return typeof window !== 'undefined' && window.electronAPI !== undefined;
};

/**
 * Безопасный вызов функции Electron API
 * @param {Function} apiCall - Функция для вызова (например, window.electronAPI.vk.getStatus)
 * @param {*} defaultValue - Значение по умолчанию при ошибке
 * @returns {Promise} Результат вызова или defaultValue
 */
export const safeElectronCall = async (apiCall, defaultValue = null) => {
  try {
    if (!isElectronAPIAvailable()) {
      console.warn('[Electron API] API недоступен, используется значение по умолчанию');
      return defaultValue;
    }

    if (typeof apiCall !== 'function') {
      console.warn('[Electron API] Не является функцией, используется значение по умолчанию');
      return defaultValue;
    }

    const result = await apiCall();
    return result;
  } catch (error) {
    console.error('[Electron API] Ошибка при вызове API:', error);
    return defaultValue;
  }
};

/**
 * Получить вложенное значение из объекта (например, window.electronAPI.vk.getStatus)
 * @param {string} path - Путь к функции (например, 'vk.getStatus')
 * @returns {Function|null} Функция или null если не найдена
 */
export const getElectronAPIFunction = (path) => {
  if (!isElectronAPIAvailable()) {
    return null;
  }

  const parts = path.split('.');
  let current = window.electronAPI;

  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      console.warn(`[Electron API] Функция не найдена в пути: ${path}`);
      return null;
    }
  }

  if (typeof current === 'function') {
    return current;
  }

  console.warn(`[Electron API] Конечное значение не является функцией: ${path}`);
  return null;
};

/**
 * Безопасный вызов функции по пути
 * @param {string} path - Путь к функции (например, 'vk.getStatus')
 * @param {Array} args - Аргументы для передачи функции
 * @param {*} defaultValue - Значение по умолчанию при ошибке
 * @returns {Promise} Результат вызова или defaultValue
 */
export const safeElectronCallByPath = async (path, args = [], defaultValue = null) => {
  try {
    const fn = getElectronAPIFunction(path);

    if (!fn) {
      console.warn(`[Electron API] Функция недоступна: ${path}`);
      return defaultValue;
    }

    const result = await fn(...args);
    return result;
  } catch (error) {
    console.error(`[Electron API] Ошибка при вызове ${path}:`, error);
    return defaultValue;
  }
};

/**
 * Создать обертку для функции с убедительной передачей параметров и обработкой ошибок
 * @param {Function} apiFunction - Функция для обертки
 * @param {*} defaultValue - Значение по умолчанию при ошибке
 * @returns {Function} Обернутая функция
 */
export const wrapElectronAPICall = (apiFunction, defaultValue = null) => {
  return async (...args) => {
    try {
      if (!isElectronAPIAvailable() || typeof apiFunction !== 'function') {
        console.warn('[Electron API] API функция недоступна');
        return defaultValue;
      }

      return await apiFunction(...args);
    } catch (error) {
      console.error('[Electron API] Ошибка при вызове функции:', error);
      return defaultValue;
    }
  };
};

/**
 * Hook для использования Electron API в React функциональных компонентах
 * Возвращает функцию для безопасного вызова API
 * @param {string} path - Путь к функции (например, 'vk.getStatus')
 * @returns {Function} Функция для вызова API
 */
export const useElectronAPI = (path) => {
  return (...args) => safeElectronCallByPath(path, args);
};

/**
 * Проверить наличие конкретной функции в API
 * @param {string} path - Путь к функции (например, 'vk.getStatus')
 * @returns {boolean} true если функция доступна
 */
export const hasElectronAPIFunction = (path) => {
  return getElectronAPIFunction(path) !== null;
};

/**
 * Получить список доступных функций API
 * @returns {Array<string>} Массив путей доступных функций
 */
export const getAvailableElectronAPIFunctions = () => {
  if (!isElectronAPIAvailable()) {
    return [];
  }

  const functions = [];
  const traverse = (obj, prefix = '') => {
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        const value = obj[key];

        if (typeof value === 'function') {
          functions.push(fullPath);
        } else if (value && typeof value === 'object' && !Array.isArray(value)) {
          traverse(value, fullPath);
        }
      }
    }
  };

  traverse(window.electronAPI);
  return functions;
};

export default {
  isElectronAPIAvailable,
  safeElectronCall,
  getElectronAPIFunction,
  safeElectronCallByPath,
  wrapElectronAPICall,
  useElectronAPI,
  hasElectronAPIFunction,
  getAvailableElectronAPIFunctions
};
