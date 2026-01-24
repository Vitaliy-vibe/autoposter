const { contextBridge, ipcRenderer } = require('electron');

// Безопасное API для renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Информация о приложении
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  
  // Проверка соединения
  ping: () => ipcRenderer.invoke('app:ping'),
  
  // Логирование (для отладки)
  log: (level, message) => {
    console.log(`[Renderer ${level.toUpperCase()}] ${message}`);
  }
});

console.log('[Preload] Preload script loaded');
