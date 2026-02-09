# Руководство по настройке VK ID авторизации для Одноклассников

## Обзор

SMM Phoenix использует **VK ID Widget (Three-in-One)** для авторизации через Одноклассники согласно официальной документации VK.

**Документация VK:** https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web

---

## Архитектура

```
┌─────────────────────────────────────────────────────────────┐
│                    Electron App                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  OK Widget Auth Service (main/ok-widget-auth-service.js)│  │
│  └──────────────┬───────────────────────────────────────┘  │
│                 │                                            │
│                 ▼                                            │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  BrowserWindow с VK ID Widget                        │  │
│  │  (renderer/public/ok-auth-widget.html)              │  │
│  └──────────────┬───────────────────────────────────────┘  │
└─────────────────┼──────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│              VK ID Backend Server                           │
│  (main/vkid-backend-server.js)                              │
│                                                              │
│  POST /api/auth/vkid/exchange                               │
│  - Получает code и device_id от виджета                      │
│  - Обменивает code на токен через VK API                    │
│  - Возвращает access_token и user data                      │
└─────────────────────────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│                    VK API                                    │
│  https://api.vk.com/method/auth.exchangeSilentAuthToken     │
└─────────────────────────────────────────────────────────────┘
```

---

## Требования безопасности

| Требование | Статус | Описание |
|------------|--------|----------|
| OK только через VK ID | ✅ | Используется официальный VK ID Widget |
| Widget НЕ через file:// | ✅ | Загружается с backend сервера |
| Code → token ТОЛЬКО backend | ✅ | Обмен выполняется на сервере |
| Client Secret НЕ в Electron | ✅ | Хранится только в .env на сервере |
| Redirect_uri совпадает | ⚠️ | Требуется настройка |
| CSP / allowRunningInsecureContent | ✅ | Отключено для безопасности |

---

## Настройка VK ID приложения

### Шаг 1: Создание приложения VK ID

1. Перейдите на https://id.vk.com/about/business/go/
2. Войдите в свой аккаунт VK
3. Нажмите "Создать приложение"
4. Заполните данные приложения:
   - **Название:** SMM Phoenix
   - **Тип:** Веб-приложение
   - **Описание:** Десктопное приложение для автопостинга в социальные сети
5. После создания скопируйте **App ID**

### Шаг 2: Настройка Redirect URI

В настройках приложения VK ID добавьте Redirect URI:

**Для продакшена:**
```
https://crazytravelagent.ru/api/auth/vkid/callback
```

**Для локальной разработки:**
```
http://localhost:3001/api/auth/vkid/callback
```

⚠️ **ВАЖНО:** Redirect URI должен на 100% совпадать с настройкой в `.env` файле!

### Шаг 3: Получение Client Secret

1. В настройках приложения VK ID найдите **Client Secret**
2. Скопируйте его

⚠️ **ВАЖНО:** Client Secret должен храниться только на сервере и никогда не передаваться в клиент!

---

## Настройка .env файла

Обновите файл `.env` в корне проекта:

```env
# VK ID Configuration
VK_ID_APP_ID=54419061
VK_ID_CLIENT_SECRET=ВАШ_CLIENT_SECRET
VK_ID_REDIRECT_URI=https://crazytravelagent.ru/api/auth/vkid/callback

# VK ID Backend Server Configuration
VK_ID_BACKEND_PORT=3001
```

### Переменные окружения

| Переменная | Описание | Обязательна |
|------------|----------|-------------|
| `VK_ID_APP_ID` | ID приложения VK ID | ✅ Да |
| `VK_ID_CLIENT_SECRET` | Секретный ключ приложения | ✅ Да |
| `VK_ID_REDIRECT_URI` | URL для редиректа после авторизации | ✅ Да |
| `VK_ID_BACKEND_PORT` | Порт backend сервера | ❌ Нет (по умолчанию 3001) |

---

## Запуск приложения

### Шаг 1: Установка зависимостей

```bash
npm install
```

### Шаг 2: Запуск VK ID Backend Server

В отдельном терминале:

```bash
npm run start:vkid-backend
```

Ожидаемый вывод:
```
============================================================
🚀 VK ID Backend Server запущен
============================================================
📍 Порт: 3001
🔗 URL: http://localhost:3001
📄 Страница авторизации: http://localhost:3001/ok-auth
🔌 API Endpoint: http://localhost:3001/api/auth/vkid/exchange
💚 Health: http://localhost:3001/health
============================================================
```

### Шаг 3: Запуск Electron приложения

В другом терминале:

```bash
npm start
```

---

## Проверка работоспособности

### 1. Проверка backend сервера

```bash
curl http://localhost:3001/health
```

Ожидаемый ответ:
```json
{
  "status": "ok",
  "service": "vk-id-backend",
  "timestamp": "2026-02-01T13:20:00.000Z"
}
```

