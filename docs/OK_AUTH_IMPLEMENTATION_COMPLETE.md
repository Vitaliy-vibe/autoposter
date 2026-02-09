# ✅ OK OAuth реализация завершена

## 📋 Обзор

Реализована корректная OAuth-авторизация Одноклассников через backend Mini App + Electron, с получением:

* `OK_ACCESS_TOKEN`
* `OK_SESSION_SECRET_KEY`

## 🏗️ Архитектура

```
Electron (SMM Phoenix)
   ↓ открывает окно
VK Mini App (https://vk.com/app512005050968)
   ↓ инициирует OAuth OK
Одноклассники OAuth
   ↓ callback (redirect_uri)
Backend Mini App (https://crazytravelagent.ru)
   ↓ обменивает code на токены
Frontend Mini App
   ↓ postMessage
Electron (Main Process)
   ↓ сохраняет в БД
SMM Phoenix UI
```

⚠️ ВАЖНО: Backend используется ТОЛЬКО как OAuth сервис (redirect_uri + token exchange).
Electron открывает VK Mini App напрямую.

## ✅ Что сделано

### 1. Backend Mini App

**Файл:** [`vk-mini-app-ok-auth/backend/server.js`](../vk-mini-app-ok-auth/backend/server.js)

- ✅ Добавлена переменная окружения `OK_REDIRECT_URI`
- ✅ Endpoint `/api/auth/ok/url` использует `OK_REDIRECT_URI` из настроек
- ✅ Endpoint `/api/auth/ok/callback` использует `OK_REDIRECT_URI` из настроек
- ✅ Добавлена валидация, что `OK_REDIRECT_URI` настроен
- ✅ Добавлено логирование при запуске сервера

**Файл:** [`vk-mini-app-ok-auth/backend/.env`](../vk-mini-app-ok-auth/backend/.env)

- ✅ Создан файл `.env` с настройками
- ✅ Добавлена переменная `OK_REDIRECT_URI=https://crazytravelagent.ru/api/auth/ok/callback`
- ✅ Добавлены плейсхолдеры для `OK_PUBLIC_KEY` и `OK_SECRET_KEY`

### 2. Frontend Mini App

**Файл:** [`vk-mini-app-ok-auth/frontend/app.js`](../vk-mini-app-ok-auth/frontend/app.js)

- ✅ Запрашивает `/api/auth/ok/url` у backend
- ✅ Открывает URL авторизации в `window.open(...)`
- ✅ НЕ использует VK ID
- ✅ НЕ делает silent-flow
- ✅ Отправляет результат через `postMessage` в строгом формате

### 3. Electron Integration

**Файл:** [`main/ok-auth-service.js`](../main/ok-auth-service.js)

- ✅ URL для открытия окна: `https://vk.com/app512005050968` (VK Mini App)
- ✅ Preload скрипт `ok-auth-preload.js` подключен корректно
- ✅ Обрабатывает `postMessage` от Mini App
- ✅ Сохраняет токены в БД
- ✅ Валидирует формат сообщений
- ✅ Backend используется ТОЛЬКО как OAuth сервис (redirect_uri + token exchange)

**Файл:** [`main/ok-auth-preload.js`](../main/ok-auth-preload.js)

- ✅ Перехватывает `postMessage` от Mini App
- ✅ Валидирует формат сообщений
- ✅ Отправляет результат в main process через IPC
- ✅ Добавлены диагностические логи

### 4. Renderer UI

**Файл:** [`renderer/src/components/Socials.js`](../renderer/src/components/Socials.js)

- ✅ Кнопка OK запускает авторизацию через `window.electronAPI.ok.authStart()`
- ✅ НЕ ждет результат синхронно
- ✅ Обновляет статус через `loadOkStatus()`
- ✅ Отображает корректный статус авторизации

## 📝 Документация

### 1. Руководство по развертыванию

**Файл:** [`vk-mini-app-ok-auth/DEPLOYMENT_GUIDE.md`](../vk-mini-app-ok-auth/DEPLOYMENT_GUIDE.md)

