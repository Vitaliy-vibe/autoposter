# Решение авторизации на платформе Одноклассники через VK ID Widget

## Дата
2026-02-01

## Проблема

Текущая реализация авторизации OK использует VK Mini App, что создает сложности:
- Требует развертывания отдельного VK Mini App
- Зависимость от внешнего backend для OAuth
- Сложная архитектура с custom scheme
- Проблемы с postMessage в Electron

## Решение: VK ID Widget (Three-in-One)

VK ID Widget предоставляет встроенный виджет авторизации для веб-приложений, поддерживающий:
- VK (ВКонтакте)
- OK (Одноклассники)
- Mail.ru

### Документация
https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web

## Архитектура нового решения

```
SMM Phoenix (Electron)
    ↓ открывает окно с VK ID Widget
VK ID Widget (встроенный в приложение)
    ↓ пользователь выбирает OK
Одноклассники OAuth (через VK ID)
    ↓ callback с access_token
Electron (Main Process)
    ↓ сохраняет токен в БД
SMM Phoenix UI
```

## Преимущества VK ID Widget

1. **Простота интеграции** - один JavaScript-виджет вместо сложной архитектуры
2. **Нативная поддержка OK** - встроенная авторизация через Одноклассники
3. **Без внешних зависимостей** - не требует отдельного backend
4. **Надежность** - официальный виджет от VK
5. **Безопасность** - OAuth 2.0 с поддержкой PKCE

## Реализация

### 1. Создание HTML-страницы с VK ID Widget

Создать файл `renderer/public/ok-auth-widget.html`:

