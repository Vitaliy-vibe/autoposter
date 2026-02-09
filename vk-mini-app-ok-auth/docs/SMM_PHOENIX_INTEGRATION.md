# Интеграция VK Mini App с SMM Phoenix

Этот документ описывает, как интегрировать VK Mini App для авторизации OK с desktop-приложением SMM Phoenix.

## Обзор

Mini App возвращает результат авторизации двумя способами:
1. **postMessage** (основной способ)
2. **Custom Scheme Redirect** (fallback)

## Формат сообщений

### Успешная авторизация

При успешной авторизации Mini App отправляет следующее сообщение:

```json
{
  "type": "OK_AUTH_SUCCESS",
  "version": 1,
  "payload": {
    "provider": "ok",
    "userId": "...",
    "accessToken": "...",
    "sessionSecret": "...",
    "expiresAt": 1710000000
  }
}
```

### Ошибка авторизации

При ошибке авторизации Mini App отправляет следующее сообщение:

```json
{
  "type": "OK_AUTH_ERROR",
  "version": 1,
  "error": {
    "code": "access_denied | oauth_failed | internal_error",
    "message": "..."
  }
}
```

**Коды ошибок:**
- `access_denied` - авторизация отменена пользователем
- `oauth_failed` - ошибка OAuth авторизации
- `internal_error` - внутренняя ошибка приложения

## Способ 1: postMessage (Основной способ)

### В Main Process (main/index.js)

```javascript
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

// Создаём окно для авторизации
function createAuthWindow() {
  const authWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'auth-preload.js')
    }
  });

  // Открываем VK Mini App
  authWindow.loadURL('https://vk.com/app123456');

  return authWindow;
}

// IPC handler для запуска авторизации
ipcMain.handle('start-ok-auth', async () => {
  const authWindow = createAuthWindow();
  
  return new Promise((resolve, reject) => {
    // Таймаут на 5 минут
    const timeout = setTimeout(() => {
      authWindow.close();
      reject(new Error('Auth timeout'));
    }, 5 * 60 * 1000);

    // Обработка закрытия окна
    authWindow.on('closed', () => {
      clearTimeout(timeout);
      reject(new Error('Auth cancelled'));
    });
  });
});
```

### В Auth Preload (main/auth-preload.js)

```javascript
const { contextBridge, ipcRenderer } = require('electron');

// Слушаем postMessage от Mini App
window.addEventListener('message', (event) => {
  const { data } = event;
  
  // Проверяем тип сообщения
  if (!data || !data.type) {
    return;
  }
  
  // Обработка успешной авторизации
  if (data.type === 'OK_AUTH_SUCCESS' && data.version === 1) {
    console.log('Received OK auth success:', data);
    
    // Извлекаем payload
    const payload = data.payload;
    
    // Отправляем в main process
    ipcRenderer.send('ok-auth-result', {
      success: true,
      data: payload
    });
    
    // Закрываем окно авторизации
    if (event.source === window) {
      window.close();
    }
  }
  
  // Обработка ошибки авторизации
  if (data.type === 'OK_AUTH_ERROR' && data.version === 1) {
    console.log('Received OK auth error:', data);
    
    // Отправляем ошибку в main process
    ipcRenderer.send('ok-auth-result', {
      success: false,
      error: data.error
    });
    
    // Закрываем окно авторизации
    if (event.source === window) {
      window.close();
    }
  }
});

// Экспортируем API для renderer
contextBridge.exposeInMainWorld('electronAPI', {
  startOKAuth: () => ipcRenderer.invoke('start-ok-auth')
});
```

### В Main Process (продолжение)

```javascript
// Обработка результата авторизации
ipcMain.on('ok-auth-result', (event, result) => {
  console.log('OK Auth Result received:', result);
  
  if (result.success) {
    // Сохраняем токены в базе данных
    const authData = {
      provider: 'ok',
      userId: result.data.userId,
      accessToken: result.data.accessToken,
      sessionSecret: result.data.sessionSecret,
      expiresAt: result.data.expiresAt,
      createdAt: Date.now()
    };
    
    // Сохраняем в базу данных
    databaseService.saveOKAuth(authData);
    
    // Уведомляем renderer об успешной авторизации
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('ok-auth-success', authData);
    }
  } else {
    // Обработка ошибки авторизации
    console.error('OK Auth Error:', result.error);
    
    // Уведомляем renderer об ошибке
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('ok-auth-error', result.error);
    }
  }
});
```

### В Renderer Process

```javascript
// Запуск авторизации OK
async function startOKAuth() {
  try {
    await window.electronAPI.startOKAuth();
    console.log('OK Auth started');
  } catch (error) {
    console.error('OK Auth error:', error);
  }
}

// Слушаем результат авторизации
window.electronAPI.onOKAuthSuccess((authData) => {
  console.log('OK Auth successful:', authData);
  // Обновляем UI
  updateOKAuthStatus(true);
});
```