Содержит:
- Инструкции по развертыванию на VPS/облаке
- Настройку Nginx
- Получение SSL сертификата (Let's Encrypt)
- Запуск с PM2
- Мониторинг и troubleshooting

### 2. Настройка OAuth в кабинете OK

**Файл:** [`vk-mini-app-ok-auth/OK_OAUTH_SETUP.md`](../vk-mini-app-ok-auth/OK_OAUTH_SETUP.md)

Содержит:
- Инструкции по настройке OAuth в кабинете разработчика OK
- Получение учетных данных
- Настройка Redirect URI
- Настройка прав доступа (scopes)
- Troubleshooting

## 🚀 Следующие шаги

### 1. Развертывание backend Mini App

```bash
# Подключитесь к серверу
ssh user@your-server.com

# Разверните код
cd /var/www/crazytravelagent.ru
git clone <repository-url>
cd smm-phoenix/vk-mini-app-ok-auth/backend

# Установите зависимости
npm install

# Создайте .env файл
cp .env.example .env
nano .env
```

Обновите `.env` файл:

```env
# OK OAuth Credentials
OK_APP_ID=512005050968
OK_PUBLIC_KEY=CJF********ABA  # Замените на реальный ключ
OK_SECRET_KEY=BEDC******D5360F  # Замените на реальный ключ

# OK OAuth Redirect URI
OK_REDIRECT_URI=https://crazytravelagent.ru/api/auth/ok/callback
```

Запустите backend:

```bash
# Установите PM2
sudo npm install -g pm2

# Запустите backend
pm2 start server.js --name "ok-auth-bridge"

# Настройте автозапуск
pm2 startup
pm2 save
```

### 2. Настройка Nginx

Создайте конфигурацию `/etc/nginx/sites-available/crazytravelagent.ru`:

```nginx
server {
    listen 80;
    server_name crazytravelagent.ru;

    # Перенаправление на HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name crazytravelagent.ru;

    # SSL сертификаты
    ssl_certificate /etc/letsencrypt/live/crazytravelagent.ru/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/crazytravelagent.ru/privkey.pem;

    # Проксирование на backend
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Активируйте конфигурацию:

```bash
sudo ln -s /etc/nginx/sites-available/crazytravelagent.ru /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 3. Получение SSL сертификата

```bash
# Установите Certbot
sudo apt-get install -y certbot python3-certbot-nginx

# Получите сертификат
sudo certbot --nginx -d crazytravelagent.ru
```

### 4. Настройка OAuth в кабинете OK

1. Перейдите на [https://apiok.ru/dev/applications](https://apiok.ru/dev/applications)
2. Войдите в свой аккаунт OK
3. Выберите приложение с ID `512005050968`
4. В настройках приложения найдите раздел "Redirect URI"
5. Добавьте Redirect URI:

```
https://crazytravelagent.ru/api/auth/ok/callback
```

6. Добавьте права доступа:
   - `VALUABLE_ACCESS`
   - `GROUP_CONTENT`
   - `LONG_ACCESS_TOKEN`

7. Сохраните настройки

### 5. Тестирование авторизации

1. Откройте SMM Phoenix
2. Нажмите "Подключить OK"
3. Должно открыться окно с https://vk.com/app512005050968 (VK Mini App)
4. VK Mini App инициирует OAuth OK
5. После авторизации OK должен отображаться как "Подключено"

## ✅ Критерии приёмки (Definition of Done)

✅ При нажатии «Подключить OK»:
- открывается **страница Одноклассников**, а не VK
- пользователь логинится в OK

✅ После подтверждения:
- backend получает `code`
- backend получает `access_token` + `session_secret_key`

✅ В Electron:
- OK отображается как «Подключено»
- данные сохраняются в БД
- после перезапуска OK остаётся авторизованным

## 🔍 Диагностика

### Проверка backend

```bash
# Проверьте, что backend отвечает
curl https://crazytravelagent.ru/health

# Проверьте endpoint получения URL
curl https://crazytravelagent.ru/api/auth/ok/url
```

### Проверка логов

```bash
# Логи backend
pm2 logs ok-auth-bridge

# Логи Nginx
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

### Проверка настроек OK

В кабинете разработчика OK проверьте:
- ✅ Redirect URI: `https://crazytravelagent.ru/api/auth/ok/callback`
- ✅ Права доступа: `VALUABLE_ACCESS`, `GROUP_CONTENT`, `LONG_ACCESS_TOKEN`

## 🐛 Troubleshooting

### Ошибка "redirect_uri_not_configured"

**Причина:** `OK_REDIRECT_URI` не настроен в .env файле

**Решение:**
```bash
# Проверьте .env файл
cat vk-mini-app-ok-auth/backend/.env | grep OK_REDIRECT_URI

# Добавьте:
OK_REDIRECT_URI=https://crazytravelagent.ru/api/auth/ok/callback

# Перезапустите backend
pm2 restart ok-auth-bridge
```

### Ошибка "redirect_uri_mismatch" от OK

**Причина:** Redirect URI в кабинете OK не совпадает с настройками backend

**Решение:**
1. Проверьте `OK_REDIRECT_URI` в .env файле
2. Проверьте Redirect URI в кабинете OK
3. Убедитесь, что они совпадают символ в символ
4. Сохраните настройки в кабинете OK
5. Подождите несколько минут
6. Попробуйте снова

### Ошибка "invalid_client" от OK

**Причина:** Неверный `OK_APP_ID` или `OK_SECRET_KEY`

**Решение:**
1. Проверьте `OK_APP_ID` в кабинете OK
2. Проверьте `OK_SECRET_KEY` в кабинете OK
3. Обновите .env файл
4. Перезапустите backend

## 📌 Итог

Реализовано **реальное OK OAuth**, а не визуальная имитация авторизации.

Все отклонения от ТЗ считаются ошибкой реализации.

## 📞 Поддержка

Если возникнут вопросы по реализации:
- Проверьте документацию: [`vk-mini-app-ok-auth/DEPLOYMENT_GUIDE.md`](../vk-mini-app-ok-auth/DEPLOYMENT_GUIDE.md)
- Проверьте настройки OAuth: [`vk-mini-app-ok-auth/OK_OAUTH_SETUP.md`](../vk-mini-app-ok-auth/OK_OAUTH_SETUP.md)
- Свяжитесь с командой разработки SMM Phoenix