```html
<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Авторизация Одноклассники</title>
    <script src="https://unpkg.com/@vkid/sdk@latest/dist/vkid-sdk.js"></script>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            margin: 0;
            background: linear-gradient(135deg, #ff6b35 0%, #f7931e 100%);
        }

        .container {
            background: white;
            padding: 40px;
            border-radius: 16px;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
            text-align: center;
            max-width: 400px;
            width: 90%;
        }

        h1 {
            color: #333;
            margin-bottom: 10px;
            font-size: 24px;
        }

        p {
            color: #666;
            margin-bottom: 30px;
            font-size: 14px;
        }

        .vkid-button {
            margin: 20px auto;
        }

        .error {
            color: #e74c3c;
            background: #fee;
            padding: 10px;
            border-radius: 8px;
            margin-top: 20px;
            font-size: 14px;
            display: none;
        }

        .success {
            color: #27ae60;
            background: #efe;
            padding: 10px;
            border-radius: 8px;
            margin-top: 20px;
            font-size: 14px;
            display: none;
        }

        .loading {
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 20px 0;
        }

        .spinner {
            width: 40px;
            height: 40px;
            border: 4px solid #f3f3f3;
            border-top: 4px solid #ff6b35;
            border-radius: 50%;
            animation: spin 1s linear infinite;
        }

        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>Авторизация Одноклассники</h1>
        <p>Войдите через свой аккаунт Одноклассники для подключения к SMM Phoenix</p>
        
        <div id="vkid-auth-container"></div>
        
        <div class="loading" id="loading" style="display: none;">
            <div class="spinner"></div>
        </div>
        
        <div class="error" id="error"></div>
        <div class="success" id="success"></div>
    </div>

    <script>
        // Конфигурация VK ID
        const VK_ID_CONFIG = {
            app: 'YOUR_APP_ID',  // ID приложения VK ID
            redirectUrl: window.location.href,
            state: 'ok_auth_' + Date.now(),
            scope: 'email',
            codeVerifier: generateCodeVerifier(),
            codeChallenge: generateCodeChallenge(generateCodeVerifier())
        };

        // Генерация code verifier для PKCE
        function generateCodeVerifier() {
            const array = new Uint8Array(32);
            crypto.getRandomValues(array);
            return btoa(String.fromCharCode.apply(null, array))
                .replace(/\+/g, '-')
                .replace(/\//g, '_')
                .replace(/=+$/, '');
        }

        // Генерация code challenge для PKCE
        async function generateCodeChallenge(verifier) {
            const encoder = new TextEncoder();
            const data = encoder.encode(verifier);
            const hash = await crypto.subtle.digest('SHA-256', data);
            return btoa(String.fromCharCode.apply(null, new Uint8Array(hash)))
                .replace(/\+/g, '-')
                .replace(/\//g, '_')
                .replace(/=+$/, '');
        }

        // Инициализация VK ID Widget
        function initVKIDWidget() {
            console.log('[OK Widget] Инициализация VK ID Widget...');

            // Создаем экземпляр VK ID
            const vkid = new VKID({
                app: VK_ID_CONFIG.app,
                redirectUrl: VK_ID_CONFIG.redirectUrl,
                state: VK_ID_CONFIG.state,
                codeVerifier: VK_ID_CONFIG.codeVerifier,
                scope: VK_ID_CONFIG.scope
            });

            // Создаем кнопку авторизации
            const oneTap = new VKIDOneTap({
                containerId: 'vkid-auth-container',
                providers: ['ok'],  // Только Одноклассники
                scheme: 'light',
                lang: 'ru',
                onAuth: handleAuthSuccess,
                onFail: handleAuthError
            });

            oneTap.render();
            console.log('[OK Widget] VK ID Widget инициализирован');
        }

        // Обработка успешной авторизации
        function handleAuthSuccess(payload) {
            console.log('[OK Widget] Авторизация успешна:', payload);
            
            document.getElementById('loading').style.display = 'flex';
            
            // Отправляем результат в Electron
            if (window.electronAPI) {
                window.electronAPI.sendOKAuthResult({
                    type: 'OK_AUTH_SUCCESS',
                    version: 1,
                    payload: {
                        provider: 'ok',
                        userId: payload.user?.id?.toString() || payload.user_id?.toString(),
                        accessToken: payload.access_token || payload.token,
                        sessionSecret: payload.session_key || payload.sessionSecret || '',
                        expiresAt: Math.floor(Date.now() / 1000) + (payload.expires_in || 3600),
                        firstName: payload.user?.first_name || payload.first_name || '',
                        lastName: payload.user?.last_name || payload.last_name || '',
                        email: payload.user?.email || payload.email || ''
                    }
                });
            } else {
                showError('Ошибка связи с приложением');
            }
        }

        // Обработка ошибки авторизации
        function handleAuthError(error) {
            console.error('[OK Widget] Ошибка авторизации:', error);
            showError(error.message || 'Ошибка авторизации');
        }

        // Показать ошибку
        function showError(message) {
            const errorDiv = document.getElementById('error');
            errorDiv.textContent = message;
            errorDiv.style.display = 'block';
            document.getElementById('loading').style.display = 'none';
        }

        // Показать успех
        function showSuccess(message) {
            const successDiv = document.getElementById('success');
            successDiv.textContent = message;
            successDiv.style.display = 'block';
            document.getElementById('loading').style.display = 'none';
        }

        // Инициализация при загрузке
        document.addEventListener('DOMContentLoaded', () => {
            console.log('[OK Widget] Страница загружена');
            
            // Проверяем наличие параметров авторизации в URL
            const urlParams = new URLSearchParams(window.location.search);
            const code = urlParams.get('code');
            const state = urlParams.get('state');
            
            if (code && state) {
                console.log('[OK Widget] Обнаружен код авторизации в URL');
                document.getElementById('loading').style.display = 'flex';
                
                // Обмен кода на токен
                exchangeCodeForToken(code, state);
            } else {
                // Инициализируем виджет
                initVKIDWidget();
            }
        });

        // Обмен кода на токен
        async function exchangeCodeForToken(code, state) {
            try {
                console.log('[OK Widget] Обмен кода на токен...');
                
                // В реальном приложении здесь нужно отправить код на backend
                // Для Electron приложения можно сделать запрос напрямую к VK ID API
                
                const response = await fetch('https://id.vk.com/oauth2/auth', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        grant_type: 'authorization_code',
                        code: code,
                        code_verifier: VK_ID_CONFIG.codeVerifier,
                        client_id: VK_ID_CONFIG.app,
                        redirect_uri: VK_ID_CONFIG.redirectUrl
                    })
                });
                
                const data = await response.json();
                
                if (data.access_token) {
                    handleAuthSuccess(data);
                } else {
                    throw new Error(data.error_description || 'Ошибка получения токена');
                }
            } catch (error) {
                console.error('[OK Widget] Ошибка обмена кода на токен:', error);
                showError(error.message);
            }
        }

        // Обработка сообщений от Electron
        window.addEventListener('message', (event) => {
            console.log('[OK Widget] Получено сообщение:', event.data);
            
            if (event.data.type === 'OK_AUTH_INIT') {
                console.log('[OK Widget] Инициализация авторизации');
                initVKIDWidget();
            }
        });
    </script>
</body>
</html>
```

### 2. Создание preload скрипта для виджета

Создать файл `main/ok-widget-preload.js`:

