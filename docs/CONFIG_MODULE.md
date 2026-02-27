# Единый конфигурационный модуль SMM Phoenix

**Дата:** 2026-02-24  
**Статус:** ✅ **ВЫПОЛНЕНО**

---

## Резюме

Создан единый конфигурационный модуль `main/config.js` для централизованного управления всеми настройками приложения.

---

## 📁 Структура модуля

```javascript
const config = require('./config');

// Доступ к конфигурации
config.vk.clientId          // VK Client ID
config.ok.secretKey         // OK Secret Key
config.telegram.timeout     // Telegram timeout
config.max.apiBaseUrl       // MAX API URL
config.security.encryptionKey  // Ключ шифрования
```

---

## 🔧 Секции конфигурации

### 1. Общие настройки приложения

```javascript
config.app = {
  name: 'SMM Phoenix',
  version: '0.1.0',
  description: 'Десктопное приложение для автопостинга в социальные сети',
  author: 'SMM Phoenix Team',
  license: 'MIT'
};
```

### 2. Сервер и окружение

```javascript
config.server = {
  port: 3001,
  nodeEnv: 'development',
  isDevelopment: true
};
```

### 3. VK (ВКонтакте)

```javascript
config.vk = {
  clientId: process.env.VK_CLIENT_ID,
  clientSecret: process.env.VK_CLIENT_SECRET,
  redirectUri: 'smmphoenix://auth',
  authUrl: 'https://id.vk.com/authorize',
  scope: 'email,offline',
  apiVersion: '5.131',
  accessToken: process.env.VK_ACCESS_TOKEN,
  userId: process.env.VK_USER_ID,
  miniAppId: '512005050968',
  apiBaseUrl: 'https://api.vk.com/method',
  timeout: 30000
};
```

### 4. OK (Одноклассники)

```javascript
config.ok = {
  appId: process.env.OK_APP_ID,
  publicKey: process.env.OK_PUBLIC_KEY,
  secretKey: process.env.OK_SECRET_KEY,
  redirectUri: process.env.OK_REDIRECT_URI,
  apiBaseUrl: 'https://apiok.ru',
  fapiBaseUrl: 'https://fapi.ok.ru',
  scope: 'VALUABLE_ACCESS',
  timeout: 30000
};
```

### 5. Telegram

```javascript
config.telegram = {
  apiBaseUrl: 'https://api.telegram.org/bot',
  timeout: 30000,
  maxRetries: 3,
  retryDelay: 1000
};
```

### 6. MAX (MAX Messenger)

```javascript
config.max = {
  apiBaseUrl: 'https://platform-api.max.ru',
  timeout: 30000,
  maxRetries: 3,
  retryDelay: 1000,
  rateLimit: 30
};
```

### 7. Безопасность

```javascript
config.security = {
  encryptionKey: process.env.ENCRYPTION_KEY,
  encryptionAlgorithm: 'aes-256-gcm',
  encryptionIvLength: 16,
  rateLimit: 100,
  rateLimitWindow: 60000
};
```

### 8. База данных

```javascript
config.database = {
  filename: 'smm-phoenix.db',
  path: null, // Устанавливается при инициализации
  options: {
    verbose: console.log
  }
};
```

### 9. Логирование

```javascript
config.logging = {
  level: 'info',
  format: 'detailed',
  maskSensitiveData: true,
  sensitiveKeys: ['token', 'password', 'secret', 'accessToken']
};
```

### 10. Планировщик

```javascript
config.scheduler = {
  defaultInterval: 60000,
  minInterval: 30000,
  maxInterval: 3600000,
  maxConcurrentTasks: 3,
  taskTimeout: 300000,
  maxRetries: 3,
  retryDelay: 5000
};
```

### 11. Медиа

```javascript
config.media = {
  storagePath: null,
  maxFileSize: 104857600, // 100 MB
  allowedTypes: ['image/jpeg', 'image/png', 'video/mp4'],
  videoConversion: {
    maxWidth: 1920,
    maxHeight: 1080,
    videoBitrate: 2500,
    format: 'mp4'
  },
  imageConversion: {
    maxWidth: 1920,
    quality: 85,
    format: 'jpeg'
  }
};
```

