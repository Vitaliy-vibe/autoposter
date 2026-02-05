# OK Auth Backend Solution - Отчет о реализации

## Дата реализации

2026-02-01

## Проблема

VK ID Widget не инициализируется в Electron renderer (file:// окружении), так как SDK VK ID требует HTTPS или localhost окружение для работы.

## Решение

Размещение страницы с VK ID Widget на backend сервере и открытие её в BrowserWindow через `loadURL()` вместо загрузки локального HTML файла.

## Реализованные изменения

### 1. Создана HTML страница с VK ID Widget

**Файл:** [`vk-mini-app-ok-auth/frontend/ok-auth-widget.html`](../vk-mini-app-ok-auth/frontend/ok-auth-widget.html)

- Использует официальный VK ID SDK с CDN
- Инициализирует VK ID Widget с поддержкой Одноклассников
- Реализует PKCE для безопасной авторизации
- Отправляет результат авторизации в Electron через `electronAPI.sendOKAuthResult()`

### 2. Обновлен backend сервер

**Файл:** [`vk-mini-app-ok-auth/backend/server.js`](../vk-mini-app-ok-auth/backend/server.js)

Добавлены новые endpoints:

- **GET /ok-auth** - HTML страница с VK ID Widget
- **GET /api/config/vkid** - Конфигурация VK ID (App ID)
- **POST /api/auth/ok/vkid-exchange** - Обмен кода авторизации на токен через VK ID API

### 3. Обновлен сервис авторизации OK

**Файл:** [`main/ok-widget-auth-service.js`](../main/ok-widget-auth-service.js)

Изменения:

- Удален локальный HTTP сервер (`startLocalServer`, `stopLocalServer`)
- Добавлена функция `getBackendAuthUrl()` для получения URL backend сервера
- Обновлен метод `startAuth()` для загрузки страницы с backend сервера
- Метод `openAuthWindow()` теперь использует `loadURL()` вместо `loadFile()`

### 4. Обновлен preload скрипт

**Файл:** [`main/ok-widget-preload.js`](../main/ok-widget-preload.js)

- Скрипт не требует изменений, так как он просто предоставляет API для связи
- Корректно работает с новой страницей авторизации

### 5. Создан скрипт запуска backend сервера

**Файл:** [`scripts/start-ok-auth-backend.js`](../scripts/start-ok-auth-backend.js)

- Проверяет наличие .env файла
- Автоматически устанавливает зависимости при необходимости
- Запускает backend сервер с правильными переменными окружения
- Обрабатывает сигналы завершения (SIGINT, SIGTERM)

### 6. Обновлен package.json

**Файл:** [`package.json`](../package.json)

Добавлен новый npm скрипт:

```json
"start:ok-auth-backend": "node scripts/start-ok-auth-backend.js"
```

### 7. Обновлены файлы конфигурации

**Файл:** [`.env`](../.env)

Добавлены новые переменные окружения:

```env
# VK ID Configuration
VK_ID_APP_ID=YOUR_VK_ID_APP_ID

# OK Auth Backend Configuration
OK_AUTH_BACKEND_HOST=localhost
OK_AUTH_BACKEND_PORT=3000
```

**Файл:** [`vk-mini-app-ok-auth/.env.example`](../vk-mini-app-ok-auth/.env.example)

Добавлена переменная `VK_ID_APP_ID`.

### 8. Создана документация

**Файлы:**

- [`docs/OK_AUTH_BACKEND_SOLUTION.md`](OK_AUTH_BACKEND_SOLUTION.md) - Полная документация
- [`docs/OK_AUTH_QUICKSTART.md`](OK_AUTH_QUICKSTART.md) - Быстрый старт

## Архитектура решения

```
SMM Phoenix (Electron)
    ↓
ok-widget-auth-service.js
    ↓ loadURL('http://localhost:3000/ok-auth')
Backend Server (Express)
    ↓ HTML страница
ok-auth-widget.html
    ↓ VK ID SDK
VK ID API (id.vk.com)
    ↓ Обмен кода на токен
Backend Server (POST /api/auth/ok/vkid-exchange)
    ↓ Результат авторизации
ok-widget-auth-service.js
    ↓ Сохранение токенов
База Данных (SQLite)
```

## Преимущества решения

1. **Соответствие требованиям VK ID** - SDK работает в localhost окружении
2. **Безопасность** - PKCE для защиты от перехвата кода авторизации
3. **Модульность** - Backend сервер может быть запущен отдельно
4. **Масштабируемость** - Легко добавить поддержку других провайдеров
5. **Простота использования** - Один npm скрипт для запуска backend сервера

## Требования для работы

1. **VK ID App ID** - Получить на https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started
2. **Backend сервер** - Должен быть запущен на порту 3000 (или настроен другой порт)
3. **Подключение к интернету** - VK ID SDK загружается с CDN

## Инструкция по запуску

### 1. Настройка VK ID

```bash
cd vk-mini-app-ok-auth/backend
cp .env.example .env
nano .env
```

Добавьте `VK_ID_APP_ID=ВАШ_APP_ID`

### 2. Запуск backend сервера

```bash
npm run start:ok-auth-backend
```

### 3. Запуск SMM Phoenix

```bash
npm start
```

### 4. Авторизация

1. Перейдите в настройки авторизации OK
2. Нажмите "Авторизовать"
3. Авторизуйтесь через Одноклассники

## API Endpoints

### GET /ok-auth

Возвращает HTML страницу с VK ID Widget.

### GET /api/config/vkid

Возвращает конфигурацию VK ID.

**Response:**
```json
{
  "success": true,
  "appId": "YOUR_VK_ID_APP_ID"
}
```

### POST /api/auth/ok/vkid-exchange

Обменивает код авторизации на токен.

**Request:**
```json
{
  "code": "authorization_code",
  "state": "state_string",
  "codeVerifier": "code_verifier_string",
  "redirectUrl": "http://localhost:3000/ok-auth"
}
```

**Response:**
```json
{
  "success": true,
  "provider": "ok",
  "userId": "123456789",
  "accessToken": "access_token_string",
  "sessionSecret": "",
  "expiresAt": 1738369200,
  "firstName": "Иван",
  "lastName": "Иванов",
  "email": "email@example.com"
}
```

## Тестирование

### Проверка backend сервера

```bash
# Health check
curl http://localhost:3000/health

# Проверка конфигурации VK ID
curl http://localhost:3000/api/config/vkid
```

### Проверка страницы авторизации

Откройте в браузере: `http://localhost:3000/ok-auth`

### Проверка авторизации в SMM Phoenix

1. Запустите SMM Phoenix
2. Перейдите в настройки авторизации OK
3. Нажмите "Авторизовать"
4. Авторизуйтесь через Одноклассники
5. Проверьте, что токены сохранены в БД

## Устранение проблем

### Backend сервер не запускается

**Ошибка:** `.env файл не найден`

**Решение:**
```bash
cd vk-mini-app-ok-auth/backend
cp .env.example .env
nano .env  # Добавьте VK_ID_APP_ID
```

### VK ID Widget не загружается

**Ошибка:** `VK ID SDK не загружен`

**Решение:** Проверьте подключение к интернету.

### Авторизация не работает

**Ошибка:** `Ошибка обмена кода на токен`

**Решение:**
1. Проверьте, что VK_ID_APP_ID правильный
2. Проверьте логи backend сервера
3. Убедитесь, что backend сервер запущен

## Будущие улучшения

1. **Автоматический запуск backend сервера** - Интеграция с основным процессом Electron
2. **Health check** - Автоматическая проверка доступности backend сервера
3. **Retry логика** - Повторные попытки при ошибках сети
4. **Логирование** - Улучшенное логирование для отладки
5. **UI улучшения** - Индикаторы загрузки и статуса

## Заключение

Реализовано решение для авторизации Одноклассников через VK ID Widget с использованием backend сервера. Решение соответствует требованиям VK ID SDK и обеспечивает безопасную авторизацию через PKCE.

## Связанные документы

- [Полная документация](OK_AUTH_BACKEND_SOLUTION.md)
- [Быстрый старт](OK_AUTH_QUICKSTART.md)
- [VK ID Documentation](https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started)
