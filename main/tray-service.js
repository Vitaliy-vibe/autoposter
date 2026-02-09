/**
 * Tray Service для SMM Phoenix
 * Управляет системным треем и контекстным меню
 */

const { Tray, Menu, app, nativeImage } = require('electron');
const path = require('path');

class TrayService {
  constructor() {
    this.tray = null;
    this.mainWindow = null;
    this.isInitialized = false;
  }

  /**
   * Инициализация tray
   * @param {BrowserWindow} mainWindow - Главное окно приложения
   */
  initialize(mainWindow) {
    if (this.isInitialized) {
      console.warn('[TRAY] Tray уже инициализирован, пропускаем создание дубликата');
      return;
    }

    this.mainWindow = mainWindow;

    // Пытаемся загрузить иконку из файла, если не удается - используем встроенную
    let trayIcon;
    try {
      const iconPath = this.getIconPath();
      // Проверяем, существует ли файл и не пустой ли он
      const fs = require('fs');
      if (fs.existsSync(iconPath) && fs.statSync(iconPath).size > 0) {
        trayIcon = nativeImage.createFromPath(iconPath);
      } else {
        // Создаем встроенную иконку
        trayIcon = this.createFallbackIcon();
      }
    } catch (error) {
      console.warn('[TRAY] Не удалось загрузить иконку из файла, используем встроенную:', error.message);
      trayIcon = this.createFallbackIcon();
    }

    // Создаём tray
    this.tray = new Tray(trayIcon);

    // Устанавливаем tooltip
    this.tray.setToolTip('SMM Phoenix - Автопостинг в соцсети');

    // Создаём контекстное меню
    this.updateContextMenu();

    // Обработчик двойного клика - показать/скрыть окно
    this.tray.on('double-click', () => {
      this.showWindow();
    });

    this.isInitialized = true;
    console.log('[TRAY] initialized');
  }

  /**
   * Получить путь к иконке tray в зависимости от платформы
   * @returns {string} Путь к иконке
   */
  getIconPath() {
    const assetsPath = path.join(__dirname, '../assets');

    // Используем icon.png как основную иконку для всех платформ
    // Это гарантирует, что иконка будет загружена независимо от наличия tray.png или trayTemplate.png
    return path.join(assetsPath, 'icon.png');
  }

  /**
   * Создать встроенную иконку (fallback)
   * @returns {NativeImage} Встроенная иконка
   */
  createFallbackIcon() {
    // Создаем простую иконку из буфера
    // Создаем 16x16 PNG с прозрачным фоном и простым квадратом
    const size = 16;
    const buffer = Buffer.alloc(size * size * 4); // RGBA
    
    // Заполняем буфер простым оранжевым квадратом (цвет SMM Phoenix)
    for (let i = 0; i < buffer.length; i += 4) {
      const x = (i / 4) % size;
      const y = Math.floor((i / 4) / size);
      
      // Создаем простой градиент от оранжевого к желтому
      const gradient = (x + y) / (size * 2);
      buffer[i] = Math.floor(255 * (0.8 + gradient * 0.2));     // R
      buffer[i + 1] = Math.floor(165 * (0.8 + gradient * 0.2)); // G
      buffer[i + 2] = 0;                                        // B
      buffer[i + 3] = 255;                                      // A
    }
    
    return nativeImage.createFromBuffer(buffer, { width: size, height: size });
  }

  /**
   * Обновить контекстное меню tray
   */
  updateContextMenu() {
    if (!this.tray) {
      return;
    }

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Открыть SMM Phoenix',
        click: () => {
          this.showWindow();
        }
      },
      {
        label: 'Свернуть в трей',
        click: () => {
          this.hideWindow();
        }
      },
      { type: 'separator' },
      {
        label: 'Выход',
        click: () => {
          console.log('[TRAY] quit requested');
          this.quit();
        }
      }
    ]);

    this.tray.setContextMenu(contextMenu);
  }

  /**
   * Показать главное окно
   */
  showWindow() {
    if (!this.mainWindow) {
      console.warn('[TRAY] Главное окно не доступно');
      return;
    }

    if (this.mainWindow.isMinimized()) {
      this.mainWindow.restore();
    }

    this.mainWindow.show();
    this.mainWindow.focus();
    console.log('[TRAY] window shown');
  }

  /**
   * Скрыть главное окно
   */
  hideWindow() {
    if (!this.mainWindow) {
      console.warn('[TRAY] Главное окно не доступно');
      return;
    }

    this.mainWindow.hide();
    console.log('[TRAY] window hidden');
  }

  /**
   * Переключить видимость окна
   */
  toggleWindow() {
    if (!this.mainWindow) {
      console.warn('[TRAY] Главное окно не доступно');
      return;
    }

    if (this.mainWindow.isVisible()) {
      this.hideWindow();
    } else {
      this.showWindow();
    }
  }

  /**
   * Корректный выход из приложения
   */
  quit() {
    // Отправляем сигнал на graceful shutdown
    // Вызываем app.quit(), который запустит before-quit event
    app.quit();
  }

  /**
   * Уничтожить tray (при shutdown)
   */
  dispose() {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
      console.log('[TRAY] disposed');
    }

    this.isInitialized = false;
    this.mainWindow = null;
  }

  /**
   * Проверить, инициализирован ли tray
   * @returns {boolean}
   */
  isReady() {
    return this.isInitialized && this.tray !== null;
  }
}

// Экспортируем singleton экземпляр
const trayService = new TrayService();

module.exports = trayService;