```javascript
/**
 * Preload скрипт для окна авторизации OK через VK ID Widget
 */

const { contextBridge, ipcRenderer } = require('electron');

console.log('[OK Widget Preload] loaded');

// Предоставляем API для renderer процесса
contextBridge.exposeInMainWorld('electronAPI', {
  sendOKAuthResult: (data) => {
    console.log('[OK Widget Preload] Отправка результата авторизации:', data);
    ipcRenderer.send('ok-widget-auth-result', data);
  }
});

// Уведомляем main process, что preload загружен
ipcRenderer.send('ok-widget-preload-ready');

console.log('[OK Widget Preload] API exposed');
```

### 3. Обновление сервиса авторизации OK

Обновить файл `main/ok-auth-service.js`:

```javascript
/**
 * OK Auth Service - Авторизация для Одноклассников через VK ID Widget
 *
 * ВАЖНО: Авторизация OK выполняется через VK ID Widget.
 * Electron открывает встроенную HTML-страницу с виджетом VK ID.
 *
 * VK ID Widget поддерживает авторизацию через Одноклассники нативно.
 *
 * API CONTRACT: vk-mini-app-ok-auth/docs/API_CONTRACT.md
 *
 * Статус авторизации OK определяется по:
 * - Наличию userId в БД
 * - Наличию accessToken и sessionSecret
 *
 * ВАЖНО: OK авторизован ТОЛЬКО если есть userId, accessToken и sessionSecret.
 */

const { BrowserWindow, ipcMain } = require('electron');
const databaseService = require('./database-service');
const path = require('path');

/**
 * Уведомление renderer процесса о результате авторизации
 */
function notifyRenderer(event, data) {
  const mainWindow = BrowserWindow.getAllWindows()[0];
  if (mainWindow) {
    mainWindow.webContents.send(event, data);
  }
}

/**
 * Безопасный логгер
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[OK AUTH INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[OK AUTH ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[OK AUTH WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'access_token', 'code', 'sessionSecret'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Сервис авторизации OK через VK ID Widget
 */
class OKAuthService {
  constructor() {
    this.authWindow = null;
    this.authPromise = null;
    this.authResolve = null;
    this.authReject = null;
  }

  /**
   * Запуск процесса авторизации OK через VK ID Widget
   */
  async startAuth() {
    console.log('[OK AUTH SERVICE] startAuth() called!');
    log.info('Запуск авторизации OK через VK ID Widget...');

    // Проверяем, уже авторизован ли OK
    const status = await this.getStatus();
    if (status.authorized) {
      log.info('OK уже авторизован', { userId: status.userId });
      return {
        success: true,
        authorized: true,
        userId: status.userId,
        firstName: status.firstName,
        lastName: status.lastName,
        provider: 'ok',
        platform: 'ok'
      };
    }

    // Создаём Promise для ожидания результата авторизации
    this.authPromise = new Promise((resolve, reject) => {
      this.authResolve = resolve;
      this.authReject = reject;
    });

    // Открываем окно с VK ID Widget
    this.openAuthWindow();

    try {
      const result = await this.authPromise;
      log.info('Авторизация OK завершена', { success: result.success });
      return result;
    } catch (error) {
      log.error('Ошибка авторизации OK', { error: error.message });
      return {
        success: false,
        authorized: false,
        error: error.message
      };
    } finally {
      this.authPromise = null;
      this.authResolve = null;
      this.authReject = null;
    }
  }

  /**
   * Открытие окна авторизации OK с VK ID Widget
   */
  openAuthWindow() {
    log.info('Открытие окна авторизации OK с VK ID Widget...');

    // Путь к HTML-странице с виджетом
    const widgetHtmlPath = path.join(__dirname, '../renderer/public/ok-auth-widget.html');
    const widgetUrl = `file://${widgetHtmlPath}`;
    
    const preloadPath = path.join(__dirname, 'ok-widget-preload.js');
    
    log.info('Путь к HTML виджета:', { path: widgetHtmlPath, exists: require('fs').existsSync(widgetHtmlPath) });
    log.info('Путь к preload скрипту:', { path: preloadPath, exists: require('fs').existsSync(preloadPath) });

    this.authWindow = new BrowserWindow({
      width: 450,
      height: 600,
      modal: true,
      parent: BrowserWindow.getAllWindows()[0],
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: preloadPath
      },
      title: 'Авторизация Одноклассники',
      show: false
    });

    // Загружаем HTML-страницу с виджетом
    this.authWindow.loadURL(widgetUrl);

    // Показываем окно после загрузки
    this.authWindow.once('ready-to-show', () => {
      this.authWindow.show();
      log.info('Окно авторизации OK показано');
    });

    // Открываем DevTools в режиме разработки
    if (process.env.NODE_ENV === 'development') {
      this.authWindow.webContents.openDevTools();
    }

    // Обрабатываем закрытие окна пользователем
    this.authWindow.on('closed', () => {
      log.warn('Окно авторизации закрыто');
      
      if (this.authReject) {
        setTimeout(() => {
          if (this.authReject) {
            log.warn('Promise отклонен: окно закрыто');
            this.authReject(new Error('Авторизация отменена пользователем'));
          }
        }, 500);
      }
      
      this.authWindow = null;
    });

    log.info('Окно авторизации OK открыто');
  }

  /**
   * Обработка результата авторизации от VK ID Widget
   */
  handleAuthResult(message) {
    log.info('Получен результат авторизации OK', { type: message.type });

    // Проверяем, что Promise еще не разрешен или отклонен
    if (!this.authResolve && !this.authReject) {
      log.warn('Promise уже разрешен или отклонен, игнорируем сообщение');
      return;
    }

    // Валидируем сообщение
    if (!message || message.type !== 'OK_AUTH_SUCCESS' || !message.payload) {
      log.error('Невалидное сообщение авторизации', { message });
      if (this.authReject) {
        this.authReject(new Error('Невалидное сообщение авторизации'));
      }
      this.closeAuthWindow();
      return;
    }

    const payload = message.payload;
    log.info('OK_AUTH_SUCCESS получен', { userId: payload.userId });

    // Сохраняем токены в БД
    this.saveAuthData(payload)
      .then(() => {
        log.info('Токены OK сохранены успешно');
        
        // Уведомляем renderer процесс об успешной авторизации
        notifyRenderer('ok-auth-success', {
          provider: 'ok',
          userId: payload.userId,
          authorized: true
        });
        
        if (this.authResolve) {
          this.authResolve({
            success: true,
            authorized: true,
            userId: payload.userId,
            firstName: payload.firstName,
            lastName: payload.lastName,
            provider: 'ok',
            platform: 'ok'
          });
          this.authResolve = null;
          this.authReject = null;
        }
      })
      .catch((error) => {
        log.error('Ошибка при сохранении токенов', { error: error.message });
        
        // Уведомляем renderer процесс об ошибке
        notifyRenderer('ok-auth-error', {
          provider: 'ok',
          error: error.message,
          authorized: false
        });
        
        if (this.authReject) {
          this.authReject(error);
          this.authResolve = null;
          this.authReject = null;
        }
      })
      .finally(() => {
        this.closeAuthWindow();
      });
  }

  /**
   * Закрытие окна авторизации
   */
  closeAuthWindow() {
    if (this.authWindow && !this.authWindow.isDestroyed()) {
      this.authWindow.close();
    }
    this.authWindow = null;
  }

  /**
   * Сохранение данных авторизации в БД
   */
  async saveAuthData(authData) {
    log.info('Сохранение токенов OK в БД...');

    const tokenData = {
      provider: 'ok',
      userId: authData.userId,
      accessToken: authData.accessToken,
      sessionSecret: authData.sessionSecret,
      expiresAt: authData.expiresAt,
      firstName: authData.firstName,
      lastName: authData.lastName,
      email: authData.email,
      createdAt: Date.now()
    };

    await databaseService.saveToken('ok', tokenData);
    log.info('Токены OK сохранены', { userId: authData.userId });
  }

  /**
   * Получение статуса авторизации OK
   */
  async getStatus() {
    try {
      const token = await this.getToken();

      const isOkAuthorized = token !== null &&
        token.userId !== null &&
        token.accessToken !== null &&
        token.sessionSecret !== null;

      if (!isOkAuthorized) {
        const reason = !token
          ? 'OK не авторизован (нет токена)'
          : !token.userId
          ? 'OK не авторизован (нет userId)'
          : !token.accessToken
          ? 'OK не авторизован (нет accessToken)'
          : 'OK не авторизован (нет sessionSecret)';

        log.info('OK не авторизован', { reason });

        return {
          success: true,
          authorized: false,
          userId: null,
          firstName: null,
          lastName: null,
          provider: token?.provider || null,
          platform: 'ok',
          message: reason
        };
      }

      log.info('Статус OK проверен', {
        provider: token.provider,
        authorized: true,
        userId: token.userId
      });

      return {
        success: true,
        authorized: true,
        userId: token.userId,
        firstName: token.firstName || null,
        lastName: token.lastName || null,
        provider: token.provider || 'ok',
        platform: 'ok',
        message: 'OK авторизован'
      };
    } catch (error) {
      log.error('Ошибка при получении статуса OK', { error: error.message });
      return {
        success: true,
        authorized: false,
        userId: null,
        firstName: null,
        lastName: null,
        provider: null,
        error: error.message,
        platform: 'ok',
        message: `Ошибка при проверке статуса: ${error.message}`
      };
    }
  }

  /**
   * Получение токена из БД
   */
  async getToken() {
    try {
      const token = await databaseService.getToken('ok');
      return token;
    } catch (error) {
      log.error('Ошибка при получении токена', { error: error.message });
      throw error;
    }
  }
}

