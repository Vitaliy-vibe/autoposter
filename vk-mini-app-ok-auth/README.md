# VK Mini App - OAuth мост для Одноклассников (OK)

**Проект:** SMM Phoenix
**Версия:** 1.0.0
**Роль:** Auth Bridge (единственный легальный способ авторизации OK)
**Статус модерации:** Готово к подаче ✅

## 📋 Описание

VK Mini App, которая служит OAuth-посредником для авторизации пользователей в социальной сети "Одноклассники" (OK). Приложение получает `OK_ACCESS_TOKEN` и `OK_SESSION_SECRET_KEY` и передаёт их обратно в desktop-приложение SMM Phoenix.

### ✅ Интеграция VK Bridge

Приложение полностью интегрировано с VK Bridge для прохождения модерации:

- ✅ Подключена библиотека VK Bridge
- ✅ Событие `VKWebAppInit` вызывается при запуске
- ✅ Поддержка тем VK Mini Apps (светлая/темная)
- ✅ Адаптивный размер окна
- ✅ Обработка событий VK Bridge
- ✅ Fallback механизмы для работы без VK Bridge

**Подробности:** [`docs/VK_BRIDGE_INTEGRATION.md`](docs/VK_BRIDGE_INTEGRATION.md)

## ⚠️ Важно

- Mini App используется **исключительно как OAuth-посредник**
- **НЕ публикует контент**
- **НЕ хранит токены долгосрочно**
- `OK_SECRET_KEY` используется **ТОЛЬКО** на backend и **НИКОГДА** не передаётся в клиент

## 🏗️ Архитектура

```
SMM Phoenix (Electron)
    ↓ открыть URL
VK Mini App (Frontend)
    ↓ OAuth запрос
Mini App Backend
    ↓ OK API
VK Mini App (Callback)
    ↓ postMessage / redirect
SMM Phoenix (Main process)
```

## 📁 Структура проекта

```
vk-mini-app-ok-auth/
├── backend/                 # Backend часть (Node.js)
│   ├── server.js          # Express сервер
│   ├── package.json       # Зависимости backend
│   ├── .env.example       # Пример переменных окружения
│   └── .gitignore         # Git ignore для backend
├── frontend/              # Frontend часть (статический HTML/CSS/JS)
│   ├── index.html         # Главная страница
│   ├── style.css          # Стили
│   └── app.js             # Frontend логика
├── config/                # Конфигурационные файлы
│   └── manifest.json      # VK Mini App manifest
├── package.json           # Главный package.json
├── .gitignore            # Git ignore
└── README.md             # Этот файл
```

## 🚀 Установка и запуск

### 1. Клонирование и установка зависимостей

```bash
# Перейдите в директорию проекта
cd vk-mini-app-ok-auth

# Установите зависимости backend
npm run install:backend
```

### 2. Настройка переменных окружения

Скопируйте файл `.env.example` в `.env` и заполните его своими данными:

```bash
cd backend
cp .env.example .env
```

Отредактируйте `.env` файл:

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# CORS Configuration
ALLOWED_ORIGINS=https://vk.com,https://*.vk.com

# OK OAuth Credentials
OK_APP_ID=512********8
OK_PUBLIC_KEY=CJF********ABA
OK_SECRET_KEY=BEDC******D5360F
```

### 3. Получение OK OAuth Credentials

1. Перейдите на [https://apiok.ru/dev/applications](https://apiok.ru/dev/applications)
2. Создайте новое приложение или используйте существующее
3. Скопируйте:
   - `Application ID` → `OK_APP_ID`
   - `Public Key` → `OK_PUBLIC_KEY`
   - `Secret Key` → `OK_SECRET_KEY`

### 4. Настройка Redirect URI

В настройках приложения на apiok.ru добавьте Redirect URI:

```
https://ваш-домен.ru/api/auth/ok/callback
```

Для локальной разработки:

```
http://localhost:3000/api/auth/ok/callback
```

### 5. Запуск сервера

**Режим разработки:**

```bash
npm run dev
```

**Продакшн режим:**

```bash
npm start
```

Сервер будет доступен по адресу: `http://localhost:3000`

## 🌐 Деплой на VK Mini Apps

### 1. Подготовка к деплою

Убедитесь, что:
- Backend сервер доступен по HTTPS
- Redirect URI в настройках OK приложения соответствует домену деплоя
- CORS настроен правильно
- ✅ VK Bridge интегрирован (см. [`docs/VK_BRIDGE_INTEGRATION.md`](docs/VK_BRIDGE_INTEGRATION.md))

