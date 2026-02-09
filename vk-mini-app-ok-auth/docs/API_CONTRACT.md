# API Контракт VK Mini App для OK Авторизации

Этот документ описывает строгий формат сообщений, которые VK Mini App отправляет в SMM Phoenix при авторизации через Одноклассники.

## Обзор

Mini App использует `window.parent.postMessage()` для передачи результатов авторизации в родительское окно (SMM Phoenix). Deep link (custom scheme) используется только как fallback.

## Формат сообщений

### Успешная авторизация

При успешной авторизации Mini App отправляет следующее сообщение:

```json
{
  "type": "OK_AUTH_SUCCESS",
  "version": 1,
  "payload": {
    "provider": "ok",
    "userId": "string",
    "accessToken": "string",
    "sessionSecret": "string",
    "expiresAt": 1710000000
  }
}
```

**Поля:**
- `type` (string, обязательный): Тип сообщения, всегда `"OK_AUTH_SUCCESS"`
- `version` (number, обязательный): Версия формата, всегда `1`
- `payload` (object, обязательный): Данные авторизации
  - `provider` (string, обязательный): Провайдер авторизации, всегда `"ok"`
  - `userId` (string, обязательный): ID пользователя в Одноклассниках
  - `accessToken` (string, обязательный): Токен доступа к API
  - `sessionSecret` (string, обязательный): Секретный ключ сессии для подписи запросов
  - `expiresAt` (number, обязательный): Unix timestamp истечения токена

### Ошибка авторизации

При ошибке авторизации Mini App отправляет следующее сообщение:

```json
{
  "type": "OK_AUTH_ERROR",
  "version": 1,
  "error": {
    "code": "access_denied | oauth_failed | internal_error",
    "message": "string"
  }
}
```

**Поля:**
- `type` (string, обязательный): Тип сообщения, всегда `"OK_AUTH_ERROR"`
- `version` (number, обязательный): Версия формата, всегда `1`
- `error` (object, обязательный): Данные об ошибке
  - `code` (string, обязательный): Код ошибки (см. ниже)
  - `message` (string, обязательный): Человеко-читаемое описание ошибки

## Коды ошибок

| Код | Описание | Когда отправляется |
|-----|----------|-------------------|
| `access_denied` | Авторизация отменена пользователем | Пользователь отменил авторизацию или закрыл окно |
| `oauth_failed` | Ошибка OAuth авторизации | Ошибка при получении токена или недействительный токен |
| `internal_error` | Внутренняя ошибка приложения | Ошибка обработки данных или сетевая ошибка |

## Примеры использования

### JavaScript (SMM Phoenix - Renderer)

```javascript
// Слушаем сообщения от Mini App
window.addEventListener('message', (event) => {
  const { data } = event;
  
  // Проверяем тип сообщения
  if (!data || !data.type) {
    return;
  }
  
  // Обработка успешной авторизации
  if (data.type === 'OK_AUTH_SUCCESS' && data.version === 1) {
    const payload = data.payload;
    
    // Сохраняем токены
    saveOKAuthData({
      userId: payload.userId,
      accessToken: payload.accessToken,
      sessionSecret: payload.sessionSecret,
      expiresAt: payload.expiresAt
    });
    
    // Обновляем UI
    updateOKAuthStatus(true);
  }
  
  // Обработка ошибки авторизации
  if (data.type === 'OK_AUTH_ERROR' && data.version === 1) {
    const error = data.error;
    
    // Показываем ошибку пользователю
    showNotification('Ошибка авторизации OK', error.message);
    
    // Обновляем UI
    updateOKAuthStatus(false);
  }
});
```

### JavaScript (SMM Phoenix - Main Process)

