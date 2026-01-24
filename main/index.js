const electron = require('electron');
console.log('[DEBUG] electron module:', electron);
console.log('[DEBUG] electron keys:', Object.keys(electron));

const { app, BrowserWindow, ipcMain } = electron;
const path = require('path');

// Логирование
const log = {
  info: (message) => console.log(`[SMM Phoenix INFO] ${new Date().toISOString()} - ${message}`),
  error: (message) => console.error(`[SMM Phoenix ERROR] ${new Date().toISOString()} - ${message}`),
  warn: (message) => console.warn(`[SMM Phoenix WARN] ${new Date().toISOString()} - ${message}`)
};

let mainWindow = null;

/**
 * Создание главного окна приложения
 */
function createWindow() {
  log.info('Создание главного окна...');

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  // В режиме разработки загружаем React dev server
  // В продакшене загружаем собранные файлы
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
  
  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
    log.info('Режим разработки: загружаем React dev server');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/build/index.html'));
    log.info('Режим продакшена: загружаем собранные файлы');
  }

  mainWindow.on('closed', () => {
    log.info('Главное окно закрыто');
    mainWindow = null;
  });

  log.info('Главное окно создано успешно');
}

/**
 * Инициализация приложения
 */
app.whenReady().then(() => {
  log.info('Приложение готово к запуску');
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      log.info('Активация приложения: создаем новое окно');
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  log.info('Все окна закрыты');
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  log.info('Приложение завершает работу');
});

// IPC обработчики (заглушки для будущего функционала)
ipcMain.handle('app:info', async () => {
  return {
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  };
});

ipcMain.handle('app:ping', async () => {
  log.info('Получен ping от renderer process');
  return 'pong';
});

log.info('Main process загружен');
