import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { initVkApp } from './utils/vkBridge';
import { isElectron, getPlatformInfo } from './utils/platform';
import { initGlobalErrorHandlers } from './utils/error-handler';

// Инициализируем глобальные обработчики ошибок ПЕРЕД всем остальным
initGlobalErrorHandlers();

// Логирование в консоль
const log = {
  info: (message) => console.log(`[Renderer INFO] ${new Date().toISOString()} - ${message}`),
  error: (message) => console.error(`[Renderer ERROR] ${new Date().toISOString()} - ${message}`),
  warn: (message) => console.warn(`[Renderer WARN] ${new Date().toISOString()} - ${message}`)
};

/**
 * Инициализация приложения
 * Сначала инициализируем VK Mini App (если запущено в VK),
 * затем рендерим React приложение
 */
async function initializeApp() {
  try {
    log.info('=== Начало инициализации приложения ===');
    
    // Получаем информацию о платформе
    const platformInfo = getPlatformInfo();
    log.info(`Платформа: ${platformInfo.platform}`);
    log.info(`URL параметры: ${JSON.stringify(platformInfo.urlParams)}`);

    // Инициализируем VK Mini App (если запущено в VK)
    // Это ОБЯЗАТЕЛЬНЫЙ вызов для прохождения модерации
    await initVkApp();

    // Проверка доступности Electron API (только если не в браузере/VK Mini App)
    if (isElectron()) {
      log.info('Electron API доступен');
      
      // Проверка соединения с main process (с защитой от отсутствия метода)
      if (typeof window.electronAPI.ping === 'function') {
        window.electronAPI.ping().then(response => {
          log.info(`Соединение с main process: ${JSON.stringify(response)}`);
        }).catch(error => {
          log.error(`Ошибка соединения с main process: ${error}`);
        });
      } else {
        log.warn('Метод ping недоступен в electronAPI');
      }
      
      // Получение информации о приложении (с защитой от отсутствия метода)
      if (typeof window.electronAPI.getAppInfo === 'function') {
        window.electronAPI.getAppInfo().then(info => {
          log.info(`Информация о приложении: ${info.name} v${info.version} (${info.platform})`);
        }).catch(error => {
          log.error(`Ошибка получения информации о приложении: ${error}`);
        });
      } else {
        log.warn('Метод getAppInfo недоступен в electronAPI');
      }
    } else {
      log.info('Приложение запущено в браузере или VK Mini App');
    }

    log.info('=== Инициализация завершена, рендеринг приложения ===');

    // Рендерим React приложение
    const root = ReactDOM.createRoot(document.getElementById('root'));
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );

    log.info('React приложение инициализировано');

  } catch (error) {
    log.error(`Критическая ошибка инициализации: ${error.message}`);
    
    // Показываем сообщение об ошибке пользователю
    const rootElement = document.getElementById('root');
    if (rootElement) {
      rootElement.innerHTML = `
        <div style="padding: 20px; text-align: center; font-family: Arial, sans-serif;">
          <h1 style="color: #e74c3c;">Ошибка инициализации</h1>
          <p>Приложение не удалось запустить. Пожалуйста, попробуйте обновить страницу.</p>
          <p style="color: #7f8c8d; font-size: 12px;">Ошибка: ${error.message}</p>
        </div>
      `;
    }
  }
}

// Запускаем инициализацию приложения
initializeApp();
