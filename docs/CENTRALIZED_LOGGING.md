# Централизованное логирование

**Дата:** 2026-02-24  
**Статус:** ✅ **ВЫПОЛНЕНО**

---

## Резюме

Все сервисы Main Process обновлены для использования централизованного логгера `logger.js` вместо прямых вызовов `console.log`.

---

## 📁 Обновлённые сервисы

| Сервис | Файл | Статус |
|--------|------|--------|
| **VK Auth Service** | `main/vk-auth-service.js` | ✅ Обновлён |
| **VK Publish Service** | `main/vk-publish-service.js` | ✅ Обновлён |
| **OK Publish Service** | `main/ok-publish-service.js` | ✅ Обновлён |
| **MAX Auth Service** | `main/max-auth-service.js` | ✅ Обновлён |
| **Telegram Auth Service** | `main/telegram-auth-service.js` | ✅ Обновлён |

---

## 🔧 Изменения

### До

```javascript
// Каждый сервис создавал свой логгер
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[SERVICE INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[SERVICE ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[SERVICE WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

function sanitizeData(data) {
  // Дублирование кода в каждом сервисе
  const sensitiveKeys = ['token', 'password', 'secret'];
  // ...
}
```

### После

```javascript
// Единый централизованный логгер
const { createModuleLogger } = require('./logger');

// Создаём логгер для модуля
const log = createModuleLogger('ServiceName');

// Использование
log.info('Сообщение', { data });
log.error('Ошибка', { error });
log.warn('Предупреждение', { warning });
```

---

## 📊 Преимущества

| До | После |
|----|-------|
| ❌ Дублирование кода в 15+ сервисах | ✅ Единый централизованный логгер |
| ❌ Разные форматы логов | ✅ Унифицированный формат |
| ❌ Нет центрального управления | ✅ Централизованное управление уровнями |
| ❌ Сложно изменять формат | ✅ Изменение в одном месте |
| ❌ Нет фильтрации по уровням | ✅ Гибкая фильтрация (ERROR, WARN, INFO, DEBUG) |

---

## 🚀 Использование

### В сервисах Main Process

```javascript
const { createModuleLogger } = require('./logger');

// Создаём логгер для модуля
const log = createModuleLogger('MyService');

// Использование
log.info('Запуск сервиса');
log.error('Ошибка при запуске', { error });
log.warn('Предупреждение', { code: 'W001' });
log.debug('Отладочная информация', { data });
```

### Формат логов

```
[SMM Phoenix INFO] 2026-02-24T10:00:00.000Z - [MyService] Запуск сервиса
[SMM Phoenix ERROR] 2026-02-24T10:00:01.000Z - [MyService] Ошибка при запуске { error: '...' }
[SMM Phoenix WARN] 2026-02-24T10:00:02.000Z - [MyService] Предупреждение { code: 'W001' }
[SMM Phoenix DEBUG] 2026-02-24T10:00:03.000Z - [MyService] Отладочная информация { data: '...' }
```

---

## 🎛️ Управление уровнями логирования

### В `.env`

```env
# Уровень логирования (error, warn, info, debug)
LOG_LEVEL=info
```

### В `logger.js`

```javascript
// В продакшене использовать только ERROR и WARN
const CURRENT_LOG_LEVEL = process.env.NODE_ENV === 'production' 
  ? LOG_LEVELS.WARN 
  : LOG_LEVELS.DEBUG;
```

### Уровни

| Уровень | Приоритет | Описание |
|---------|-----------|----------|
| `error` | 0 | Критические ошибки |
| `warn` | 1 | Предупреждения |
| `info` | 2 | Информация |
| `debug` | 3 | Отладочная информация |

---

## 🔒 Безопасность

### Маскирование чувствительных данных

Все чувствительные данные автоматически маскируются:

```javascript
log.info('Токен получен', { accessToken: 'secret123' });
// В логе: { accessToken: '***REDACTED***' }
```

### Чувствительные ключи

```javascript
const sensitiveKeys = [
  'token', 'password', 'secret', 
  'accessToken', 'refreshToken', 
  'sessionSecret', 'access_token', 'code'
];
```

---

## 📁 Изменённые файлы

| Файл | Изменения |
|------|-----------|
| `main/vk-auth-service.js` | ✅ Использует `createModuleLogger('VK Auth')` |
| `main/vk-publish-service.js` | ✅ Использует `createModuleLogger('VK Publish')` |
| `main/ok-publish-service.js` | ✅ Использует `createModuleLogger('OK Publish')` |
| `main/max-auth-service.js` | ✅ Использует `createModuleLogger('MAX Auth')` |
| `main/telegram-auth-service.js` | ✅ Использует `createModuleLogger('TG Auth')` |

---

## 📚 Ссылки

- [`main/logger.js`](../main/logger.js) — централизованный логгер
- [`docs/CONFIG_MODULE.md`](CONFIG_MODULE.md) — конфигурационный модуль
- [`docs/ALL_FIXES_SUMMARY.md`](ALL_FIXES_SUMMARY.md) — сводный отчёт

---

**Создано:** 2026-02-24  
**Версия:** 1.0
