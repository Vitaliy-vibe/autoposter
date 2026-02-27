# Глобальный обработчик ошибок Renderer Process

**Дата:** 2026-02-24  
**Статус:** ✅ **ВЫПОЛНЕНО**

---

## Резюме

Добавлен глобальный обработчик ошибок для Renderer Process (React) с централизованным логированием и отправкой ошибок в Main Process.

---

## 📁 Созданные файлы

| Файл | Назначение |
|------|-----------|
| `renderer/src/utils/error-handler.js` | Глобальный обработчик ошибок |
| `renderer/src/index.js` | Инициализация обработчика |
| `main/index.js` | IPC handlers для приёма ошибок |
| `main/preload.js` | API для отправки ошибок |

---

## 🔧 Компоненты системы

### 1. Error Handler (`renderer/src/utils/error-handler.js`)

**Функции:**

```javascript
// Инициализация глобальных обработчиков
initGlobalErrorHandlers()

// Обработка ошибок React
handleReactError(error, info)

// Безопасное выполнение кода
safeExecute(fn, context, defaultValue)
safeExecuteAsync(promise, context, defaultValue)
```

**Перехватываемые ошибки:**
- ✅ Глобальные ошибки (`window.onerror`)
- ✅ Необработанные отклонения Promise (`unhandledrejection`)
- ✅ Ошибки в React компонентах
- ✅ Ошибки в console.error

---

### 2. IPC Handlers (`main/index.js`)

**Обработчики:**

```javascript
// Приём ошибок из renderer
ipcMain.on('renderer:error', (event, errorData) => {
  log.error(`[RENDERER ERROR] ${error.message}`, {
    type: error.type,
    stack: error.stack,
    url: error.url
  });
});

// Приём логов из renderer
ipcMain.handle('renderer:log', async (event, level, message) => {
  log.error/warn/info(`[RENDERER ${level}] ${message}`);
});
```

---

### 3. Preload API (`main/preload.js`)

**Методы:**

```javascript
window.electronAPI.log(level, message)
window.electronAPI.reportError(error)
```

---

## 🚀 Использование

### В React компонентах

```javascript
import { handleReactError } from './utils/error-handler';

class ErrorBoundary extends React.Component {
  componentDidCatch(error, info) {
    handleReactError(error, info);
  }
  
  render() {
    return this.props.children;
  }
}
```

### В обычном коде

```javascript
import { safeExecute, safeExecuteAsync } from './utils/error-handler';

// Синхронная операция
const result = safeExecute(() => {
  return riskyOperation();
}, 'MyComponent', null);

// Асинхронная операция
const data = await safeExecuteAsync(
  fetch('/api/data'),
  'DataFetcher',
  []
);
```

### Ручная отправка ошибок

```javascript
// Отправка ошибки в Main Process
window.electronAPI.reportError({
  type: 'CustomError',
  message: 'Что-то пошло не так',
  stack: new Error().stack
});

// Логирование
window.electronAPI.log('error', 'Критическая ошибка');
window.electronAPI.log('warn', 'Предупреждение');
window.electronAPI.log('info', 'Информация');
```

---

## 📊 Формат логов

### Renderer Process

```
[Error Handler ERROR] 2026-02-24T10:00:00.000Z - Глобальная ошибка: Uncaught TypeError
[Error Handler WARN] 2026-02-24T10:00:01.000Z - Необработанное отклонение Promise
```

### Main Process

```
[SMM Phoenix ERROR] 2026-02-24T10:00:00.000Z - [RENDERER ERROR] Uncaught TypeError
  type: 'Error'
  stack: 'TypeError: ...\n  at ...'
  url: 'http://localhost:3000'
  timestamp: '2026-02-24T10:00:00.000Z'

[SMM Phoenix WARN] 2026-02-24T10:00:01.000Z - [RENDERER WARN] Предупреждение
```

---

## 🎛️ Уведомления пользователя

В development режиме ошибки показываются пользователю:

```
┌─────────────────────────────────────────┐
│ ⚠️ Ошибка приложения              ✕    │
│                                         │
│ Uncaught TypeError: Cannot read ...     │
│                                         │
│ 2026-02-24T10:00:00.000Z               │
└─────────────────────────────────────────┘
```

**Автоматическое скрытие:** через 10 секунд

---

## 🔒 Безопасность

### Маскирование чувствительных данных

Все чувствительные данные автоматически маскируются при логировании:

```javascript
// В errorData
{
  token: 'secret123',  // → '***REDACTED***'
  message: 'Error with token'
}
```

### Rate Limiting

IPC запросы защищены rate limiter'ом (100 запросов в минуту).

---

## 📁 Изменённые файлы

| Файл | Изменения |
|------|-----------|
| `renderer/src/utils/error-handler.js` | ✅ **Создан** — глобальный обработчик |
| `renderer/src/index.js` | ✅ Добавлена инициализация `initGlobalErrorHandlers()` |
| `main/index.js` | ✅ Добавлены IPC handlers `renderer:error` и `renderer:log` |
| `main/preload.js` | ✅ Добавлены методы `log()` и `reportError()` |

---

## ✅ Преимущества

| До | После |
|----|-------|
| ❌ Ошибки терялись в браузере | ✅ Все ошибки логируются в Main Process |
| ❌ Нет центрального хранилища | ✅ Централизованное логирование |
| ❌ Сложно отлаживать | ✅ Полная трассировка ошибок |
| ❌ Пользователь не видит ошибок | ✅ Уведомления в development |
| ❌ Нет обработки Promise | ✅ Обработка unhandledrejection |

---

## 🧪 Тестирование

### Проверка инициализации

```javascript
// В консоли браузера (F12)
import { initGlobalErrorHandlers } from './utils/error-handler';
initGlobalErrorHandlers();
console.log('Обработчики инициализированы');
```

### Проверка перехвата ошибок

```javascript
// Вызвать ошибку
throw new Error('Тестовая ошибка');

// Или необработанное отклонение
Promise.reject(new Error('Тестовое отклонение'));
```

### Проверка логов в Main Process

```bash
# Запустить приложение
npm run dev

# В консоли Main Process искать:
[RENDERER ERROR] ...
```

---

## 📚 Ссылки

- [`renderer/src/utils/error-handler.js`](../renderer/src/utils/error-handler.js) — обработчик ошибок
- [`docs/CENTRALIZED_LOGGING.md`](CENTRALIZED_LOGGING.md) — централизованное логирование
- [`docs/FINAL_SUMMARY_REPORT.md`](FINAL_SUMMARY_REPORT.md) — итоговый отчёт

---

**Создано:** 2026-02-24  
**Версия:** 1.0
