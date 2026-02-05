# OK Auth Backend Solution - Документация

## Обзор

Решение для авторизации Одноклассников через VK ID Widget с использованием backend сервера.

### Проблема

VK ID Widget не инициализируется в Electron renderer (file:// окружении), так как SDK VK ID требует HTTPS или localhost окружение.

### Решение

Размещение страницы с VK ID Widget на backend сервере и открытие её в BrowserWindow через `loadURL()`.

## Архитектура

```
┌─────────────────────────────────────────────────────────────────┐
│                         SMM Phoenix                              │
│                        (Electron App)                            │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  │ 1. Запуск авторизации
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                    ok-widget-auth-service.js                     │
│                    (Main Process)                                │
│                                                                  │
│  - Открывает BrowserWindow с URL backend сервера                │
│  - Ждет результат через IPC                                       │
│  - Сохраняет токены в БД                                         │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  │ 2. loadURL('http://localhost:3000/ok-auth')
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Backend Server (Express)                       │
│                   vk-mini-app-ok-auth/backend/                   │
│                                                                  │
│  Endpoints:                                                       │
│  - GET  /ok-auth              - HTML страница с VK ID Widget     │
│  - GET  /api/config/vkid      - Конфигурация VK ID              │
│  - POST /api/auth/ok/vkid-exchange - Обмен кода на токен        │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  │ 3. Отдает HTML страницу
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                ok-auth-widget.html                               │
│                (VK ID Widget + Three-in-One)                     │
│                                                                  │
│  - Загружает VK ID SDK с CDN                                     │
│  - Инициализирует VK ID Widget                                   │
│  - Отправляет результат авторизации в Electron                  │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  │ 4. Авторизация пользователя
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                      VK ID API                                   │
│                   (https://id.vk.com)                            │
│                                                                  │
│  - Авторизация через Одноклассники                              │
│  - Возвращает код авторизации                                    │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  │ 5. Обмен кода на токен
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│              POST /api/auth/ok/vkid-exchange                     │
│                                                                  │
│  - Обменивает код на токен через VK ID API                      │
│  - Получает информацию о пользователе                           │
│  - Возвращает результат в Electron                               │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  │ 6. Сохранение токенов
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                    База Данных (SQLite)                          │
│                                                                  │
│  - Сохраняет userId, accessToken, sessionSecret                 │
│  - Сохраняет firstName, lastName, email                         │
└─────────────────────────────────────────────────────────────────┘
```

## Установка и настройка

### 1. Настройка VK ID Application

1. Перейдите на https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started
2. Создайте приложение VK ID
3. Получите `Client ID` (App ID)
4. Настройте Redirect URI: `http://localhost:3000/ok-auth`

### 2. Настройка Backend сервера

```bash
cd vk-mini-app-ok-auth/backend

# Установите зависимости
npm install

# Создайте .env файл
cp .env.example .env

# Отредактируйте .env
nano .env
```

Добавьте следующие переменные в `.env`:

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# VK ID Configuration
VK_ID_APP_ID=YOUR_VK_ID_APP_ID

# OK OAuth Credentials (не требуются для VK ID Widget)
# OK_APP_ID=...
# OK_PUBLIC_KEY=...
# OK_SECRET_KEY=...
```

### 3. Запуск Backend сервера

```bash
cd vk-mini-app-ok-auth/backend

# Режим разработки
npm run dev

# Или обычный запуск
npm start
```

Сервер будет доступен по адресу: `http://localhost:3000`

### 4. Настройка SMM Phoenix

В файле `.env` в корне проекта добавьте:

```env
# OK Auth Backend Configuration
OK_AUTH_BACKEND_HOST=localhost
OK_AUTH_BACKEND_PORT=3000
```

## API Endpoints

### GET /ok-auth

Возвращает HTML страницу с VK ID Widget.

**Response:** HTML страница

### GET /api/config/vkid

Возвращает конфигурацию VK ID (App ID).

**Response:**
```json
{
  "success": true,
  "appId": "YOUR_VK_ID_APP_ID"
}
```

### POST /api/auth/ok/vkid-exchange

Обменивает код авторизации на токен через VK ID API.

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

## Поток авторизации

1. **Пользователь нажимает "Авторизовать OK"** в SMM Phoenix
2. **ok-widget-auth-service.js** открывает BrowserWindow с URL `http://localhost:3000/ok-auth`
3. **Backend сервер** отдает HTML страницу с VK ID Widget
4. **VK ID Widget** загружается и инициализируется
5. **Пользователь авторизуется** через Одноклассники
6. **VK ID Widget** получает код авторизации
7. **Frontend** отправляет код на `/api/auth/ok/vkid-exchange`
8. **Backend** обменивает код на токен через VK ID API
9. **Backend** получает информацию о пользователе
10. **Backend** возвращает результат в frontend
11. **Frontend** отправляет результат в Electron через `electronAPI.sendOKAuthResult()`
12. **ok-widget-auth-service.js** сохраняет токены в БД
13. **Renderer процесс** уведомляется об успешной авторизации

## Тестирование

### 1. Проверка Backend сервера

```bash
# Проверка health check
curl http://localhost:3000/health

# Проверка конфигурации VK ID
curl http://localhost:3000/api/config/vkid
```

### 2. Проверка страницы авторизации

Откройте в браузере: `http://localhost:3000/ok-auth`

### 3. Проверка авторизации в SMM Phoenix

1. Запустите SMM Phoenix
2. Перейдите в настройки авторизации OK
3. Нажмите "Авторизовать"
4. Должно открыться окно с VK ID Widget
5. Авторизуйтесь через Одноклассники
6. Проверьте, что токены сохранены в БД

## Устранение проблем

### Backend сервер не запускается

**Ошибка:** `Error: VK_ID_APP_ID is not configured`

**Решение:** Добавьте `VK_ID_APP_ID` в `.env` файл backend сервера.

### VK ID Widget не инициализируется

**Ошибка:** `VK ID SDK не загружен`

**Решение:** Проверьте подключение к интернету. VK ID SDK загружается с CDN.

### Авторизация не работает

**Ошибка:** `Ошибка обмена кода на токен`

**Решение:** 
1. Проверьте, что VK_ID_APP_ID правильный
2. Проверьте, что Redirect URI настроен правильно в VK ID приложении
3. Проверьте логи backend сервера

### Окно авторизации не открывается

**Ошибка:** `Ошибка загрузки страницы`

**Решение:**
1. Проверьте, что backend сервер запущен
2. Проверьте, что порт 3000 доступен
3. Проверьте переменные окружения `OK_AUTH_BACKEND_HOST` и `OK_AUTH_BACKEND_PORT`

## Безопасность

1. **VK_ID_APP_ID** хранится в `.env` файле и не коммитится в репозиторий
2. **Code Verifier** генерируется на клиенте для PKCE
3. **Access Token** хранится в зашифрованной БД
4. **Context Isolation** включена для безопасности Electron

## Структура файлов

```
smm-phoenix/
├── main/
│   ├── ok-widget-auth-service.js    # Сервис авторизации OK
│   └── ok-widget-preload.js         # Preload скрипт для окна авторизации
├── vk-mini-app-ok-auth/
│   ├── backend/
│   │   ├── server.js                # Backend сервер
│   │   ├── package.json
│   │   └── .env.example
│   ├── frontend/
│   │   └── ok-auth-widget.html      # HTML страница с VK ID Widget
│   └── .env.example
└── docs/
    └── OK_AUTH_BACKEND_SOLUTION.md  # Эта документация
```

## Дополнительные ресурсы

- [VK ID Documentation](https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started)
- [VK ID Widget Three-in-One](https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web)
- [Electron Security](https://www.electronjs.org/docs/latest/tutorial/security)