### 2. Проверка страницы авторизации

Откройте в браузере:
```
http://localhost:3001/ok-auth
```

Вы должны увидеть страницу авторизации с VK ID Widget.

### 3. Тест авторизации

1. В Electron приложении нажмите кнопку "Авторизоваться" для Одноклассников
2. Откроется модальное окно с VK ID Widget
3. Нажмите кнопку "Войти через Одноклассники"
4. После успешной авторизации токены будут сохранены в SQLite

---

## API Endpoints

### POST /api/auth/vkid/exchange

Обменивает код авторизации на токен доступа.

**Request:**
```json
{
  "code": "string",
  "device_id": "string",
  "provider": "ok"
}
```

**Response (Success):**
```json
{
  "access_token": "string",
  "user": {
    "id": "string",
    "first_name": "string",
    "last_name": "string",
    "email": "string"
  },
  "expires_in": 3600,
  "session_key": "string"
}
```

**Response (Error):**
```json
{
  "error": "Error message"
}
```

### GET /health

Проверка состояния сервера.

**Response:**
```json
{
  "status": "ok",
  "service": "vk-id-backend",
  "timestamp": "2026-02-01T13:20:00.000Z"
}
```

### GET /ok-auth

Страница авторизации с VK ID Widget.

---

## Структура файлов

```
smm-phoenix/
├── main/
│   ├── vkid-backend-server.js          # Backend сервер VK ID
│   ├── ok-widget-auth-service.js       # Сервис авторизации OK
│   └── ok-widget-preload.js            # Preload скрипт
├── renderer/
│   └── public/
│       └── ok-auth-widget.html         # Страница с VK ID Widget
├── .env                                # Переменные окружения
└── docs/
    └── VK_ID_SETUP_GUIDE.md            # Этот файл
```

---

## Устранение проблем

### Проблема: VK ID SDK не загружается

**Решение:**
- Проверьте подключение к интернету
- Убедитесь, что URL `https://unpkg.com/@vkid/sdk@3.0.0/dist-sdk/umd/index.js` доступен

### Проблема: Ошибка "VK_ID_APP_ID is not configured"

**Решение:**
- Установите реальный `VK_ID_APP_ID` в `.env` файле
- Перезапустите backend сервер

### Проблема: Ошибка "VK_ID_CLIENT_SECRET is not configured"

**Решение:**
- Установите `VK_ID_CLIENT_SECRET` в `.env` файле
- Получите его в настройках приложения VK ID
- Перезапустите backend сервер

### Проблема: Ошибка "VK_ID_REDIRECT_URI is not configured"

**Решение:**
- Установите `VK_ID_REDIRECT_URI` в `.env` файле
- Убедитесь, что он совпадает с настройками в VK ID приложении
- Перезапустите backend сервер

### Проблема: Ошибка "Invalid redirect_uri"

**Решение:**
- Убедитесь, что `VK_ID_REDIRECT_URI` в `.env` совпадает с настройками в VK ID приложении
- Проверьте, что нет лишних слешей или пробелов

### Проблема: Backend сервер не запускается

**Решение:**
- Убедитесь, что порт 3001 не занят другим приложением
- Измените `VK_ID_BACKEND_PORT` в `.env` на свободный порт

### Проблема: Авторизация не работает

**Решение:**
- Проверьте логи backend сервера
- Проверьте логи Electron приложения (DevTools)
- Убедитесь, что backend сервер запущен
- Проверьте, что `VK_ID_APP_ID`, `VK_ID_CLIENT_SECRET` и `VK_ID_REDIRECT_URI` настроены правильно

---

## Безопасность

### Защита чувствительных данных

- ✅ `VK_ID_CLIENT_SECRET` хранится только в `.env` на сервере
- ✅ `.env` добавлен в `.gitignore`
- ✅ `client_secret` не передаётся в клиент
- ✅ Обмен `code → token` выполняется только на backend

### Рекомендации

1. **Никогда не коммитьте** `.env` файл в репозиторий
2. **Используйте разные значения** для dev и prod окружений
3. **Регулярно обновляйте** `VK_ID_CLIENT_SECRET` для безопасности
4. **Используйте HTTPS** для продакшена

---

## Дополнительные ресурсы

- [VK ID Documentation](https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started)
- [VK ID Widget 3-in-1](https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web)
- [VK API Documentation](https://dev.vk.com/api/reference)

---

## Изменения

| Дата | Версия | Описание |
|------|--------|----------|
| 2026-02-01 | 1.0 | Первоначальная версия документации |

---

## Поддержка

Если у вас возникли вопросы или проблемы, пожалуйста:
1. Проверьте раздел "Устранение проблем"
2. Посмотрите логи backend сервера и Electron приложения
3. Обратитесь к официальной документации VK ID