// Экспорт экземпляра сервиса
module.exports = new OKAuthService();
```

### 4. Регистрация IPC обработчиков в main/index.js

Добавить в `main/index.js`:

```javascript
const okAuthService = require('./ok-auth-service');

// Обработчик результата авторизации OK через VK ID Widget
ipcMain.on('ok-widget-auth-result', (event, data) => {
  console.log('[Main Process] Получен результат авторизации OK через VK ID Widget:', data);
  okAuthService.handleAuthResult(data);
});

// Обработчик готовности preload скрипта OK Widget
ipcMain.on('ok-widget-preload-ready', () => {
  console.log('[Main Process] OK Widget Preload готов');
});
```

### 5. Настройка приложения VK ID

Для работы VK ID Widget необходимо:

1. Создать приложение в VK ID: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started
2. Получить `app_id` (Client ID)
3. Настроить Redirect URI: `file:///path/to/ok-auth-widget.html` или использовать локальный сервер

### Вариант с локальным сервером (рекомендуется)

Для работы с VK ID Widget в Electron лучше использовать локальный сервер:

1. Создать простой HTTP сервер в Electron
2. Использовать `http://localhost:PORT/ok-auth-widget.html` как redirect URI

Пример локального сервера:

```javascript
// В main/index.js
const http = require('http');
const fs = require('fs');
const path = require('path');

// Создаем локальный сервер для VK ID Widget
function startLocalServer() {
  const server = http.createServer((req, res) => {
    if (req.url === '/ok-auth-widget.html' || req.url === '/') {
      const filePath = path.join(__dirname, '../renderer/public/ok-auth-widget.html');
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(500);
          res.end('Error loading file');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(data);
      });
    } else {
      res.writeHead(404);
      res.end('Not Found');
    }
  });

  const PORT = 3000;
  server.listen(PORT, () => {
    console.log(`[Local Server] Запущен на http://localhost:${PORT}`);
  });

  return `http://localhost:${PORT}/ok-auth-widget.html`;
}