```javascript
const { ipcMain } = require('electron');

// Обработка результата авторизации
ipcMain.on('ok-auth-result', (event, result) => {
  if (result.success) {
    const payload = result.data;
    
    // Сохраняем в базу данных
    databaseService.saveOKAuth({
      provider: 'ok',
      userId: payload.userId,
      accessToken: payload.accessToken,
      sessionSecret: payload.sessionSecret,
      expiresAt: payload.expiresAt,
      createdAt: Date.now()
    });
    
    // Уведомляем renderer
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('ok-auth-success', payload);
    }
  } else {
    // Обработка ошибки
    const error = result.error;
    
    // Уведомляем renderer
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('ok-auth-error', error);
    }
  }
});
```

## Валидация сообщений

SMM Phoenix должен валидировать полученные сообщения:

```javascript
function validateOKAuthMessage(message) {
  // Проверяем базовую структуру
  if (!message || typeof message !== 'object') {
    return false;
  }
  
  // Проверяем тип и версию
  if (!message.type || !message.version || message.version !== 1) {
    return false;
  }
  
  // Валидация успешной авторизации
  if (message.type === 'OK_AUTH_SUCCESS') {
    const payload = message.payload;
    return (
      payload &&
      payload.provider === 'ok' &&
      typeof payload.userId === 'string' &&
      typeof payload.accessToken === 'string' &&
      typeof payload.sessionSecret === 'string' &&
      typeof payload.expiresAt === 'number' &&
      payload.expiresAt > Date.now()
    );
  }
  
  // Валидация ошибки
  if (message.type === 'OK_AUTH_ERROR') {
    const error = message.error;
    const validCodes = ['access_denied', 'oauth_failed', 'internal_error'];
    return (
      error &&
      validCodes.includes(error.code) &&
      typeof error.message === 'string'
    );
  }
  
  return false;
}
```

## Обработка токенов

После получения успешного результата авторизации, SMM Phoenix должен:

1. Сохранить токены в безопасном хранилище (база данных)
2. Установить `authorized = true` для OK
3. Начать использовать OK API для публикаций

### Пример сохранения токенов

```javascript
async function saveOKAuthData(authData) {
  const db = getDatabase();
  
  await db.run(`
    INSERT OR REPLACE INTO ok_auth (
      user_id,
      access_token,
      session_secret,
      expires_at,
      created_at
    ) VALUES (?, ?, ?, ?, ?)
  `, [
    authData.userId,
    authData.accessToken,
    authData.sessionSecret,
    authData.expiresAt,
    Date.now()
  ]);
  
  // Обновляем статус авторизации
  await db.run(`
    UPDATE social_accounts
    SET authorized = 1
    WHERE provider = 'ok'
  `);
}
```

## Безопасность

- Используйте `window.parent.postMessage(message, '*')` для отправки сообщений
- Никогда не отправляйте токены через URL параметры
- Храните токены в зашифрованном виде
- Проверяйте срок действия токена перед использованием
- Используйте `sessionSecret` для подписи всех запросов к OK API

## Тестирование

Для тестирования интеграции можно использовать следующий код:

```javascript
// Симуляция успешной авторизации
const successMessage = {
  type: "OK_AUTH_SUCCESS",
  version: 1,
  payload: {
    provider: "ok",
    userId: "123456789",
    accessToken: "test_access_token",
    sessionSecret: "test_session_secret",
    expiresAt: Math.floor(Date.now() / 1000) + 3600
  }
};

window.postMessage(successMessage, '*');

// Симуляция ошибки авторизации
const errorMessage = {
  type: "OK_AUTH_ERROR",
  version: 1,
  error: {
    code: "access_denied",
    message: "Авторизация отменена пользователем"
  }
};

window.postMessage(errorMessage, '*');
```

## Поддержка

При возникновении проблем с интеграцией, проверьте:

1. Правильность формата сообщений
2. Валидацию сообщений в SMM Phoenix
3. Обработку ошибок
4. Сохранение токенов в базе данных
5. Обновление статуса авторизации в UI

## Изменения

- **Версия 1** - Первая версия API контракта
