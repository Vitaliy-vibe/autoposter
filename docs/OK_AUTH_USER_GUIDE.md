# 📘 Руководство по подключению Одноклассников через VK Mini App

Это подробная инструкция для обычного пользователя по настройке авторизации в Одноклассниках (OK) через VK Mini App в приложении SMM Phoenix.

## 📋 Что такое VK Mini App и зачем он нужен?

**VK Mini App** - это специальное приложение внутри ВКонтакте, которое служит мостом для авторизации в Одноклассниках.

**Зачем это нужно?**
- Одноклассники (OK) не предоставляют прямой API для авторизации
- VK Mini App - единственный легальный способ получить токен авторизации OK
- Через этот токен приложение может публиковать посты в OK

## 🚀 Пошаговая инструкция по настройке

### Шаг 1. Создайте приложение в Одноклассниках

1. Перейдите на сайт разработчиков Одноклассников:
   ```
   https://apiok.ru/dev/applications
   ```

2. Войдите в свой аккаунт Одноклассников

3. Нажмите кнопку **"Создать приложение"**

4. Заполните данные приложения:
   - **Название**: SMM Phoenix OK Auth (или любое другое)
   - **Описание**: Приложение для авторизации в SMM Phoenix
   - **Тип**: Веб-приложение

5. Нажмите **"Сохранить"**

### Шаг 2. Получите учетные данные приложения

После создания приложения вы увидите три важных значения:

1. **Application ID** (Client ID) - например: `512005050968`
2. **Public Key** - например: `CJF********ABA`
3. **Secret Key** - например: `BEDC******D5360F`

⚠️ **Важно**: Secret Key показывается только один раз! Сохраните его в безопасном месте.

### Шаг 3. Настройте Redirect URI

1. В настройках приложения найдите раздел **"Redirect URI"** или **"Callback URL"**

2. Добавьте следующий Redirect URI:
   ```
   https://ваш-домен.ru/api/auth/ok/callback
   ```

   ⚠️ **Важно**: Замените `ваш-домен.ru` на реальный домен, где будет развернут backend.

3. Для локальной разработки (только для тестов):
   ```
   http://localhost:3000/api/auth/ok/callback
   ```

⚠️ **Критически важно**:
- Используйте `https://`, НЕ `http://` (для продакшена)
- Убедитесь, что путь `/api/auth/ok/callback` указан полностью
- Никаких лишних пробелов или символов

### Шаг 4. Настройте права доступа (Scopes)

В настройках приложения добавьте следующие права доступа:

- ✅ **VALUABLE_ACCESS** - доступ к valuable access token
- ✅ **GROUP_CONTENT** - доступ к контенту групп
- ✅ **LONG_ACCESS_TOKEN** - долгосрочный токен доступа

### Шаг 5. Создайте VK Mini App

1. Перейдите в VK Mini Apps:
   ```
   https://vk.com/dev/mini_apps
   ```

2. Нажмите **"Создать приложение"**

3. Заполните данные:
   - **Название**: SMM Phoenix OK Auth Bridge
   - **Тип**: Mini App
   - **Платформа**: Web

4. В настройках укажите URL вашего backend сервера:
   ```
   https://ваш-домен.ru
   ```

5. Сохраните приложение и запомните его URL, например:
   ```
   https://vk.com/app512005050968
   ```

### Шаг 6. Разверните backend сервер

Backend сервер должен быть развернут на публичном HTTPS домене.

#### Вариант А: Развертывание на VPS (рекомендуется)

1. Купите VPS сервер (например, на DigitalOcean, Hetzner, Timeweb)

2. Установите Node.js и npm:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

3. Склонируйте проект:
   ```bash
   git clone https://github.com/ваш-репозиторий/smm-phoenix.git
   cd smm-phoenix/vk-mini-app-ok-auth/backend
   ```

4. Установите зависимости:
   ```bash
   npm install
   ```

5. Создайте `.env` файл:
   ```bash
   cp .env.example .env
   nano .env
   ```