## Способ 2: Custom Scheme Redirect

### В Main Process (main/index.js)

```javascript
const { app, protocol } = require('electron');

// Регистрируем custom scheme
app.whenReady().then(() => {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'smmphoenix',
      privileges: {
        secure: true,
        standard: true,
        supportFetchAPI: true,
        corsEnabled: true
      }
    }
  ]);
});

// Обработка открытия URL
app.on('open-url', (event, url) => {
  event.preventDefault();
  
  if (url.startsWith('smmphoenix://ok-auth')) {
    handleOKAuthCallback(url);
  }
});

// Обработка callback авторизации
function handleOKAuthCallback(url) {
  try {
    const urlObj = new URL(url);
    const payload = urlObj.searchParams.get('payload');
    
    if (!payload) {
      throw new Error('No payload in callback');
    }
    
    const result = JSON.parse(atob(payload));
    
    console.log('OK Auth Result:', result);
    
    // Сохраняем токены
    const authData = {
      provider: 'ok',
      userId: result.userId,
      accessToken: result.accessToken,
      sessionSecret: result.sessionSecret,
      expiresAt: result.expiresAt,
      createdAt: Date.now()
    };
    
    databaseService.saveOKAuth(authData);
    
    // Уведомляем renderer
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('ok-auth-success', authData);
    }
    
  } catch (error) {
    console.error('Error handling OK auth callback:', error);
  }
}

// Для Windows
if (process.platform === 'win32') {
  const args = process.argv.slice(1);
  const url = args.find(arg => arg.startsWith('smmphoenix://'));
  if (url) {
    handleOKAuthCallback(url);
  }
}
```

### В Renderer Process

```javascript
// Открытие Mini App
function openOKAuthMiniApp() {
  const miniAppUrl = 'https://vk.com/app123456';
  window.open(miniAppUrl, '_blank');
}
```

## Использование токенов

### Подписание запросов к OK API

```javascript
const crypto = require('crypto');

function signRequest(params, sessionSecretKey) {
  // Сортируем параметры по ключу
  const sortedKeys = Object.keys(params).sort();
  
  // Формируем строку для подписи
  const signString = sortedKeys
    .map(key => `${key}=${params[key]}`)
    .join('');
  
  // Добавляем session_secret_key
  const signStringWithSecret = signString + sessionSecretKey;
  
  // Вычисляем MD5
  return crypto
    .createHash('md5')
    .update(signStringWithSecret)
    .digest('hex');
}

// Пример запроса к OK API
async function makeOKRequest(accessToken, sessionSecretKey) {
  const params = {
    application_key: process.env.OK_PUBLIC_KEY,
    method: 'users.getCurrentUser',
    format: 'json',
    access_token: accessToken
  };
  
  // Добавляем подпись
  params.sig = signRequest(params, sessionSecretKey);
  
  // Делаем запрос
  const response = await fetch('https://api.ok.ru/fb.do', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams(params)
  });
  
  return response.json();
}
```

### Публикация поста в OK

```javascript
async function publishPostToOK(postData, accessToken, sessionSecretKey) {
  const params = {
    application_key: process.env.OK_PUBLIC_KEY,
    method: 'mediatopic.post',
    format: 'json',
    access_token: accessToken,
    type: 'GROUP_THEME',
    gid: postData.groupId,
    attachment: JSON.stringify({
      media: [{
        type: 'text',
        text: postData.text
      }]
    })
  };
  
  params.sig = signRequest(params, sessionSecretKey);
  
  const response = await fetch('https://api.ok.ru/fb.do', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams(params)
  });
  
  return response.json();
}
```

## Проверка авторизации

```javascript
// Проверка валидности токена
async function checkOKAuth(authData) {
  if (!authData || !authData.accessToken) {
    return false;
  }
  
  // Проверяем срок действия
  if (authData.expiresAt && authData.expiresAt < Date.now()) {
    return false;
  }
  
  // Проверяем токен через API
  try {
    const params = {
      application_key: process.env.OK_PUBLIC_KEY,
      method: 'users.getCurrentUser',
      format: 'json',
      access_token: authData.accessToken
    };
    
    params.sig = signRequest(params, authData.sessionSecret);
    
    const response = await fetch('https://api.ok.ru/fb.do', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams(params)
    });
    
    const data = await response.json();
    return !!data.uid;
    
  } catch (error) {
    console.error('OK auth check error:', error);
    return false;
  }
}
```

## Обработка ошибок

