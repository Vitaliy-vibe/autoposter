/**
 * Preload скрипт для окна авторизации OK через VK ID Widget
 * 
 * Этот скрипт предоставляет безопасный API для связи между
 * HTML-страницей с VK ID Widget и main process Electron.
 * 
 * Использует contextIsolation для безопасности.
 */

const { contextBridge, ipcRenderer } = require('electron');

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ: Проверка загрузки preload
console.log('[OK Widget Preload] loaded');

// Предоставляем API для renderer процесса
contextBridge.exposeInMainWorld('electronAPI', {
  /**
   * Отправка результата авторизации OK в main process
   * @param {Object} data - Данные авторизации
   */
  sendOKAuthResult: (data) => {
    console.log('[OK Widget Preload] Отправка результата авторизации:', { 
      type: data.type, 
      hasPayload: !!data.payload,
      userId: data.payload?.userId 
    });
    
    try {
      ipcRenderer.send('ok-widget-auth-result', data);
      console.log('[OK Widget Preload] Результат отправлен в main process');
    } catch (error) {
      console.error('[OK Widget Preload] Ошибка отправки:', error);
    }
  }
});

// Уведомляем main process, что preload загружен
ipcRenderer.send('ok-widget-preload-ready');

console.log('[OK Widget Preload] API exposed to renderer');
console.log('[OK Widget Preload] contextBridge available:', !!contextBridge);
console.log('[OK Widget Preload] ipcRenderer available:', !!ipcRenderer);

// Дополнительная проверка через 1 секунду
setTimeout(() => {
  console.log('[OK Widget Preload] Проверка через 1 секунду - API все еще доступен');
}, 1000);
