/**
 * Preload скрипт для окна авторизации OK (VK Mini App)
 *
 * Этот скрипт перехватывает postMessage от VK Mini App
 * и отправляет результат авторизации в main process.
 *
 * API CONTRACT: vk-mini-app-ok-auth/docs/API_CONTRACT.md
 */

const { contextBridge, ipcRenderer } = require('electron');

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #1: Проверка загрузки preload
console.log('[OK PRELOAD] loaded');

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #2: Проверка window.parent
console.log('[OK PRELOAD] window.parent exists:', !!window.parent);

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #3: Проверка текущего URL
console.log('[OK PRELOAD] current URL:', window.location.href);

/**
 * Валидация сообщения авторизации OK
 * @param {Object} message - Сообщение от Mini App
 * @returns {boolean} true если сообщение валидно
 */
function validateAuthMessage(message) {
  if (!message || typeof message !== 'object') {
    console.warn('[OK Auth Preload] Невалидное сообщение: не объект');
    return false;
  }

  if (!message.type || !message.version || message.version !== 1) {
    console.warn('[OK Auth Preload] Невалидное сообщение: неверный тип или версия', { type: message.type, version: message.version });
    return false;
  }

  // Валидация успешной авторизации
  if (message.type === 'OK_AUTH_SUCCESS') {
    const payload = message.payload;
    return (
      payload &&
      payload.provider === 'ok' &&
      typeof payload.userId === 'string' &&
      typeof payload.accessToken === 'string' &&
      typeof payload.sessionSecret === 'string' &&
      typeof payload.expiresAt === 'number' &&
      payload.expiresAt > Date.now() / 1000
    );
  }

  // Валидация ошибки
  if (message.type === 'OK_AUTH_ERROR') {
    const error = message.error;
    const validCodes = ['access_denied', 'oauth_failed', 'internal_error'];
    return (
      error &&
      validCodes.includes(error.code) &&
      typeof error.message === 'string'
    );
  }

  console.warn('[OK Auth Preload] Невалидное сообщение: неизвестный тип', { type: message.type });
  return false;
}

/**
 * Обработчик postMessage от VK Mini App
 */
window.addEventListener('message', (event) => {
  const { data } = event;

  // 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #4: Жёсткий лог всех postMessage
  console.log('[OK PRELOAD] message received:', data);

  console.log('[OK Auth Preload] Получено postMessage:', { type: data?.type });

  // Проверяем наличие данных и типа
  if (!data || !data.type) {
    return;
  }

  // Валидируем сообщение
  if (!validateAuthMessage(data)) {
    console.error('[OK Auth Preload] Невалидное сообщение авторизации');
    return;
  }

  console.log('[OK Auth Preload] Валидное сообщение получено:', { type: data.type });

  // Отправляем результат авторизации в main process
  ipcRenderer.send('ok-auth-result', data);
});

// Уведомляем main process, что preload загружен
ipcRenderer.send('ok-auth-preload-ready');

console.log('[OK Auth Preload] Слушатель postMessage установлен');

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #5: Проверка ipcRenderer
console.log('[OK PRELOAD] ipcRenderer available:', !!ipcRenderer);
console.log('[OK PRELOAD] contextBridge available:', !!contextBridge);