```javascript
// Обработка ошибок авторизации
function handleOKAuthError(error) {
  const errorMessages = {
    'access_denied': 'Авторизация отменена пользователем',
    'oauth_failed': 'Ошибка авторизации в Одноклассниках',
    'internal_error': 'Внутренняя ошибка приложения'
  };
  
  const message = errorMessages[error.code] || error.message || 'Неизвестная ошибка';
  
  // Показываем уведомление пользователю
  showNotification('Ошибка авторизации OK', message);
  
  // Обновляем UI
  updateOKAuthStatus(false);
}
```

## Полный пример

```javascript
// main/ok-auth-integration.js
const { ipcMain, BrowserWindow } = require('electron');
const path = require('path');

class OKAuthIntegration {
  constructor(databaseService) {
    this.databaseService = databaseService;
    this.setupIPCHandlers();
  }
  
  setupIPCHandlers() {
    // Запуск авторизации
    ipcMain.handle('ok-auth:start', async () => {
      return this.startAuth();
    });
    
    // Проверка авторизации
    ipcMain.handle('ok-auth:check', async () => {
      return this.checkAuth();
    });
    
    // Выход из аккаунта
    ipcMain.handle('ok-auth:logout', async () => {
      return this.logout();
    });
    
    // Обработка результата авторизации
    ipcMain.on('ok-auth:result', (event, result) => {
      this.handleAuthResult(result);
    });
  }
  
  async startAuth() {
    const authWindow = new BrowserWindow({
      width: 800,
      height: 600,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'auth-preload.js')
      }
    });
    
    authWindow.loadURL('https://vk.com/app123456');
    
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        authWindow.close();
        reject(new Error('timeout'));
      }, 5 * 60 * 1000);
      
      authWindow.on('closed', () => {
        clearTimeout(timeout);
        reject(new Error('cancelled'));
      });
      
      // Результат обрабатывается через ipcMain.on('ok-auth:result')
    });
  }
  
  handleAuthResult(result) {
    if (result.success) {
      // Сохраняем токены
      const authData = {
        provider: 'ok',
        userId: result.data.userId,
        accessToken: result.data.accessToken,
        sessionSecret: result.data.sessionSecret,
        expiresAt: result.data.expiresAt,
        createdAt: Date.now()
      };
      
      this.databaseService.saveOKAuth(authData);
      
      // Уведомляем renderer
      const mainWindow = BrowserWindow.getAllWindows()[0];
      if (mainWindow) {
        mainWindow.webContents.send('ok-auth-success', authData);
      }
    } else {
      // Обработка ошибки
      console.error('OK Auth Error:', result.error);
      
      const mainWindow = BrowserWindow.getAllWindows()[0];
      if (mainWindow) {
        mainWindow.webContents.send('ok-auth-error', result.error);
      }
    }
  }
      });
      
      ipcMain.once('ok-auth:result', (event, result) => {
        clearTimeout(timeout);
        authWindow.close();
        resolve(result);
      });
    });
  }
  
  async checkAuth() {
    const authData = await this.databaseService.getOKAuth();
    if (!authData) {
      return false;
    }
    
    return this.validateToken(authData);
  }
  
  async logout() {
    await this.databaseService.deleteOKAuth();
    return true;
  }
  
  async validateToken(authData) {
    // Проверка срока действия
    if (authData.expiresAt < Date.now()) {
      return false;
    }
    
    // Проверка через API
    try {
      const params = {
        application_key: process.env.OK_PUBLIC_KEY,
        method: 'users.getCurrentUser',
        format: 'json',
        access_token: authData.accessToken
      };
      
      params.sig = this.signRequest(params, authData.sessionSecret);
      
      const response = await fetch('https://api.ok.ru/fb.do', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams(params)
      });
      
      const data = await response.json();
      return !!data.uid;
      
    } catch (error) {
      return false;
    }
  }
  
  signRequest(params, sessionSecretKey) {
    const crypto = require('crypto');
    const sortedKeys = Object.keys(params).sort();
    
    const signString = sortedKeys
      .map(key => `${key}=${params[key]}`)
      .join('');
    
    const signStringWithSecret = signString + sessionSecretKey;
    
    return crypto
      .createHash('md5')
      .update(signStringWithSecret)
      .digest('hex');
  }
}

module.exports = OKAuthIntegration;
```

## Инициализация в main/index.js

```javascript
const OKAuthIntegration = require('./ok-auth-integration');

// При запуске приложения
app.whenReady().then(() => {
  // ...
  
  // Инициализируем интеграцию OK
  const okAuth = new OKAuthIntegration(databaseService);
  
  // ...
});
```

## Резюме

1. **Используйте postMessage** для передачи результата авторизации (рекомендуется)
2. **Храните токены** в базе данных desktop-приложения
3. **Подписывайте запросы** к OK API с помощью `session_secret_key`
4. **Проверяйте срок действия** токенов
5. **Обрабатывайте ошибки** авторизации корректно
