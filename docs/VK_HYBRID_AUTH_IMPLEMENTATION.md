# Реализация гибридной авторизации VK

**Дата:** 2026-02-24  
**Статус:** ✅ **ВЫПОЛНЕНО**

---

## Резюме

Реализован **гибридный подход** к авторизации VK для приложения SMM Phoenix (Electron + React):

- **VK Mini App:** Используется VK Bridge (`VKWebAppGetAuthToken`)
- **Electron Desktop:** Используется OAuth 2.0 Implicit Flow (custom protocol `smmphoenix://`)

---

## 🔧 Изменения

### 1. Обновлён `renderer/src/utils/vkBridge.js`

**Добавленные методы:**

```javascript
// Получение токена через VK Bridge
export async function getVkAccessToken(scope = 'email,offline')

// Получение информации о пользователе
export async function getVkUserInfo()

// Проверка авторизации
export async function isVkUserAuthorized()

// Выход из VK
export async function logoutVk()
```

**Пример использования:**

```javascript
import { getVkAccessToken, getVkUserInfo } from './utils/vkBridge';

// Получение токена
const tokenData = await getVkAccessToken('email,offline');
// { accessToken, userId, firstName, lastName, photo }

// Получение информации о пользователе
const userInfo = await getVkUserInfo();
```

---

### 2. Обновлён `main/vk-auth-service.js`

**Добавленные методы:**

```javascript
// Гибридный метод авторизации
async startAuth(options = {}) {
  // 1. Токен от VK Bridge
  if (options.accessToken) {
    return this.authWithToken(options.accessToken, options.userId);
  }
  
  // 2. Pre-configured токен из .env
  if (VK_CONFIG.accessToken) {
    // ...
  }
  
  // 3. OAuth 2.0 для Desktop
  return this.startOAuth();
}

// Авторизация через токен VK Bridge
async authWithToken(accessToken, userId = null) {
  // Сохранение токена в БД
  // Получение информации о пользователе
}

// OAuth 2.0 Implicit Flow
async startOAuth() {
  // Открытие окна авторизации
  // Обработка redirect
}
```

---

### 3. Обновлён `main/preload.js`

**Добавленный IPC метод:**

```javascript
vk: {
  // Для VK Mini App (VK Bridge)
  authWithToken: (accessToken, userId) =>
    ipcRenderer.invoke('vk:auth:withToken', accessToken, userId),
  
  // Для Electron Desktop (OAuth)
  authStart: () =>
    ipcRenderer.invoke('vk:auth:start'),
  
  // Остальные методы...
}
```

---

### 4. Обновлён `main/index.js`

**Добавленные IPC handlers:**

```javascript
// VK Auth через VK Bridge (для VK Mini App)
ipcMain.handle('vk:auth:withToken', async (event, accessToken, userId) => {
  const result = await vkAuthService.authWithToken(accessToken, userId);
  return result;
});

// VK Auth через OAuth 2.0 (для Electron Desktop)
ipcMain.handle('vk:auth:start', async () => {
  const result = await vkAuthService.startAuth({ forceOAuth: true });
  return result;
});
```

---

### 5. Обновлена документация `PLATFORMS_ARCHITECTURE.md`

**Раздел 1.8 "Реализация в SMM Phoenix":**

Добавлено описание гибридного подхода с примерами кода:

```javascript
// Для VK Mini App (через VK Bridge)
const tokenData = await window.electronAPI.vk.authWithToken(accessToken, userId);

// Для Electron Desktop (OAuth 2.0)
await window.electronAPI.vk.authStart();
```

---

## 📊 Схема работы

### VK Mini App Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    React (Renderer)                             │
│  getVkAccessToken() → VK Bridge → { accessToken, userId }      │
│                           ↓                                     │
│  window.electronAPI.vk.authWithToken(token, userId)            │
└───────────────────────────┬─────────────────────────────────────┘
                            │ IPC
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│              Electron Main Process (Node.js)                    │
│  vkAuthService.authWithToken(accessToken, userId)          │
│         ↓                                                       │
│  Сохранение токена в SQLite                                     │
└─────────────────────────────────────────────────────────────────┘
```

### Electron Desktop Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    React (Renderer)                             │
│  window.electronAPI.vk.authStart()                             │
└───────────────────────────┬─────────────────────────────────────┘
                            │ IPC
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│              Electron Main Process (Node.js)                    │
│  vkAuthService.startAuth({ forceOAuth: true })             │
│         ↓                                                       │
│  Открытие BrowserWindow с VK OAuth                              │
│         ↓                                                       │
│  Redirect на smmphoenix://auth#access_token=...                 │
│         ↓                                                       │
│  Извлечение токена из URL                                       │
│         ↓                                                       │
│  Сохранение токена в SQLite                                     │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🎯 Сценарии использования

### Сценарий 1: VK Mini App

1. Приложение запускается в VK Mini App (iframe)
2. Вызывается `initVkApp()` → `VKWebAppInit`
3. Пользователь нажимает "Подключить VK"
4. Вызывается `getVkAccessToken('email,offline')` → `VKWebAppGetAuthToken`
5. Полученный токен отправляется в main process через `vk.authWithToken()`
6. Токен сохраняется в БД

### Сценарий 2: Electron Desktop

1. Приложение запускается как Electron Desktop
2. Пользователь нажимает "Подключить VK"
3. Вызывается `vk.authStart()` → открывается OAuth окно
4. Пользователь авторизуется на VK
5. Redirect на `smmphoenix://auth#access_token=...`
6. Токен извлекается и сохраняется в БД

---

## 📁 Изменённые файлы

| Файл | Изменения |
|------|-----------|
| `renderer/src/utils/vkBridge.js` | ✅ Обновлены методы авторизации |
| `main/vk-auth-service.js` | ✅ Добавлен гибридный подход |
| `main/preload.js` | ✅ Добавлен `vk.authWithToken()` |
| `main/index.js` | ✅ Добавлен IPC handler `vk:auth:withToken` |
| `PLATFORMS_ARCHITECTURE.md` | ✅ Обновлена документация |

---

## ✅ Тестирование

### Тест 1: VK Mini App

```javascript
// В renderer process
import { getVkAccessToken } from './utils/vkBridge';

try {
  const tokenData = await getVkAccessToken('email,offline');
  console.log('Токен получен:', tokenData);
  
  const result = await window.electronAPI.vk.authWithToken(
    tokenData.accessToken,
    tokenData.userId
  );
  
  console.log('Авторизация успешна:', result);
} catch (error) {
  console.error('Ошибка авторизации:', error);
}
```

### Тест 2: Electron Desktop

```javascript
// В renderer process
try {
  const result = await window.electronAPI.vk.authStart();
  console.log('Авторизация успешна:', result);
} catch (error) {
  console.error('Ошибка авторизации:', error);
}
```

---

## 🔒 Безопасность

### VK Bridge

- ✅ Токен получается через защищённый VK Bridge
- ✅ Токен передаётся в main process через IPC
- ✅ Токен шифруется перед сохранением в БД (AES-256-GCM)

### OAuth 2.0

- ✅ Используется custom protocol `smmphoenix://`
- ✅ Токен не передаётся через сеть
- ✅ Токен шифруется перед сохранением в БД

---

## 📚 Ссылки

- [VK Bridge Documentation](https://dev.vk.com/bridge/overview)
- [VK OAuth 2.0](https://dev.vk.com/api/access-token/implicit-flow-user)
- [VKWebAppGetAuthToken](https://dev.vk.com/bridge/vkwebappgetauthtoken)

---

**Реализация завершена:** 2026-02-24  
**Версия:** 1.0
