# 🚀 Быстрый старт для разработчика

## Что нужно сделать

### 1. Установка зависимостей

```bash
cd vk-mini-app-ok-auth
npm run install:backend
```

### 2. Настройка окружения

```bash
cd backend
cp .env.example .env
```

Отредактируйте `.env`:

```env
OK_APP_ID=ваш_app_id
OK_PUBLIC_KEY=ваш_public_key
OK_SECRET_KEY=ваш_secret_key
```

### 3. Запуск

```bash
cd ..
npm start
```

Сервер будет доступен на `http://localhost:3000`

### 4. Тестирование

Откройте в браузере: `http://localhost:3000`

## Что возвращает Mini App

### Успешная авторизация

```json
{
  "provider": "ok",
  "userId": "string",
  "accessToken": "OK_ACCESS_TOKEN",
  "sessionSecret": "OK_SESSION_SECRET_KEY",
  "expiresAt": 1710000000
}
```

### Ошибка

```json
{
  "error": "access_denied"
}
```

## Интеграция с SMM Phoenix

Смотрите [`docs/SMM_PHOENIX_INTEGRATION.md`](docs/SMM_PHOENIX_INTEGRATION.md)

## Полная документация

Смотрите [`README.md`](README.md)