### 2. Создание VK Mini App

1. Перейдите в [VK Mini Apps](https://vk.com/dev/mini_apps)
2. Создайте новое приложение
3. В настройках укажите URL вашего backend сервера
4. Используйте `manifest.json` из директории `config/`

### 3. Получение URL Mini App

После создания приложения вы получите URL вида:

```
https://vk.com/app123456
```

### 4. Подача на модерацию

**Важно:** Перед подачей на модерацию убедитесь, что VK Bridge интегрирован корректно.

📖 **Руководство по модерации VK Mini App:** [`VK_MINI_APP_MODERATION_GUIDE.md`](VK_MINI_APP_MODERATION_GUIDE.md)

✅ **Чек-лист проверки:** [`PRE_MODERATION_CHECKLIST.md`](PRE_MODERATION_CHECKLIST.md)

**Ключевые требования для модерации:**
- ✅ Подключена библиотека `@vkontakte/vk-bridge`
- ✅ Событие `VKWebAppInit` вызывается при запуске
- ✅ Приложение корректно загружается в VK Mini Apps
- ✅ Нет ошибок в консоли браузера
- ✅ Поддерживаются светлая и темная темы
- ✅ Подписка на bridge events для отладки

## 📡 Интеграция с SMM Phoenix

### Открытие Mini App из Electron

```javascript
const { shell } = require('electron');

// Открываем VK Mini App
shell.openExternal('https://vk.com/app123456');
```

### Получение результата авторизации

Mini App возвращает результат двумя способами:
1. **postMessage** (основной способ)
2. **Custom Scheme Redirect** (fallback)

> ⚠️ **Важно:** Mini App использует строгий формат сообщений. Подробности см. в [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md).

#### Вариант A: postMessage (основной способ)

```javascript
// В Electron renderer process
window.addEventListener('message', (event) => {
  const { data } = event;
  
  // Обработка успешной авторизации
  if (data && data.type === 'OK_AUTH_SUCCESS' && data.version === 1) {
    const payload = data.payload;
    console.log('OK Auth Result:', payload);
    // {
    //   provider: 'ok',
    //   userId: 'string',
    //   accessToken: 'OK_ACCESS_TOKEN',
    //   sessionSecret: 'OK_SESSION_SECRET_KEY',
    //   expiresAt: 1710000000
    // }
  }
  
  // Обработка ошибки авторизации
  if (data && data.type === 'OK_AUTH_ERROR' && data.version === 1) {
    const error = data.error;
    console.log('OK Auth Error:', error);
    // {
    //   code: 'access_denied | oauth_failed | internal_error',
    //   message: '...'
    // }
  }
});
```

#### Вариант B: Custom Scheme Redirect (fallback)

```javascript
// В Electron main process
const { protocol } = require('electron');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'smmphoenix',
    privileges: {
      secure: true,
      standard: true
    }
  }
]);

// Обработка custom scheme
app.on('open-url', (event, url) => {
  if (url.startsWith('smmphoenix://ok-auth')) {
    const urlObj = new URL(url);
    const payload = JSON.parse(atob(urlObj.searchParams.get('payload')));
    console.log('OK Auth Result:', payload);
  }
});
```

### Документация по интеграции

Подробная документация по интеграции с SMM Phoenix доступна в:
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) - Полное описание API контракта
- [`docs/SMM_PHOENIX_INTEGRATION.md`](docs/SMM_PHOENIX_INTEGRATION.md) - Примеры интеграции

## 🔐 Безопасность

### Обязательные требования

| Требование | Статус |
|-----------|--------|
| OK_SECRET_KEY только на backend | ✅ |
| Нет хранения токенов > 1 сессии | ✅ |
| Нет логирования секретов | ✅ |
| HTTPS только | ✅ |
| CORS ограничен | ✅ |

### Рекомендации

1. **Используйте HTTPS** в продакшене
2. **Ограничьте CORS** только нужными доменами
3. **Не коммитьте** `.env` файл в репозиторий
4. **Не логируйте** `OK_SECRET_KEY` и токены пользователей
5. **Используйте** переменные окружения для всех секретов

## 🧪 Тестирование

### Тест-кейс 1: Успешная авторизация

1. Откройте Mini App
2. Нажмите "Разрешить доступ"
3. Авторизуйтесь в OK
4. Проверьте, что Mini App возвращает валидные токены