### 12. UI

```javascript
config.ui = {
  theme: 'light',
  language: 'ru',
  autoStart: false,
  minimizeToTray: true,
  showNotifications: true,
  window: {
    width: 1200,
    height: 800
  }
};
```

---

## 🚀 Использование

### В сервисах Main Process

```javascript
const config = require('./config');

// VK Auth Service
const vkAuthUrl = `${config.vk.authUrl}?client_id=${config.vk.clientId}`;

// OK Publish Service
const okSecretKey = config.ok.secretKey;

// Telegram Auth Service
const telegramApiUrl = `${config.telegram.apiBaseUrl}${botToken}/getMe`;

// MAX Provider
const maxApiUrl = config.max.apiBaseUrl;
```

### Инициализация путей

```javascript
const config = require('./config');

// В main/index.js после app.whenReady()
config.initializePaths(app);

// Теперь доступны пути
console.log(config.paths.userData);
console.log(config.paths.database);
console.log(config.paths.media);
```

### Валидация конфигурации

```javascript
const config = require('./config');

const validation = config.validate();

if (!validation.isValid) {
  console.error('Ошибки конфигурации:', validation.errors);
}

if (validation.warnings.length > 0) {
  console.warn('Предупреждения:', validation.warnings);
}
```

---

## 📁 Изменённые файлы

| Файл | Изменения |
|------|-----------|
| `main/config.js` | ✅ **Создан** — единый конфигурационный модуль |
| `main/vk-auth-service.js` | ✅ Обновлён импорт: `require('./config')` |
| `main/vk-publish-service.js` | ✅ Обновлён импорт: `require('./config')` |
| `main/ok-publish-service.js` | ✅ Обновлён импорт: `require('./config')` |
| `main/vk-config.js` | ❌ **Удалён** — заменён на `config.vk` |

---

## ✅ Преимущества

| До | После |
|----|-------|
| ❌ 3 разных конфига (VK, OK, MAX) | ✅ Единый конфигурационный модуль |
| ❌ Дублирование настроек | ✅ Централизованное управление |
| ❌ Нет валидации | ✅ Есть метод `validate()` |
| ❌ Нет документации | ✅ Полная документация |
| ❌ Сложно тестировать | ✅ Легко мокировать |

---

## 🔒 Безопасность

### Чувствительные данные

Все чувствительные данные хранятся в `.env` файле:

```env
VK_CLIENT_ID=...
VK_CLIENT_SECRET=...
VK_ACCESS_TOKEN=...
OK_APP_ID=...
OK_SECRET_KEY=...
ENCRYPTION_KEY=...
```

### Маскирование в логах

```javascript
config.logging.maskSensitiveData = true;
config.logging.sensitiveKeys = ['token', 'password', 'secret', 'accessToken'];
```

---

## 📊 Методы

### `initializePaths(app)`

Инициализирует пути к директориям приложения.

```javascript
config.initializePaths(app);
// config.paths.userData, config.paths.database, config.paths.media
```

### `validate()`

Валидирует конфигурацию.

```javascript
const result = config.validate();
// { isValid: boolean, errors: [], warnings: [] }
```

### `getPlatformConfig(platform)`

Получает конфигурацию платформы.

```javascript
const vkConfig = config.getPlatformConfig('vk');
const okConfig = config.getPlatformConfig('ok');
```

### `isDevelopment()` / `isProduction()`

Проверка окружения.

```javascript
if (config.isDevelopment()) {
  console.log('Development mode');
}
```

---

## 📚 Ссылки

- [`main/config.js`](../main/config.js) — конфигурационный модуль
- [`.env`](../.env) — переменные окружения
- [`docs/AUDIT_FIXES_COMPLETE.md`](AUDIT_FIXES_COMPLETE.md) — отчёт об исправлениях

---

**Создано:** 2026-02-24  
**Версия:** 1.0
