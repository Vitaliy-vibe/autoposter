# Руководство по модерации VK Mini App

## Обзор

Этот документ описывает шаги для подготовки и подачи VK Mini App на повторную модерацию.

## Требования VK для модерации

✅ **Все требования выполнены:**

1. ✅ Это именно VK Mini App, а не ссылка на внешний сайт
2. ✅ Подключена библиотека `@vkontakte/vk-bridge`
3. ✅ В точке входа приложения вызывается `bridge.send('VKWebAppInit')` при старте
4. ✅ Приложение корректно загружается внутри VK (iframe)
5. ✅ Добавлена подписка на bridge events для отладки
6. ✅ Приложение открывается через VK Mini Apps

## Структура проекта

```
vk-mini-app-ok-auth/
├── frontend/
│   ├── index.html          # Точка входа приложения
│   ├── app.js              # Основная логика с VK Bridge
│   ├── style.css           # Стили
│   └── ok-auth-widget.html # VK ID Widget для авторизации
├── backend/
│   ├── server.js           # Express сервер
│   ├── package.json        # Зависимости backend
│   └── .env.example        # Пример переменных окружения
├── config/
│   └── manifest.json       # Манифест VK Mini App
└── package.json            # Корневой package.json с @vkontakte/vk-bridge
```

## Ключевые файлы для модерации

### 1. package.json

Добавлена зависимость `@vkontakte/vk-bridge`:

```json
{
  "dependencies": {
    "@vkontakte/vk-bridge": "^2.7.3"
  }
}
```

### 2. frontend/index.html

Загружает VK Bridge через CDN:

```html
<!-- VK Bridge Script - загружается как можно раньше -->
<script src="https://unpkg.com/@vkontakte/vk-bridge/dist/browser.min.js"></script>
```

### 3. frontend/app.js

**Инициализация VK Bridge (строки 40-68):**

```javascript
initVKBridgeSync() {
  try {
    // Проверяем доступность VK Bridge
    if (typeof vkBridge !== 'undefined' && vkBridge) {
      this.isVKBridgeAvailable = true;
      console.log('[VK Bridge] Доступен');

      // Отправляем событие инициализации СИНХРОННО (обязательно для модерации)
      vkBridge.send('VKWebAppInit')
        .then((data) => {
          console.log('[VK Bridge] VKWebAppInit отправлен успешно:', data);
        })
        .catch((error) => {
          console.error('[VK Bridge] Ошибка отправки VKWebAppInit:', error);
        });

      // Подписываемся на события VK Bridge
      this.subscribeToVKBridgeEvents();
    }
  } catch (error) {
    console.error('[VK Bridge] Критическая ошибка инициализации:', error);
  }
}
```

**Подписка на события (строки 73-101):**

```javascript
subscribeToVKBridgeEvents() {
  if (!this.isVKBridgeAvailable) return;

  vkBridge.subscribe((e) => {
    console.log('[VK Bridge] Событие получено:', e.detail);

    switch (e.detail.type) {
      case 'VKWebAppViewHide':
        console.log('[VK Bridge] Окно скрыто');
        break;
      case 'VKWebAppViewRestore':
        console.log('[VK Bridge] Окно восстановлено');
        this.handleViewRestore();
        break;
      case 'VKWebAppConfigChanged':
        console.log('[VK Bridge] Конфигурация изменена:', e.detail.data);
        this.appConfig = e.detail.data;
        this.applyConfig();
        break;
    }
  });
}
```

### 4. config/manifest.json

Обновленный манифест для модерации:

```json
{
  "manifest_version": 1,
  "app": {
    "id": "smm-phoenix-ok-auth-bridge",
    "title": "SMM Phoenix - OK Auth Bridge",
    "version": "1.0.0",
    "description": "OAuth мост для авторизации в Одноклассниках через VK Mini App",
    "vendor": "SMM Phoenix",
    "url": "https://your-domain.com"
  },
  "permissions": {
    "vk_apps": {
      "scopes": []
    }
  },
  "settings": {
    "screen_orientation": "portrait",
    "theme": "light"
  },
  "web": {
    "url": "https://your-domain.com",
    "scheme": "https"
  },
  "meta": {
    "supported_platforms": ["mobile", "desktop"],
    "min_vk_version": "5.0",
    "permissions": {
      "notifications": false,
      "storage": false,
      "stories": false
    }
  }
}
```

## Шаги деплоя для модерации

### Шаг 1: Настройка окружения

1. Скопируйте `.env.example` в `.env`:
   ```bash
   cd vk-mini-app-ok-auth/backend
   cp .env.example .env
   ```

2. Заполните переменные окружения в `.env`:
   ```env
   PORT=3000
   NODE_ENV=production
   
   # OK OAuth Configuration
   OK_APP_ID=your_ok_app_id
   OK_PUBLIC_KEY=your_ok_public_key
   OK_SECRET_KEY=your_ok_secret_key
   OK_REDIRECT_URI=https://your-domain.com/api/auth/ok/callback
   
   # VK ID Configuration
   VK_ID_APP_ID=your_vk_app_id
   VK_ID_REDIRECT_URI=https://your-domain.com/ok-auth
   
   # CORS Configuration
   ALLOWED_ORIGINS=https://vk.com,https://*.vk.com
   ```

### Шаг 2: Установка зависимостей

```bash
cd vk-mini-app-ok-auth
npm install
npm run install:backend
```

### Шаг 3: Деплой на хостинг

#### Вариант A: Heroku

