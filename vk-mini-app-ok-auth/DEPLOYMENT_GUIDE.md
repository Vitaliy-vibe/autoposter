# Руководство по развертыванию OK Auth Bridge

## 📋 Обзор

Этот документ описывает процесс развертывания backend Mini App для авторизации в Одноклассниках (OK) и настройки OAuth.

## ⚠️ Важные требования

1. **Backend должен быть развернут на публичном HTTPS домене**
   - ❌ НЕ используйте `localhost`
   - ❌ НЕ используйте HTTP
   - ✅ Используйте публичный HTTPS домен

2. **Redirect URI в кабинете OK должен совпадать с настройками**
   - Символ в символ
   - Включая протокол (https://)
   - Включая путь (/api/auth/ok/callback)

3. **OK_SECRET_KEY используется ТОЛЬКО на backend**
   - ❌ НЕ передавайте его в клиент
   - ❌ НЕ коммитьте .env файл в репозиторий

## 🚀 Развертывание на VPS/облаке

### Шаг 1. Подготовка сервера

```bash
# Подключитесь к серверу
ssh user@your-server.com

# Установите Node.js (если не установлен)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Установите PM2 для управления процессами
sudo npm install -g pm2
```

### Шаг 2. Развертывание кода

```bash
# Склонируйте репозиторий (или загрузите файлы)
git clone <repository-url>
cd smm-phoenix/vk-mini-app-ok-auth/backend

# Установите зависимости
npm install

# Создайте .env файл
cp .env.example .env
nano .env
```

### Шаг 3. Настройка .env файла

```env
# Server Configuration
PORT=3000
NODE_ENV=production

# CORS Configuration
ALLOWED_ORIGINS=https://vk.com,https://*.vk.com

# OK OAuth Credentials
OK_APP_ID=512005050968
OK_PUBLIC_KEY=CJF********ABA
OK_SECRET_KEY=BEDC******D5360F

# OK OAuth Redirect URI
# ⚠️ ДОЛЖЕН совпадать с настройками в кабинете OK
OK_REDIRECT_URI=https://crazytravelagent.ru/api/auth/ok/callback
```

### Шаг 4. Настройка HTTPS с Nginx

```bash
# Установите Nginx
sudo apt-get install -y nginx

# Создайте конфигурацию для сайта
sudo nano /etc/nginx/sites-available/crazytravelagent.ru
```

Конфигурация Nginx:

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

    # SSL сертификаты (используйте Let's Encrypt)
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
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Активируйте конфигурацию:

```bash
# Создайте символическую ссылку
sudo ln -s /etc/nginx/sites-available/crazytravelagent.ru /etc/nginx/sites-enabled/

# Проверьте конфигурацию
sudo nginx -t

# Перезагрузите Nginx
sudo systemctl reload nginx
```

### Шаг 5. Получение SSL сертификата (Let's Encrypt)

```bash
# Установите Certbot
sudo apt-get install -y certbot python3-certbot-nginx

# Получите сертификат
sudo certbot --nginx -d crazytravelagent.ru

# Certbot автоматически обновит конфигурацию Nginx
```

### Шаг 6. Запуск backend с PM2

```bash
# Запустите backend
pm2 start server.js --name "ok-auth-bridge"

# Настройте автозапуск при перезагрузке сервера
pm2 startup
pm2 save

# Проверьте статус
pm2 status

# Посмотрите логи
pm2 logs ok-auth-bridge
```

## 🔧 Настройка OAuth в кабинете OK

### Шаг 1. Вход в кабинет разработчика

1. Перейдите на [https://apiok.ru/dev/applications](https://apiok.ru/dev/applications)
2. Войдите в свой аккаунт OK

### Шаг 2. Настройка приложения

1. Выберите приложение с ID `512005050968` или создайте новое
2. Перейдите в настройки приложения
3. Найдите раздел "Redirect URI" или "Callback URL"

### Шаг 3. Добавление Redirect URI

Добавьте следующий Redirect URI:

```
https://crazytravelagent.ru/api/auth/ok/callback
```

⚠️ **Важно:**
- Используйте `https://`, НЕ `http://`
- Убедитесь, что путь `/api/auth/ok/callback` указан полностью
- Никаких лишних пробелов или символов

### Шаг 4. Сохранение настроек

1. Нажмите "Сохранить" или "Apply"
2. Подождите несколько минут, пока настройки применятся

## ✅ Проверка работоспособности

### Тест 1. Проверка backend

```bash
# Проверьте, что backend отвечает
curl https://crazytravelagent.ru/health

# Ожидаемый ответ:
# {"status":"ok","timestamp":1234567890}
```

### Тест 2. Проверка получения OAuth URL

```bash
# Проверьте endpoint получения URL
curl https://crazytravelagent.ru/api/auth/ok/url

# Ожидаемый ответ:
# {
#   "success": true,
#   "authUrl": "https://connect.ok.ru/oauth/authorize?...",
#   "state": "random_string"
# }
```

### Тест 3. Полный тест авторизации

1. Откройте SMM Phoenix
2. Нажмите "Подключить OK"
3. Должно открыться окно с https://crazytravelagent.ru
4. Нажмите "Разрешить доступ"
5. Должна открыться страница авторизации OK
6. После авторизации OK должен отображаться как "Подключено"

## 🐛 Troubleshooting

### Ошибка "redirect_uri_not_configured"

**Причина:** `OK_REDIRECT_URI` не настроен в .env файле

**Решение:**
```bash
# Проверьте .env файл
cat vk-mini-app-ok-auth/backend/.env | grep OK_REDIRECT_URI

# Если нет, добавьте:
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

### Backend не запускается

**Причина:** Ошибка в конфигурации или отсутствие зависимостей

**Решение:**
```bash
# Проверьте логи
pm2 logs ok-auth-bridge

# Перезапустите backend
pm2 restart ok-auth-bridge

# Если проблема persists, попробуйте запустить вручную:
cd vk-mini-app-ok-auth/backend
node server.js
```

### Nginx возвращает 502 Bad Gateway

**Причина:** Backend не запущен или слушает не на том порту

**Решение:**
```bash
# Проверьте, что backend запущен
pm2 status

# Проверьте, что backend слушает на порту 3000
netstat -tlnp | grep 3000

# Проверьте конфигурацию Nginx
sudo nginx -t

# Перезагрузите Nginx
sudo systemctl reload nginx
```

## 📊 Мониторинг

### Просмотр логов

```bash
# Логи PM2
pm2 logs ok-auth-bridge

# Логи Nginx
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

### Перезапуск backend

```bash
# Перезапуск
pm2 restart ok-auth-bridge

# Обновление кода
cd vk-mini-app-ok-auth/backend
git pull
npm install
pm2 restart ok-auth-bridge
```

## 🔐 Безопасность

1. **Используйте HTTPS** в продакшене
2. **Ограничьте CORS** только нужными доменами
3. **Не коммитьте** `.env` файл в репозиторий
4. **Не логируйте** `OK_SECRET_KEY` и токены пользователей
5. **Используйте** переменные окружения для всех секретов
6. **Обновляйте** зависимости регулярно
7. **Используйте** firewall для ограничения доступа

## 📝 Дополнительные ресурсы

- [Документация OK API](https://apiok.ru/en/dev/methods)
- [Документация VK Mini Apps](https://vk.com/dev/mini_apps)
- [PM2 Documentation](https://pm2.keymetrics.io/docs/usage/quick-start/)
- [Nginx Documentation](https://nginx.org/en/docs/)

## 🆘 Поддержка

Если возникнут проблемы:
1. Проверьте логи backend (`pm2 logs ok-auth-bridge`)
2. Проверьте логи Nginx (`/var/log/nginx/error.log`)
3. Проверьте настройки в кабинете OK
4. Свяжитесь с командой разработки SMM Phoenix