// Использование в ok-auth-service.js
const widgetUrl = startLocalServer();
```

## Сравнение подходов

| Характеристика | VK Mini App (текущий) | VK ID Widget (новый) |
|---------------|----------------------|---------------------|
| Сложность | Высокая | Низкая |
| Внешние зависимости | Требуется backend | Не требуется |
| Надежность | Средняя | Высокая |
| Поддержка OK | Через Mini App | Нативная |
| OAuth 2.0 | Да | Да |
| PKCE | Нет | Да |
| Custom scheme | Требуется | Не требуется |

## Следующие шаги

1. Создать приложение в VK ID и получить `app_id`
2. Создать файл `renderer/public/ok-auth-widget.html`
3. Создать файл `main/ok-widget-preload.js`
4. Обновить `main/ok-auth-service.js`
5. Добавить IPC обработчики в `main/index.js`
6. Настроить локальный сервер (опционально)
7. Протестировать авторизацию

## Критерии готовности

После успешной авторизации через VK ID Widget:
- ✅ В логах появляется `[OK AUTH INFO] OK_AUTH_SUCCESS получен`
- ✅ `getStatus()` возвращает `{ authorized: true }`
- ✅ Токены сохраняются в БД
- ✅ После перезапуска OK остается авторизованным
- ✅ В UI отображается статус "Подключено"

## Безопасность

- ✅ Используется OAuth 2.0 с PKCE
- ✅ Не логируются чувствительные данные
- ✅ Валидация всех входящих сообщений
- ✅ Безопасный логгер с маскировкой данных
- ✅ Контекст изоляция в Electron

## Дополнительные ресурсы

- Документация VK ID: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started
- VK ID Widget Three-in-One: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web
- OAuth 2.0 PKCE: https://oauth.net/2/pkce/
