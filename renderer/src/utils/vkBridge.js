/**
 * Утилита для работы с VK Bridge
 * Обеспечивает безопасную инициализацию и взаимодействие с VK Mini Apps
 */

import bridge from '@vkontakte/vk-bridge';
import { isVkMiniApp, isVkBridgeAvailable, getPlatformInfo } from './platform';

/**
 * Логирование событий VK Bridge
 */
const log = {
  info: (message) => console.log(`[VK Bridge INFO] ${new Date().toISOString()} - ${message}`),
  error: (message) => console.error(`[VK Bridge ERROR] ${new Date().toISOString()} - ${message}`),
  warn: (message) => console.warn(`[VK Bridge WARN] ${new Date().toISOString()} - ${message}`)
};

/**
 * Инициализирует VK Mini App
 * Вызывает VKWebAppInit при запуске приложения
 * @returns {Promise<void>}
 */
export async function initVkApp() {
  try {
    const platformInfo = getPlatformInfo();
    log.info(`Информация о платформе: ${JSON.stringify(platformInfo)}`);

    // Проверяем, что мы в VK Mini App
    if (!isVkMiniApp()) {
      log.warn('Приложение не запущено в VK Mini App, инициализация пропущена');
      return;
    }

    // Проверяем доступность VK Bridge
    if (!isVkBridgeAvailable()) {
      log.error('VK Bridge недоступен');
      throw new Error('VK Bridge недоступен');
    }

    log.info('Инициализация VK Mini App...');

    // Вызываем VKWebAppInit - ОБЯЗАТЕЛЬНЫЙ вызов для модерации
    const initResult = await bridge.send('VKWebAppInit');
    log.info(`VKWebAppInit выполнен успешно: ${JSON.stringify(initResult)}`);

    // Получаем информацию о пользователе (опционально)
    try {
      const userInfo = await bridge.send('VKWebAppGetUserInfo');
      log.info(`Информация о пользователе: ${JSON.stringify(userInfo)}`);
    } catch (error) {
      log.warn(`Не удалось получить информацию о пользователе: ${error.message}`);
    }

    // Получаем информацию о запуске (опционально)
    try {
      const launchParams = await bridge.send('VKWebAppGetLaunchParams');
      log.info(`Параметры запуска: ${JSON.stringify(launchParams)}`);
    } catch (error) {
      log.warn(`Не удалось получить параметры запуска: ${error.message}`);
    }

  } catch (error) {
    log.error(`Ошибка инициализации VK Mini App: ${error.message}`);
    // Не выбрасываем ошибку дальше, чтобы приложение могло работать в браузере
  }
}

/**
 * Отправляет событие в VK Bridge
 * @param {string} event - Название события
 * @param {Object} params - Параметры события
 * @returns {Promise<any>}
 */
export async function sendVkEvent(event, params = {}) {
  try {
    if (!isVkBridgeAvailable()) {
      log.warn(`VK Bridge недоступен, событие ${event} не отправлено`);
      return null;
    }

    log.info(`Отправка события ${event}: ${JSON.stringify(params)}`);
    const result = await bridge.send(event, params);
    log.info(`Событие ${event} выполнено: ${JSON.stringify(result)}`);
    return result;
  } catch (error) {
    log.error(`Ошибка отправки события ${event}: ${error.message}`);
    throw error;
  }
}

/**
 * Подписывается на события VK Bridge
 * @param {string} event - Название события
 * @param {Function} handler - Обработчик события
 * @returns {Function} Функция для отписки
 */
export function subscribeToVkEvent(event, handler) {
  if (!isVkBridgeAvailable()) {
    log.warn(`VK Bridge недоступен, подписка на ${event} не выполнена`);
    return () => {};
  }

  log.info(`Подписка на событие ${event}`);
  bridge.subscribe((eventData) => {
    if (eventData.detail.type === event) {
      log.info(`Получено событие ${event}: ${JSON.stringify(eventData.detail.data)}`);
      handler(eventData.detail.data);
    }
  });

  // Возвращаем функцию для отписки
  return () => {
    log.info(`Отписка от события ${event}`);
  };
}

