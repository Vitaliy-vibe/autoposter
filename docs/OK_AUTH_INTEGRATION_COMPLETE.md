# OK OAuth Интеграция - Завершена

## Обзор

Интеграция OK OAuth через VK Mini App полностью реализована в SMM Phoenix (Electron).

## Что было сделано

### 1. Обновлён `main/ok-auth-service.js`

- Полностью переписан для работы с VK Mini App вместо VK ID
- Добавлен метод `openAuthWindow()` для открытия окна авторизации
- Добавлен метод `handleAuthResult()` для обработки postMessage от Mini App
- Добавлен метод `saveAuthData()` для сохранения токенов в БД
- Обновлена валидация сообщений согласно API контракту
- Обновлён метод `getStatus()` для проверки userId, accessToken и sessionSecret

**URL VK Mini App:** `https://vk.com/app51674184`

### 2. Создан `main/ok-auth-preload.js`

- Preload скрипт для окна авторизации OK
- Перехватывает postMessage от VK Mini App
- Валидирует сообщения согласно API контракту
- Отправляет результат авторизации в main process через IPC

### 3. Обновлён `main/index.js`

- Добавлен обработчик `ipcMain.on('ok-auth-result')` для получения результата авторизации
- Добавлен обработчик `ipcMain.on('ok-auth-preload-ready')` для подтверждения загрузки preload

### 4. Обновлён `main/database-service.js`

- Добавлено поле `sessionSecret` в таблицу `tokens`
- Обновлён метод `saveToken()` для сохранения sessionSecret
- Обновлён метод `getToken()` для возврата sessionSecret
- Изменён тип данных `expiresAt` и `createdAt` на INTEGER (Unix timestamp)

## API Контракт

Единый источник истины: `vk-mini-app-ok-auth/docs/API_CONTRACT.md`

### Формат сообщений

#### Успешная авторизация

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

#### Ошибка авторизации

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

## Поток авторизации

1. Пользователь нажимает "Подключить OK" в UI
2. Renderer вызывает `window.electronAPI.ok.authStart()`
3. Main process вызывает `okAuthService.startAuth()`
4. Открывается модальное окно с VK Mini App
5. Пользователь проходит OAuth в Mini App
6. Mini App отправляет результат через `window.parent.postMessage()`
7. Preload скрипт перехватывает сообщение и валидирует его
8. Preload отправляет результат в main process через IPC
9. Main process обрабатывает результат и сохраняет токены в БД
10. UI обновляется для отображения статуса авторизации

## Структура токенов в БД

```sql
CREATE TABLE IF NOT EXISTS tokens (
  platform TEXT PRIMARY KEY,
  accessToken TEXT NOT NULL,
  refreshToken TEXT,
  sessionSecret TEXT,
  expiresAt INTEGER,
  userId TEXT,
  createdAt INTEGER,
  firstName TEXT,
  lastName TEXT,
  provider TEXT
)
```

## Проверка авторизации

OK считается авторизованным, если:
- `userId` не null
- `accessToken` не null
- `sessionSecret` не null

## Логирование

Все операции авторизации OK логируются с префиксом `[OK AUTH INFO]`, `[OK AUTH ERROR]` или `[OK AUTH WARN]`.

## Тестирование

### Ручное тестирование

1. Запустите приложение
2. Перейдите на экран "Соцсети"
3. Нажмите "Подключить OK"
4. Откроется окно VK Mini App
5. Пройдите авторизацию OK
6. Mini App закроется
7. В логах должно появиться:
   ```
   [OK AUTH INFO] OK_AUTH_SUCCESS получен
   [OK AUTH INFO] Токены OK сохранены успешно
   ```
8. В UI OK должен отображаться как "Подключено"
9. Перезапустите приложение → OK всё ещё авторизован

### Тестирование ошибок

1. Нажмите "Подключить OK"
2. В Mini App отмените авторизацию
3. В логах должно появиться:
   ```
   [OK AUTH WARN] OK_AUTH_ERROR получен
   ```
4. OK должен остаться "Не подключено"

## Известные ограничения

- OK API недоступен для прямого использования
- Публикация в OK доступна только через VK Mini App
- Группы OK не загружаются (API недоступен)

## Следующие шаги

1. Тестирование интеграции
2. Обработка edge cases (например, истечение токена)
3. Добавление автоматического обновления токенов (если поддерживается)
4. Интеграция с публикацией через VK Mini App

## Файлы, изменённые в рамках интеграции

- `main/ok-auth-service.js` - полностью переписан
- `main/ok-auth-preload.js` - создан
- `main/index.js` - добавлены IPC обработчики
- `main/database-service.js` - обновлена схема и методы

## Документация

- API Контракт: `vk-mini-app-ok-auth/docs/API_CONTRACT.md`
- Интеграция: `vk-mini-app-ok-auth/docs/SMM_PHOENIX_INTEGRATION.md`
- Mini App: `vk-mini-app-ok-auth/README.md`
