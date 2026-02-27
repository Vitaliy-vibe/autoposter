/**
 * Глобальный обработчик ошибок для Renderer Process
 * 
 * Перехватывает и логирует все необработанные ошибки в приложении
 * Отправляет ошибки в Main Process для централизованного логирования
 * 
 * @author SMM Phoenix Team
 * @date 2026-02-24
 */

import { isElectron } from './platform';

// Логирование в консоль
const log = {
  info: (message) => console.log(`[Error Handler INFO] ${new Date().toISOString()} - ${message}`),
  error: (message) => console.error(`[Error Handler ERROR] ${new Date().toISOString()} - ${message}`),
  warn: (message) => console.warn(`[Error Handler WARN] ${new Date().toISOString()} - ${message}`)
};

/**
 * Форматирует ошибку для логирования
 * @param {Error|Event|string} error - Объект ошибки
 * @returns {Object} Форматированная ошибка
 */
function formatError(error) {
  const formatted = {
    timestamp: new Date().toISOString(),
    type: 'unknown',
    message: '',
    stack: null,
    url: window.location.href,
    userAgent: navigator.userAgent
  };

  if (error instanceof Error) {
    formatted.type = 'Error';
    formatted.message = error.message;
    formatted.stack = error.stack;
  } else if (error instanceof Event) {
    formatted.type = 'Event';
    formatted.message = `Event: ${error.type}`;
    if (error.error) {
      formatted.message += ` - ${error.error.message}`;
      formatted.stack = error.error.stack;
    }
  } else if (typeof error === 'string') {
    formatted.type = 'String';
    formatted.message = error;
  } else if (error && typeof error === 'object') {
    formatted.type = 'Object';
    formatted.message = JSON.stringify(error);
  }

  return formatted;
}

/**
 * Отправляет ошибку в Main Process
 * @param {Object} errorData - Данные ошибки
 */
function sendToMainProcess(errorData) {
  if (isElectron() && window.electronAPI) {
    try {
      // Отправляем в main process для логирования
      // Используем безопасный вызов через IPC
      window.electronAPI.log('error', JSON.stringify(errorData));
    } catch (sendError) {
      // Если не удалось отправить, логируем локально
      console.error('[Error Handler] Не удалось отправить ошибку в Main Process:', sendError);
    }
  }
}

/**
 * Обработчик глобальных ошибок
 * @param {ErrorEvent} event - Событие ошибки
 */
function handleGlobalError(event) {
  event.preventDefault();

  const errorData = formatError(event.error || event);
  
  // Логируем в консоль
  log.error(`Глобальная ошибка: ${errorData.message}`);
  console.error('Детали ошибки:', errorData);

  // Отправляем в Main Process
  sendToMainProcess(errorData);

  // Показываем уведомление пользователю (в development режиме)
  if (process.env.NODE_ENV === 'development') {
    showUserNotification(errorData);
  }
}

/**
 * Обработчик необработанных отклонений Promise
 * @param {PromiseRejectionEvent} event - Событие отклонения
 */
function handleUnhandledRejection(event) {
  event.preventDefault();

  const errorData = formatError(event.reason || event);
  
  // Логируем в консоль
  log.error(`Необработанное отклонение Promise: ${errorData.message}`);
  console.error('Детали отклонения:', errorData);

  // Отправляем в Main Process
  sendToMainProcess(errorData);

  // Показываем уведомление пользователю (в development режиме)
  if (process.env.NODE_ENV === 'development') {
    showUserNotification(errorData);
  }
}

/**
 * Показывает уведомление пользователю об ошибке
 * @param {Object} errorData - Данные ошибки
 */
