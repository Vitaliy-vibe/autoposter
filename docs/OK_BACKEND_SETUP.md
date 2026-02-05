# 📄 Описание настроенного backend для OAuth Одноклассников

## Дата
2026-01-30

## 🔹 Инфраструктура

* **Сервер:** VPS (Linux)
* **IPv4:** `46.21.83.95`
* **Домен:** `crazytravelagent.ru`
* **Веб-сервер:** Nginx
* **Backend:** Node.js (Express)
* **Порт backend:** `3001` (локально)
* **Публичный порт:** `443` (HTTPS через Nginx reverse proxy)
* **SSL:** Let's Encrypt (валидный сертификат)

## 🔹 Архитектура

* Nginx принимает HTTPS-запросы на `443`
* Все запросы проксируются на backend:

  ```
  https://crazytravelagent.ru → http://127.0.0.1:3001
  ```
* Backend **не доступен напрямую из интернета**, работает только через Nginx

## 🔹 Backend-сервис (OK OAuth)

Backend реализует OAuth 2.0 flow для Одноклассников:

**Эндпоинты:**

* `GET /health` — проверка доступности сервиса
* `GET /api/auth/ok/url` — генерация URL авторизации OK
* `GET /api/auth/ok/callback` — callback для обмена `code → access_token`

**OAuth flow:**

1. Пользователь переходит по ссылке авторизации OK
2. OK перенаправляет пользователя на:

   ```
   https://crazytravelagent.ru/api/auth/ok/callback
   ```
3. Backend обменивает `authorization code` на `access_token`
4. Токен возвращается в клиентское приложение (Mini App / Web / Electron)
5. Backend **не хранит токены**, используется только как прокси OAuth

## 🔹 Переменные окружения

Backend использует переменные окружения:

```
OK_APP_ID
OK_PUBLIC_KEY
OK_SECRET_KEY
OK_REDIRECT_URI=https://crazytravelagent.ru/api/auth/ok/callback
PORT=3001
```

## 🔹 Настройки безопасности OK

* В настройках приложения Одноклассников:

  * Тип приложения: **OAuth-приложение**
  * Redirect URI: `https://crazytravelagent.ru/api/auth/ok/callback`
  * Разрешённые IP для REST API:

    ```
    46.21.83.95
    ```
* Все REST API вызовы выполняются **исключительно с сервера**

## 🔹 Назначение проекта

Backend используется для:

* OAuth-авторизации пользователей Одноклассников
* Получения access-токенов
* Дальнейшего автопостинга и работы с группами через OK API

## 🔹 Интеграция с SMM Phoenix

SMM Phoenix использует backend как OAuth-прокси:

1. **VK Mini App** запрашивает URL авторизации у backend (`/api/auth/ok/url`)
2. **Backend** генерирует URL с правильными параметрами (client_id, redirect_uri, etc.)
3. **Mini App** открывает окно авторизации OK с этим URL
4. **OK** выполняет OAuth flow и перенаправляет на backend callback
5. **Backend** обменивает code на токены и возвращает их в Mini App
6. **Mini App** отправляет токены в SMM Phoenix через custom scheme
7. **SMM Phoenix** сохраняет токены в локальную БД

## 🔹 Безопасность

* ✅ Backend не хранит токены пользователей
* ✅ Все токены хранятся только на клиенте (SMM Phoenix)
* ✅ SSL сертификат валиден (Let's Encrypt)
* ✅ Nginx reverse proxy для защиты backend
* ✅ Разрешённые IP для REST API ограничены

## 🔹 Мониторинг

* Health check: `https://crazytravelagent.ru/health`
* Backend логирует все OAuth запросы
* Nginx логирует все HTTP запросы

## 🔹 Контакты

Для вопросов по настройке backend обращайтесь к администратору сервера.