**Ожидаемый результат через postMessage:**
```json
{
  "type": "OK_AUTH_SUCCESS",
  "version": 1,
  "payload": {
    "provider": "ok",
    "userId": "string",
    "accessToken": "OK_ACCESS_TOKEN",
    "sessionSecret": "OK_SESSION_SECRET_KEY",
    "expiresAt": 1710000000
  }
}
```

### Тест-кейс 2: Отмена пользователем

1. Откройте Mini App
2. Нажмите "Разрешить доступ"
3. Отмените авторизацию в OK

**Ожидаемый результат через postMessage:**
```json
{
  "type": "OK_AUTH_ERROR",
  "version": 1,
  "error": {
    "code": "access_denied",
    "message": "Авторизация отменена пользователем"
  }
}
```

### Тест-кейс 3: Ошибка OK API

1. Откройте Mini App
2. Нажмите "Разрешить доступ"
3. Симулируйте ошибку API

**Ожидаемый результат через postMessage:**
```json
{
  "type": "OK_AUTH_ERROR",
  "version": 1,
  "error": {
    "code": "oauth_failed",
    "message": "Ошибка авторизации в Одноклассниках"
  }
}
```

## 🔧 API Endpoints

### GET /health

Health check endpoint.

**Response:**
```json
{
  "status": "ok",
  "timestamp": 1234567890
}
```

### GET /api/auth/ok/url

Получает URL для авторизации в OK.

**Response:**
```json
{
  "success": true,
  "authUrl": "https://connect.ok.ru/oauth/authorize?...",
  "state": "random_string"
}
```

### GET /api/auth/ok/callback

OAuth callback endpoint от OK.

**Query params:**
- `code` (string) - Authorization code
- `state` (string) - State parameter
- `error` (string) - Error code (если есть)

**Response:** Redirect на frontend с результатом

### POST /api/auth/ok/verify

Проверяет валидность токена.

**Request body:**
```json
{
  "accessToken": "OK_ACCESS_TOKEN"
}
```

**Response:**
```json
{
  "success": true,
  "valid": true,
  "data": {...}
}
```

## 🐛 Troubleshooting

### Ошибка "Не удалось получить URL авторизации"

**Причина:** Backend недоступен или ошибка в конфигурации

**Решение:**
1. Проверьте, что backend сервер запущен
2. Проверьте переменные окружения в `.env`
3. Проверьте логи сервера

### Ошибка "Не удалось открыть окно авторизации"

**Причина:** Блокировщик всплывающих окон

**Решение:**
1. Разрешите всплывающие окна для домена VK
2. Используйте другой браузер

### Ошибка "Время авторизации истекло"

**Причина:** Пользователь не завершил авторизацию за 5 минут

**Решение:**
1. Нажмите "Попробовать снова"
2. Завершите авторизацию быстрее

### Ошибка "token_invalid"

**Причина:** Токен истёк или недействителен

**Решение:**
1. Повторите авторизацию
2. Проверьте настройки приложения OK

## 📞 Поддержка

Для вопросов и проблем:
- Создайте issue в репозитории
- Свяжитесь с командой разработки SMM Phoenix

## 📚 Документация

### Основная документация
- [`README.md`](README.md) - Этот файл
- [`VK_MINI_APP_MODERATION_GUIDE.md`](VK_MINI_APP_MODERATION_GUIDE.md) - Полное руководство по модерации VK Mini App
- [`PRE_MODERATION_CHECKLIST.md`](PRE_MODERATION_CHECKLIST.md) - Чек-лист проверки перед модерацией
- [`docs/VK_BRIDGE_INTEGRATION.md`](docs/VK_BRIDGE_INTEGRATION.md) - Интеграция VK Bridge

### Интеграция с SMM Phoenix
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) - API контракт
- [`docs/SMM_PHOENIX_INTEGRATION.md`](docs/SMM_PHOENIX_INTEGRATION.md) - Интеграция с SMM Phoenix

### Дополнительная документация
- [`QUICKSTART.md`](QUICKSTART.md) - Быстрый старт
- [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md) - Руководство по деплою
- [`OK_OAUTH_SETUP.md`](OK_OAUTH_SETUP.md) - Настройка OAuth OK

## 📝 Лицензия

MIT License

## 🙏 Благодарности

- VK Mini Apps Team
- OK API Team
- SMM Phoenix Team
