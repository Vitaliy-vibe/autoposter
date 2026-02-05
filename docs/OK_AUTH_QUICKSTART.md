# OK Auth Backend Solution - Быстрый старт

## Что нужно сделать за 5 минут

### 1. Получите VK ID App ID (2 минуты)

1. Перейдите на https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started
2. Создайте приложение VK ID
3. Скопируйте `Client ID` (App ID)

### 2. Настройте backend сервер (2 минуты)

```bash
# Перейдите в директорию backend
cd vk-mini-app-ok-auth/backend

# Создайте .env файл
cp .env.example .env

# Отредактируйте .env и добавьте VK_ID_APP_ID
nano .env
```

Добавьте в `.env`:
```env
VK_ID_APP_ID=ВАШ_VK_ID_APP_ID
PORT=3000
```

### 3. Запустите backend сервер (30 секунд)

```bash
# Из корня проекта
npm run start:ok-auth-backend
```

Или напрямую:
```bash
node scripts/start-ok-auth-backend.js
```

### 4. Запустите SMM Phoenix (30 секунд)

В новом терминале:
```bash
npm start
```

### 5. Авторизуйтесь в OK (1 минута)

1. В SMM Phoenix перейдите в настройки авторизации OK
2. Нажмите "Авторизовать"
3. В открывшемся окне выберите "Одноклассники"
4. Авторизуйтесь
5. Готово! ✅

## Проверка работы

### Проверка backend сервера

```bash
# Health check
curl http://localhost:3000/health

# Проверка конфигурации VK ID
curl http://localhost:3000/api/config/vkid
```

### Проверка страницы авторизации

Откройте в браузере: `http://localhost:3000/ok-auth`

## Решение проблем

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

**Решение:** Проверьте подключение к интернету. SDK загружается с CDN.

### Авторизация не работает

**Ошибка:** `Ошибка обмена кода на токен`

**Решение:**
1. Проверьте, что VK_ID_APP_ID правильный
2. Проверьте логи backend сервера
3. Убедитесь, что backend сервер запущен на порту 3000

## Полная документация

Подробная документация: [`OK_AUTH_BACKEND_SOLUTION.md`](OK_AUTH_BACKEND_SOLUTION.md)

## Структура файлов

```
smm-phoenix/
├── .env                              # Основной .env (добавьте VK_ID_APP_ID)
├── package.json                       # npm скрипты
├── scripts/
│   └── start-ok-auth-backend.js       # Скрипт запуска backend
├── vk-mini-app-ok-auth/
│   ├── backend/
│   │   ├── server.js                  # Backend сервер
│   │   ├── package.json
│   │   ├── .env.example              # Шаблон .env
│   │   └── .env                      # Создайте этот файл
│   └── frontend/
│       └── ok-auth-widget.html       # Страница с VK ID Widget
├── main/
│   ├── ok-widget-auth-service.js      # Сервис авторизации OK
│   └── ok-widget-preload.js           # Preload скрипт
└── docs/
    └── OK_AUTH_BACKEND_SOLUTION.md    # Полная документация
```

## Переменные окружения

### Основной .env (корень проекта)

```env
# VK ID Configuration
VK_ID_APP_ID=YOUR_VK_ID_APP_ID

# OK Auth Backend Configuration
OK_AUTH_BACKEND_HOST=localhost
OK_AUTH_BACKEND_PORT=3000
```

### Backend .env (vk-mini-app-ok-auth/backend/.env)

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# VK ID Configuration
VK_ID_APP_ID=YOUR_VK_ID_APP_ID
```

## Полезные команды

```bash
# Запуск backend сервера
npm run start:ok-auth-backend

# Запуск SMM Phoenix
npm start

# Запуск в режиме разработки
npm run dev

# Проверка health check
curl http://localhost:3000/health

# Проверка конфигурации VK ID
curl http://localhost:3000/api/config/vkid
```

## Поддержка

Если возникли проблемы:
1. Проверьте логи backend сервера
2. Проверьте консоль разработчика в Electron (Ctrl+Shift+I)
3. Прочитайте полную документацию: [`OK_AUTH_BACKEND_SOLUTION.md`](OK_AUTH_BACKEND_SOLUTION.md)