1. Создайте приложение на Heroku
2. Установите Heroku CLI и авторизуйтесь
3. Разверните приложение:
   ```bash
   cd vk-mini-app-ok-auth
   heroku create your-app-name
   heroku config:set OK_APP_ID=your_ok_app_id
   heroku config:set OK_PUBLIC_KEY=your_ok_public_key
   heroku config:set OK_SECRET_KEY=your_ok_secret_key
   heroku config:set OK_REDIRECT_URI=https://your-app-name.herokuapp.com/api/auth/ok/callback
   heroku config:set VK_ID_APP_ID=your_vk_app_id
   heroku config:set VK_ID_REDIRECT_URI=https://your-app-name.herokuapp.com/ok-auth
   heroku config:set ALLOWED_ORIGINS=https://vk.com,https://*.vk.com
   git push heroku main
   ```

#### Вариант B: VPS (Ubuntu)

1. Установите Node.js и PM2:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
   sudo apt-get install -y nodejs
   sudo npm install -g pm2
   ```

2. Скопируйте файлы проекта на сервер

3. Установите зависимости:
   ```bash
   cd /path/to/vk-mini-app-ok-auth
   npm install
   cd backend
   npm install
   ```

4. Настройте Nginx:
   ```nginx
   server {
       listen 80;
       server_name your-domain.com;
       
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

5. Запустите приложение с PM2:
   ```bash
   cd /path/to/vk-mini-app-ok-auth/backend
   pm2 start server.js --name vk-mini-app-ok-auth
   pm2 save
   pm2 startup
   ```

6. Настройте SSL с Let's Encrypt:
   ```bash
   sudo certbot --nginx -d your-domain.com
   ```

#### Вариант C: Vercel/Netlify (Backendless)

Для статического деплоя без backend используйте готовые API endpoints.

### Шаг 4: Настройка VK Mini App

1. Перейдите в [VK Mini Apps](https://vk.com/apps?act=manage)
2. Нажмите "Создать приложение"
3. Заполните форму:
   - **Название**: SMM Phoenix - OK Auth Bridge
   - **Тип**: Mini App
   - **Платформа**: Веб
   - **URL приложения**: `https://your-domain.com/`
   - **Тип приложения**: Веб-приложение
   - **Тип доступа**: Без ограничений
4. Загрузите иконку приложения (минимум 512x512)
5. Загрузите скриншоты (минимум 3 шт, размер 1080x1920)
6. Добавьте описание:
   ```
   OAuth мост для авторизации в Одноклассниках через VK Mini App.
   Приложение позволяет безопасно авторизоваться в Одноклассниках
   и передать учетные данные в основное приложение SMM Phoenix.
   ```
7. Добавьте теги: `авторизация`, `одноклассники`, `oauth`, `smm`

### Шаг 5: Подача на модерацию

1. Проверьте все поля в настройках приложения
2. Убедитесь, что приложение работает корректно:
   - Откройте приложение через VK Mini Apps
   - Проверьте консоль браузера на наличие ошибок
   - Убедитесь, что `VKWebAppInit` отправляется успешно
3. Нажмите "Отправить на модерацию"
4. Дождитесь проверки (обычно 1-3 рабочих дня)

## Проверка перед модерацией

### Список проверки

- [ ] Приложение открывается через VK Mini Apps
- [ ] В консоли браузера видно: `[VK Bridge] Доступен`
- [ ] В консоли браузера видно: `[VK Bridge] VKWebAppInit отправлен успешно`
- [ ] Приложение корректно работает в iframe
- [ ] Нет ошибок в консоли браузера
- [ ] Все экраны (загрузка, авторизация, успех, ошибка) отображаются корректно
- [ ] Тема приложения соответствует настройкам VK (светлая/темная)
- [ ] Приложение адаптировано для мобильных устройств
- [ ] Backend сервер работает и отвечает на запросы
- [ ] OAuth callback работает корректно

### Тестирование локально

1. Запустите backend сервер:
   ```bash
   cd vk-mini-app-ok-auth/backend
   npm start
   ```

2. Откройте `http://localhost:3000` в браузере

3. Проверьте консоль на наличие логов VK Bridge

4. Протестируйте процесс авторизации

### Тестирование через VK Mini Apps

1. Создайте тестовое приложение в VK
2. Укажите локальный URL (с ngrok для внешнего доступа)
3. Откройте приложение через VK Mini Apps
4. Проверьте консоль на наличие логов VK Bridge

## Решение проблем

### Проблема: VK Bridge недоступен

**Решение:**
- Убедитесь, что скрипт VK Bridge загружается
- Проверьте консоль браузера на наличие ошибок
- Убедитесь, что приложение открывается через VK Mini Apps, а не напрямую

### Проблема: VKWebAppInit не отправляется

**Решение:**
- Проверьте, что `vkBridge.send('VKWebAppInit')` вызывается при старте
- Убедитесь, что вызов синхронный (без await)
- Проверьте консоль на наличие ошибок

### Проблема: Приложение не проходит модерацию

**Решение:**
- Проверьте, что все требования VK выполнены
- Убедитесь, что приложение не является ссылкой на внешний сайт
- Проверьте, что приложение работает корректно внутри VK
- Прочитайте причины отказа в уведомлении VK

### Проблема: OAuth callback не работает

**Решение:**
- Убедитесь, что `OK_REDIRECT_URI` настроен правильно
- Проверьте, что redirect URI совпадает с настройками в OK
- Убедитесь, что backend сервер работает и доступен

## Полезные ссылки

- [Документация VK Bridge](https://dev.vk.com/ru/bridge/overview)
- [Документация VK Mini Apps](https://dev.vk.com/ru/mini-apps/overview)
- [Документация OAuth Одноклассников](https://apiok.ru/dev/ext/oauth)
- [Документация VK ID](https://id.vk.com/ru/business/docs)

## Контакты

Если у вас возникли вопросы или проблемы, пожалуйста, обратитесь к документации в папке `docs/` или создайте issue в репозитории проекта.
