import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

// Логирование в консоль
const log = {
  info: (message) => console.log(`[Renderer INFO] ${new Date().toISOString()} - ${message}`),
  error: (message) => console.error(`[Renderer ERROR] ${new Date().toISOString()} - ${message}`),
  warn: (message) => console.warn(`[Renderer WARN] ${new Date().toISOString()} - ${message}`)
};

log.info('Инициализация React приложения...');

const root = ReactDOM.createRoot(document.getElementById('root'));

// Проверка доступности Electron API
if (window.electronAPI) {
  log.info('Electron API доступен');
  
  // Проверка соединения с main process
  window.electronAPI.ping().then(response => {
    log.info(`Соединение с main process: ${response}`);
  }).catch(error => {
    log.error(`Ошибка соединения с main process: ${error}`);
  });
  
  // Получение информации о приложении
  window.electronAPI.getAppInfo().then(info => {
    log.info(`Информация о приложении: ${info.name} v${info.version} (${info.platform})`);
  }).catch(error => {
    log.error(`Ошибка получения информации о приложении: ${error}`);
  });
} else {
  log.warn('Electron API недоступен - запущено в браузере');
}

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

log.info('React приложение инициализировано');