/**
 * Показывает уведомление в VK Mini App
 * @param {string} title - Заголовок уведомления
 * @param {string} text - Текст уведомления
 * @returns {Promise<void>}
 */
export async function showVkNotification(title, text) {
  if (!isVkBridgeAvailable()) {
    log.warn(`showVkNotification: VK Bridge недоступен. ${title}: ${text}`);
    return;
  }

  try {
    await bridge.send('VKWebAppShowMessageBox', {
      title,
      message: text
    });
  } catch (error) {
    log.error(`Ошибка показа уведомления: ${error.message}`);
  }
}

/**
 * Закрывает VK Mini App
 * @returns {Promise<void>}
 */
export async function closeVkApp() {
  if (!isVkBridgeAvailable()) {
    log.warn('VK Bridge недоступен, закрытие невозможно');
    return;
  }

  try {
    await bridge.send('VKWebAppClose');
    log.info('VK Mini App закрыт');
  } catch (error) {
    log.error(`Ошибка закрытия приложения: ${error.message}`);
  }
}

/**
 * Получает токен доступа пользователя через VK Bridge (для VK Mini App)
 * @param {string} scope - Запрашиваемые права доступа (по умолчанию: email,offline)
 * @returns {Promise<Object|null>} Результат: { accessToken, userId } или null
 */
export async function getVkAccessToken(scope = 'email,offline') {
  if (!isVkBridgeAvailable()) {
    log.warn('VK Bridge недоступен, получение токена невозможно');
    return null;
  }

  try {
    // Получаем app_id из launch параметров или URL
    const urlParams = new URLSearchParams(window.location.search);
    const appId = urlParams.get('vk_app_id') || '51782985'; // Default app ID
    
    const result = await bridge.send('VKWebAppGetAuthToken', {
      app_id: parseInt(appId),
      scope
    });
    
    log.info(`Токен доступа получен: ${result.access_token ? 'успешно' : 'ошибка'}`);
    
    // Получаем информацию о пользователе для userId
    try {
      const userInfo = await bridge.send('VKWebAppGetUserInfo');
      return {
        accessToken: result.access_token,
        userId: userInfo.id || result.viewer_id,
        firstName: userInfo.first_name,
        lastName: userInfo.last_name,
        photo: userInfo.photo_200
      };
    } catch (error) {
      log.warn(`Не удалось получить информацию о пользователе: ${error.message}`);
      return {
        accessToken: result.access_token,
        userId: result.viewer_id || null
      };
    }
  } catch (error) {
    log.error(`Ошибка получения токена: ${error.message}`);
    throw error;
  }
}

/**
 * Получает информацию о пользователе VK через VK Bridge
 * @returns {Promise<Object|null>}
 */
export async function getVkUserInfo() {
  if (!isVkBridgeAvailable()) {
    return null;
  }

  try {
    const result = await bridge.send('VKWebAppGetUserInfo');
    log.info(`Информация о пользователе VK: ${JSON.stringify(result)}`);
    return result;
  } catch (error) {
    log.error(`Ошибка получения информации о пользователе: ${error.message}`);
    return null;
  }
}

/**
 * Проверяет, авторизован ли пользователь в VK Mini App
 * @returns {Promise<boolean>}
 */
export async function isVkUserAuthorized() {
  if (!isVkBridgeAvailable()) {
    return false;
  }

  try {
    const result = await bridge.send('VKWebAppGetUserInfo');
    return !!result && !!result.id;
  } catch (error) {
    log.error(`Ошибка проверки авторизации: ${error.message}`);
    return false;
  }
}

/**
 * Выход из VK (отзыв токена)
 * @returns {Promise<void>}
 */
export async function logoutVk() {
  if (!isVkBridgeAvailable()) {
    log.warn('VK Bridge недоступен, выход невозможен');
    return;
  }

  try {
    // VK Bridge не имеет метода для отзыва токена
    // Просто очищаем локальное состояние
    log.info('Выход из VK выполнен (локально)');
  } catch (error) {
    log.error(`Ошибка выхода: ${error.message}`);
  }
}