6. Отредактируйте `.env` файл:
   ```env
   # Server Configuration
   PORT=3000
   NODE_ENV=production

   # CORS Configuration
   ALLOWED_ORIGINS=https://vk.com,https://*.vk.com

   # OK OAuth Credentials (из шага 2)
   OK_APP_ID=512005050968
   OK_PUBLIC_KEY=CJF********ABA
   OK_SECRET_KEY=BEDC******D5360F

   # OK OAuth Redirect URI (из шага 3)
   OK_REDIRECT_URI=https://ваш-домен.ru/api/auth/ok/callback
   ```

7. Установите PM2 (для запуска в фоне):
   ```bash
   sudo npm install -g pm2
   ```

8. Запустите сервер через PM2:
   ```bash
   pm2 start server.js --name ok-auth-bridge
   pm2 save
   pm2 startup
   ```

9. Настройте HTTPS с помощью Let's Encrypt:
   ```bash
   sudo apt-get install certbot python3-certbot-nginx
   sudo certbot --nginx -d ваш-домен.ru
   ```

10. Настройте Nginx как reverse proxy:
    ```nginx
    server {
        listen 443 ssl;
        server_name ваш-домен.ru;

        ssl_certificate /etc/letsencrypt/live/ваш-домен.ru/fullchain.pem;
        ssl_certificate_key /etc/letsencrypt/live/ваш-домен.ru/privkey.pem;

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

#### Вариант Б: Развертывание на облачном сервисе

Вы можете использовать облачные сервисы, такие как:
- **Heroku** (бесплатный план)
- **Render** (бесплатный план)
- **Railway** (бесплатный план)
- **Vercel** (только для статических файлов, не подходит для backend)

Пример для Heroku:

1. Установите Heroku CLI:
   ```bash
   npm install -g heroku
   ```

2. Войдите в Heroku:
   ```bash
   heroku login
   ```

3. Создайте приложение:
   ```bash
   heroku create smm-phoenix-ok-auth
   ```

4. Установите переменные окружения:
   ```bash
   heroku config:set OK_APP_ID=512005050968
   heroku config:set OK_PUBLIC_KEY=CJF********ABA
   heroku config:set OK_SECRET_KEY=BEDC******D5360F
   heroku config:set OK_REDIRECT_URI=https://smm-phoenix-ok-auth.herokuapp.com/api/auth/ok/callback
   ```

5. Разверните приложение:
   ```bash
   git push heroku main
   ```

### Шаг 7. Обновите URL VK Mini App

1. Перейдите в настройки VK Mini App (из шага 5)

2. Обновите URL на ваш реальный домен:
   ```
   https://ваш-домен.ru
   ```

3. Сохраните изменения

### Шаг 8. Проверьте работоспособность

1. Откройте SMM Phoenix

2. Нажмите кнопку **"Подключить OK"**

3. Должно открыться модальное окно с VK Mini App

4. В Mini App нажмите **"Разрешить доступ"**

5. Вы будете перенаправлены на страницу авторизации Одноклассников

6. Авторизуйтесь и разрешите доступ приложению

7. После успешной авторизации окно закроется, и OK будет отображаться как "Подключено"

## 🔧 Проверка логов

Если авторизация не работает, проверьте логи backend сервера:

```bash
# Логи PM2
pm2 logs ok-auth-bridge