function showUserNotification(errorData) {
  // Создаём или получаем контейнер уведомлений
  let container = document.getElementById('error-notification-container');
  
  if (!container) {
    container = document.createElement('div');
    container.id = 'error-notification-container';
    container.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 9999;
      max-width: 400px;
    `;
    document.body.appendChild(container);
  }

  // Создаём уведомление
  const notification = document.createElement('div');
  notification.style.cssText = `
    background: #e74c3c;
    color: white;
    padding: 15px 20px;
    margin-bottom: 10px;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    font-family: Arial, sans-serif;
    animation: slideIn 0.3s ease;
  `;

  notification.innerHTML = `
    <div style="font-weight: bold; margin-bottom: 5px;">⚠️ Ошибка приложения</div>
    <div style="font-size: 13px; opacity: 0.9;">${errorData.message.substring(0, 100)}${errorData.message.length > 100 ? '...' : ''}</div>
    <div style="font-size: 11px; opacity: 0.7; margin-top: 8px;">${errorData.timestamp}</div>
  `;

  // Добавляем кнопку закрытия
  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.style.cssText = `
    position: absolute;
    top: 10px;
    right: 10px;
    background: transparent;
    border: none;
    color: white;
    cursor: pointer;
    font-size: 16px;
    padding: 0;
    width: 20px;
    height: 20px;
  `;
  closeBtn.onclick = () => notification.remove();
  notification.appendChild(closeBtn);

  container.appendChild(notification);

  // Автоматическое удаление через 10 секунд
  setTimeout(() => {
    if (notification.parentNode) {
      notification.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }
  }, 10000);
}

/**
 * Инициализирует глобальные обработчики ошибок
 */
export function initGlobalErrorHandlers() {
  log.info('Инициализация глобальных обработчиков ошибок...');

  // Глобальные ошибки
  window.addEventListener('error', handleGlobalError);

  // Необработанные отклонения Promise
  window.addEventListener('unhandledrejection', handleUnhandledRejection);

  // Перехват ошибок в console.error
  if (process.env.NODE_ENV === 'development') {
    const originalConsoleError = console.error;
    console.error = function(...args) {
      originalConsoleError.apply(console, args);
      
      // Отправляем в Main Process
      sendToMainProcess({
        timestamp: new Date().toISOString(),
        type: 'ConsoleError',
        message: args.join(' '),
        url: window.location.href
      });
    };
  }

  // Обработка закрытия/обновления страницы
  window.addEventListener('beforeunload', () => {
    // Очищаем обработчики
    window.removeEventListener('error', handleGlobalError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
  });

  log.info('Глобальные обработчики ошибок инициализированы');

  // Возвращаем функцию для очистки (если нужно)
  return () => {
    window.removeEventListener('error', handleGlobalError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    log.info('Глобальные обработчики ошибок очищены');
  };
}

/**
 * Перехватывает ошибки в React компонентах
 * Может использоваться в Error Boundary компонентах
 * @param {Error} error - Объект ошибки
 * @param {Object} info - Дополнительная информация
 */
export function handleReactError(error, info) {
  const errorData = {
    timestamp: new Date().toISOString(),
    type: 'ReactError',
    message: error.message,
    stack: error.stack,
    componentStack: info?.componentStack,
    url: window.location.href
  };

  log.error(`Ошибка React: ${errorData.message}`);
  console.error('Детали ошибки React:', errorData);

  sendToMainProcess(errorData);
}

/**
 * Утилита для безопасного выполнения кода с обработкой ошибок
 * @param {Function} fn - Функция для выполнения
 * @param {string} context - Контекст выполнения (для логирования)
 * @param {any} defaultValue - Значение по умолчанию при ошибке
 * @returns {any} Результат выполнения или значение по умолчанию
 */
export function safeExecute(fn, context = 'Unknown', defaultValue = null) {
  try {
    return fn();
  } catch (error) {
    const errorData = formatError(error);
    log.error(`Ошибка в ${context}: ${errorData.message}`);
    sendToMainProcess({
      ...errorData,
      context
    });
    return defaultValue;
  }
}

/**
 * Утилита для безопасного выполнения асинхронных операций
 * @param {Promise} promise - Промис для выполнения
 * @param {string} context - Контекст выполнения (для логирования)
 * @param {any} defaultValue - Значение по умолчанию при ошибке
 * @returns {Promise<any>} Результат выполнения или значение по умолчанию
 */
export async function safeExecuteAsync(promise, context = 'Unknown', defaultValue = null) {
  try {
    return await promise;
  } catch (error) {
    const errorData = formatError(error);
    log.error(`Ошибка в ${context}: ${errorData.message}`);
    sendToMainProcess({
      ...errorData,
      context
    });
    return defaultValue;
  }
}

// Автоматическая инициализация при загрузке модуля
if (typeof window !== 'undefined') {
  initGlobalErrorHandlers();
}
