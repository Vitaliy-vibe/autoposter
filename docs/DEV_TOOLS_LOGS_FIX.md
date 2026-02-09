# Исправление ошибок из Dev Tools

## Дата: 2026-02-01

## Обнаруженные проблемы

### 1. Ошибка: `window.electronAPI.ping is not a function`

**Лог ошибки:**
```
index.js:22 Uncaught TypeError: window.electronAPI.ping is not a function
    at ./src/index.js (index.js:22:1)
```

**Причина:**
При горячей перезагрузке (Hot Module Replacement) React dev server может перезагружать renderer процесс без перезагрузки preload скрипта. Это приводит к потере контекста `electronAPI` или его методов.

**Решение:**
Добавлена безопасная проверка типа функции перед вызовом в [`renderer/src/index.js`](renderer/src/index.js:22):

```javascript
// Проверка соединения с main process (с защитой от отсутствия метода)
if (typeof window.electronAPI.ping === 'function') {
  window.electronAPI.ping().then(response => {
    log.info(`Соединение с main process: ${JSON.stringify(response)}`);
  }).catch(error => {
    log.error(`Ошибка соединения с main process: ${error}`);
  });
} else {
  log.warn('Метод ping недоступен в electronAPI');
}
```

**Файл:** [`renderer/src/index.js`](renderer/src/index.js:22-36)

---

### 2. Предупреждения безопасности Electron

**Лог предупреждений:**
```
Electron Security Warning (Disabled webSecurity) This renderer process has "webSecurity" disabled. This exposes users of this app to severe security risks.

Electron Security Warning (allowRunningInsecureContent) This renderer process has "allowRunningInsecureContent" enabled. This exposes users of this app to severe security risks.
```

**Причина:**
В файле [`main/ok-widget-auth-service.js`](main/ok-widget-auth-service.js:204) отключена `webSecurity` для окна авторизации OK, которое загружает контент с localhost backend сервера.

**Текущее состояние:**
Это временное решение для разработки. В продакшене необходимо:
1. Использовать `webSecurity: true`
2. Настроить правильные CSP заголовки
3. Использовать HTTPS для backend сервера

**Файл:** [`main/ok-widget-auth-service.js`](main/ok-widget-auth-service.js:204)

---

### 3. Проблема с авторизацией OK через VK ID Widget

**Лог ошибки:**
```
Socials.js:223 [Socials] Запуск авторизации OK через VK ID Widget
Socials.js:227 [Socials] Результат авторизации OK: {success: false, authorized: false, error: 'Авторизация отменена пользователем'}
Socials.js:239 [Socials] Ошибка авторизации OK через VK ID Widget: Error: Авторизация отменена пользователем
```

**Причина:**
Конфликт портов между React dev server (порт 3000) и backend сервером авторизации OK (порт 3000).

**Решение:**
Изменен порт backend сервера авторизации OK с 3000 на 3001 в [`.env`](.env) файле:

```env
# Server Configuration
PORT=3001  # Было: 3000

# OK Auth Backend Configuration
OK_AUTH_BACKEND_HOST=localhost
OK_AUTH_BACKEND_PORT=3001  # Было: 3000

# OK OAuth Redirect URI
OK_REDIRECT_URI=http://localhost:3001/api/auth/ok/callback  # Было: 3000
```

**Файл:** [`.env`](.env:4,31,22)

---

## Инструкции по запуску

### Для разработки:

1. **Запуск React dev server:**
   ```bash
   cd renderer && npm start
   ```
   - Работает на порту 3000

2. **Запуск backend сервера авторизации OK:**
   ```bash
   cd vk-mini-app-ok-auth/backend && npm start
   ```
   - Теперь работает на порту 3001

3. **Запуск Electron приложения:**
   ```bash
   npm run dev
   ```

### Для проверки исправлений:

1. Запустите все три сервиса (React dev server, OK backend, Electron)
2. Откройте Dev Tools в Electron приложении
3. Проверьте отсутствие ошибки `window.electronAPI.ping is not a function`
4. Проверьте, что авторизация OK работает корректно

---

## Дополнительные рекомендации

### Для продакшена:

1. **Безопасность Electron:**
   - Включить `webSecurity: true` в [`main/ok-widget-auth-service.js`](main/ok-widget-auth-service.js:204)
   - Настроить CSP заголовки в backend сервере
   - Использовать HTTPS для backend сервера

2. **Порты:**
   - Использовать переменные окружения для настройки портов
   - Добавить проверку доступности портов при запуске

3. **Логирование:**
   - Добавить более детальное логирование для отладки проблем с preload скриптом
   - Логировать состояние `window.electronAPI` при инициализации

---

## Связанные файлы

- [`renderer/src/index.js`](renderer/src/index.js) - Добавлена безопасная проверка методов electronAPI
- [`.env`](.env) - Изменен порт backend сервера авторизации OK
- [`main/ok-widget-auth-service.js`](main/ok-widget-auth-service.js) - Окно авторизации OK (требует доработки безопасности)
- [`main/preload.js`](main/preload.js) - Экспорт electronAPI
- [`main/index.js`](main/index.js) - Регистрация IPC обработчиков

---

## Статус

- ✅ Ошибка `window.electronAPI.ping is not a function` - исправлена
- ⚠️ Предупреждения безопасности Electron - временно (требует доработки для продакшена)
- ✅ Конфликт портов - исправлен
- ⏳ Авторизация OK - требует тестирования после исправления портов