# Логи Heroku
heroku logs --tail
```

Ожидаемые логи при успешной авторизации:
```
[OK AUTH INFO] Запуск авторизации OK через VK Mini App...
[OK AUTH INFO] OK_AUTH_SUCCESS получен
[OK AUTH INFO] Токены OK сохранены успешно
```

## 🐛 Решение проблем

### Проблема 1: "redirect_uri_mismatch"

**Причина**: Redirect URI в кабинете OK не совпадает с настройками backend

**Решение**:
1. Проверьте `OK_REDIRECT_URI` в .env файле
2. Проверьте Redirect URI в кабинете OK
3. Убедитесь, что они совпадают символ в символ
4. Сохраните настройки в кабинете OK
5. Перезапустите backend:
   ```bash
   pm2 restart ok-auth-bridge
   ```

### Проблема 2: "invalid_client"

**Причина**: Неверный `OK_APP_ID` или `OK_SECRET_KEY`

**Решение**:
1. Проверьте `OK_APP_ID` в кабинете OK
2. Проверьте `OK_SECRET_KEY` в кабинете OK
3. Обновите .env файл
4. Перезапустите backend

### Проблема 3: "access_denied"

**Причина**: Пользователь отменил авторизацию или не предоставил необходимые права

**Решение**:
1. Проверьте, что все необходимые права доступа добавлены в кабинете OK
2. Попросите пользователя повторить авторизацию
3. Убедитесь, что пользователь авторизован в OK

### Проблема 4: "invalid_scope"

**Причина**: Неверные права доступа (scopes)

**Решение**:
1. Проверьте права доступа в кабинете OK
2. Убедитесь, что включены:
   - VALUABLE_ACCESS
   - GROUP_CONTENT
   - LONG_ACCESS_TOKEN
3. Сохраните настройки
4. Повторите авторизацию

### Проблема 5: Окно авторизации не открывается

**Причина**: Блокировщик всплывающих окон

**Решение**:
1. Разрешите всплывающие окна для домена VK
2. Используйте другой браузер
3. Проверьте настройки безопасности браузера

### Проблема 6: Backend недоступен

**Причина**: Сервер не запущен или недоступен

**Решение**:
1. Проверьте, что backend сервер запущен:
   ```bash
   pm2 status
   ```

2. Проверьте логи:
   ```bash
   pm2 logs ok-auth-bridge
   ```

3. Проверьте, что порт 3000 открыт:
   ```bash
   sudo ufw allow 3000
   ```

4. Проверьте, что домен доступен:
   ```bash
   curl https://ваш-домен.ru/health
   ```

## 🔐 Безопасность

1. **Не передавайте Secret Key в клиент**
   - Secret Key используется ТОЛЬКО на backend
   - Никогда не включайте его в frontend код

2. **Не коммитьте .env файл**
   - Добавьте .env в .gitignore
   - Используйте .env.example как шаблон

3. **Используйте HTTPS**
   - Redirect URI должен быть https://
   - Backend должен быть доступен по HTTPS

4. **Ограничьте права доступа**
   - Запрашивайте только необходимые права
   - Не используйте избыточные scopes

## 📞 Поддержка

Если возникнут проблемы:
1. Проверьте логи backend (`pm2 logs ok-auth-bridge`)
2. Проверьте настройки в кабинете OK
3. Убедитесь, что Redirect URI совпадает
4. Проверьте, что VK Mini App настроен правильно
5. Свяжитесь с командой разработки SMM Phoenix

## 📝 Дополнительные ресурсы

- [Документация OK API](https://apiok.ru/en/dev/methods)
- [Документация OAuth OK](https://apiok.ru/en/oauth/)
- [Кабинет разработчика OK](https://apiok.ru/dev/applications)
- [Документация VK Mini Apps](https://vk.com/dev/mini_apps)

## ✅ Чек-лист перед началом использования

- [ ] Создано приложение в Одноклассниках
- [ ] Получены Application ID, Public Key и Secret Key
- [ ] Настроен Redirect URI в кабинете OK
- [ ] Добавлены права доступа (VALUABLE_ACCESS, GROUP_CONTENT, LONG_ACCESS_TOKEN)
- [ ] Создано VK Mini App
- [ ] Backend сервер развернут на публичном HTTPS домене
- [ ] Настроены переменные окружения (.env файл)
- [ ] Backend сервер запущен и работает
- [ ] URL VK Mini App обновлен на реальный домен
- [ ] Проверена работоспособность авторизации

После выполнения всех пунктов чек-листа авторизация в Одноклассниках должна работать корректно!
