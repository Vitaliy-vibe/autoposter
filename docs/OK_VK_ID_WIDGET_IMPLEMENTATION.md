# Реализация авторизации Одноклассники через VK ID Widget

## Дата
2026-02-01

## Обзор

Документация описывает реализацию авторизации на платформе Одноклассники через VK ID Widget (Three-in-One) для приложения SMM Phoenix.

## Документация VK ID

- **VK ID Getting Started**: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started
- **VK ID Widget Three-in-One**: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web

## Созданные файлы

### 1. `renderer/public/ok-auth-widget.html`
HTML-страница с встроенным VK ID Widget для авторизации через Одноклассники.

**Основные функции:**
- Загрузка VK ID SDK
- Инициализация PKCE (Proof Key for Code Exchange)
- Отображение кнопки авторизации OK
- Обработка результата авторизации
- Отправка результата в Electron через IPC

**Конфигурация:**
```javascript
const VK_ID_CONFIG = {
    app: 'YOUR_APP_ID',  // Замените на реальный ID приложения VK ID
    redirectUrl: window.location.href,
    state: 'ok_auth_' + Date.now(),
    scope: 'email',
    codeVerifier: null,
    codeChallenge: null
};
```

### 2. `main/ok-widget-preload.js`
Preload скрипт для окна авторизации OK через VK ID Widget.

**Основные функции:**
- Предоставление безопасного API для renderer процесса
- Отправка результата авторизации в main process через IPC
- Уведомление о готовности preload скрипта

**API:**
```javascript
contextBridge.exposeInMainWorld('electronAPI', {
  sendOKAuthResult: (data) => {
    ipcRenderer.send('ok-widget-auth-result', data);
  }
});
```

### 3. `main/ok-widget-auth-service.js`
Сервис авторизации OK через VK ID Widget.

**Основные функции:**
- Запуск локального HTTP сервера для VK ID Widget
- Открытие модального окна с виджетом авторизации
- Обработка результата авторизации
- Сохранение токенов в БД
- Получение статуса авторизации

**Методы:**
- `startAuth()` - Запуск процесса авторизации
- `getStatus()` - Получение статуса авторизации
- `logout()` - Выход из аккаунта
- `isAuthorized()` - Проверка авторизации

### 4. Обновления в `main/index.js`

**Добавлен импорт:**
```javascript
const okWidgetAuthService = require('./ok-widget-auth-service');
```

**Добавлены IPC обработчики:**
```javascript
// Обработчик результата авторизации OK через VK ID Widget
ipcMain.on('ok-widget-auth-result', (event, message) => {
  okWidgetAuthService.handleAuthResult(message);
});

// Обработчик готовности preload скрипта
ipcMain.on('ok-widget-preload-ready', () => {
  log.info('OK Widget Preload готов');
});

// Запуск авторизации OK через VK ID Widget
ipcMain.handle('ok-widget:auth:start', async () => {
  return await okWidgetAuthService.startAuth();
});

// Получение статуса авторизации OK через VK ID Widget
ipcMain.handle('ok-widget:status:get', async () => {
  return await okWidgetAuthService.getStatus();
});

// Выход из OK через VK ID Widget
ipcMain.handle('ok-widget:logout', async () => {
  return await okWidgetAuthService.logout();
});
```

### 5. Обновления в `main/preload.js`

**Добавлен API для renderer процесса:**
```javascript
okWidget: {
  authStart: () => ipcRenderer.invoke('ok-widget:auth:start'),
  getStatus: () => ipcRenderer.invoke('ok-widget:status:get'),
  logout: () => ipcRenderer.invoke('ok-widget:logout'),
  onAuthSuccess: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('ok-auth-success', listener);
    return () => ipcRenderer.removeListener('ok-auth-success', listener);
  },
  onAuthError: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('ok-auth-error', listener);
    return () => ipcRenderer.removeListener('ok-auth-error', listener);
  }
}
```

## Архитектура решения

```
┌─────────────────────────────────────────────────────────────┐
│                    SMM Phoenix (Electron)                 │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Renderer Process (UI)                            │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │  Socials.js / OKAuthStatus.js            │   │   │
│  │  │  electronAPI.okWidget.authStart()        │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
│                           │                               │
│                           ▼                               │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Main Process                                     │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │  okWidgetAuthService.startAuth()          │   │   │
│  │  │  - Запускает локальный HTTP сервер       │   │   │
│  │  │  - Открывает модальное окно             │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
│                           │                               │
│                           ▼                               │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Auth Window (BrowserWindow)                       │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │  ok-auth-widget.html                      │   │   │
│  │  │  - VK ID SDK                             │   │   │
│  │  │  - VK ID OneTap Widget                   │   │   │
│  │  │  - PKCE инициализация                    │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  │           │                                           │
│  │           │ IPC                                       │
│  │           ▼                                           │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │  ok-widget-preload.js                     │   │   │
│  │  │  - electronAPI.sendOKAuthResult()        │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
│                           │                               │
│                           ▼                               │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  VK ID Widget (в браузере)                         │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │  VK ID OneTap                             │   │   │
│  │  │  - Кнопка авторизации OK                  │   │   │
│  │  │  - Перенаправление на OAuth OK            │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
│                           │                               │
│                           ▼                               │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Одноклассники OAuth                               │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │  - Авторизация пользователя               │   │   │
│  │  │  - Получение access_token                 │   │   │
│  │  │  - Redirect с кодом авторизации          │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
│                           │                               │
│                           ▼                               │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Main Process                                     │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │  okWidgetAuthService.handleAuthResult()   │   │   │
│  │  │  - Валидация данных                      │   │   │
│  │  │  - Сохранение в БД                       │   │   │
│  │  │  - Уведомление renderer                  │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
│                           │                               │
│                           ▼                               │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Database                                         │   │
│  │  ┌─────────────────────────────────────────────┐   │   │
│  │  │  - userId                                │   │   │
│  │  │  - accessToken                           │   │   │
│  │  │  - sessionSecret                         │   │   │
│  │  │  - expiresAt                             │   │   │
│  │  │  - firstName, lastName, email             │   │   │
│  │  └─────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## Инструкция по внедрению

### Шаг 1: Создание приложения VK ID

1. Перейдите на https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started
2. Создайте приложение VK ID
3. Получите `app_id` (Client ID)
4. Настройте Redirect URI:
   - Для локальной разработки: `http://localhost:3000/ok-auth-widget.html`
   - Для production: ваш публичный HTTPS домен

### Шаг 2: Настройка переменных окружения

Добавьте `VK_ID_APP_ID` в `.env` файл или передайте при запуске:

```bash
VK_ID_APP_ID=ваш_app_id
```

Или установите напрямую в коде (менее безопасно):
```javascript
// В renderer/public/ok-auth-widget.html
const VK_ID_CONFIG = {
    app: 'ВАШ_РЕАЛЬНЫЙ_APP_ID',  // Замените на реальный ID
    // ...
};
```

### Шаг 3: Обновление UI компонентов

Для использования нового API в renderer процессе:

```javascript
// В Socials.js или OKAuthStatus.js

// Запуск авторизации
async function connectOK() {
  console.log('[Socials] Запуск авторизации OK через VK ID Widget');
  
  try {
    const result = await window.electronAPI.okWidget.authStart();
    console.log('[Socials] Результат авторизации OK:', result);
    
    if (result.success && result.authorized) {
      // Обновляем UI
      updateOKStatus(true, result.userId, result.firstName, result.lastName);
    }
  } catch (error) {
    console.error('[Socials] Ошибка авторизации OK:', error);
  }
}

// Получение статуса
async function getOKStatus() {
  try {
    const status = await window.electronAPI.okWidget.getStatus();
    console.log('[Socials] Статус OK:', status);
    return status;
  } catch (error) {
    console.error('[Socials] Ошибка получения статуса OK:', error);
    return { authorized: false };
  }
}

// Выход из аккаунта
async function logoutOK() {
  try {
    const result = await window.electronAPI.okWidget.logout();
    console.log('[Socials] Результат выхода OK:', result);
    
    if (result.success) {
      updateOKStatus(false);
    }
  } catch (error) {
    console.error('[Socials] Ошибка выхода OK:', error);
  }
}

// Подписка на события авторизации
useEffect(() => {
  const unsubscribeSuccess = window.electronAPI.okWidget.onAuthSuccess((data) => {
    console.log('[Socials] OK авторизация успешна:', data);
    updateOKStatus(true, data.userId, data.firstName, data.lastName);
  });
  
  const unsubscribeError = window.electronAPI.okWidget.onAuthError((data) => {
    console.error('[Socials] Ошибка авторизации OK:', data);
    showError(data.error || 'Ошибка авторизации');
  });
  
  return () => {
    unsubscribeSuccess();
    unsubscribeError();
  };
}, []);
```

### Шаг 4: Тестирование

1. Запустите приложение:
   ```bash
   npm start
   ```

2. Нажмите кнопку "Подключить OK"

3. Откроется модальное окно с VK ID Widget

4. Нажмите кнопку авторизации OK

5. Пройдите OAuth в Одноклассниках

6. Проверьте логи в терминале:
   ```
   [OK WIDGET AUTH INFO] Запуск авторизации OK через VK ID Widget...
   [OK Widget] Страница загружена
   [OK Widget] VK ID Widget инициализирован
   [OK Widget] Авторизация успешна
   [OK WIDGET AUTH INFO] OK_AUTH_SUCCESS получен
   [OK WIDGET AUTH INFO] Токены OK сохранены успешно
   ```

7. Проверьте статус в UI - должно отобразиться "Подключено"

## Сравнение с текущим подходом (VK Mini App)

| Характеристика | VK Mini App (текущий) | VK ID Widget (новый) |
|---------------|----------------------|---------------------|
| Сложность | Высокая | Низкая |
| Внешние зависимости | Требуется VK Mini App + Backend | Только VK ID SDK |
| Развертывание | Требует публичный HTTPS домен | Не требуется |
| Custom scheme | Требуется | Не требуется |
| postMessage | Не работает в Electron | Не требуется |
| OAuth 2.0 | Да | Да |
| PKCE | Нет | Да |
| Безопасность | Средняя | Высокая |
| Поддержка OK | Через Mini App | Нативная |
| Надежность | Средняя | Высокая |

## Преимущества нового подхода

1. **Простота** - один виджет вместо сложной архитектуры
2. **Безопасность** - OAuth 2.0 с PKCE
3. **Надежность** - официальный виджет от VK
4. **Без внешних зависимостей** - не требует отдельного backend
5. **Нативная поддержка OK** - встроенная авторизация через Одноклассники
6. **Простое развертывание** - не требует публичного домена

## Критерии готовности

После успешной авторизации через VK ID Widget:

- ✅ В логах появляется `[OK WIDGET AUTH INFO] OK_AUTH_SUCCESS получен`
- ✅ `getStatus()` возвращает `{ authorized: true }`
- ✅ Токены сохраняются в БД
- ✅ После перезапуска OK остается авторизованным
- ✅ В UI отображается статус "Подключено"
- ✅ Публикация постов работает корректно

## Диагностика

### Проверка загрузки preload скрипта

В терминале Electron должны появиться логи:
```
[OK Widget Preload] loaded
[OK Widget Preload] API exposed to renderer
[OK Widget Preload] contextBridge available: true
[OK Widget Preload] ipcRenderer available: true
[Main Process] OK Widget Preload готов
```

### Проверка загрузки страницы виджета

В терминале Electron должны появиться логи:
```
[OK WIDGET AUTH INFO] Запуск локального сервера...
[OK WIDGET AUTH INFO] Локальный сервер запущен { port: 3000, url: 'http://localhost:3000/ok-auth-widget.html' }
[OK WIDGET AUTH INFO] Открытие окна авторизации OK с VK ID Widget...
[OK WIDGET AUTH INFO] Окно авторизации: страница загружена
```

### Проверка инициализации виджета

В консоли DevTools окна авторизации должны появиться логи:
```
[OK Widget] Страница загружена
[OK Widget] URL: http://localhost:3000/ok-auth-widget.html
[OK Widget] electronAPI доступен: true
[OK Widget] PKCE инициализирован
[OK Widget] Инициализация VK ID Widget...
[OK Widget] VK ID Widget инициализирован
```

### Проверка результата авторизации

В терминале Electron должны появиться логи:
```
[Main Process] Получен результат авторизации OK через VK ID Widget
[OK WIDGET AUTH INFO] Получен результат авторизации OK
[OK WIDGET AUTH INFO] OK_AUTH_SUCCESS получен
[OK WIDGET AUTH INFO] Сохранение токенов OK в БД...
[OK WIDGET AUTH INFO] Токены OK сохранены
```

## Безопасность

- ✅ Используется OAuth 2.0 с PKCE
- ✅ Не логируются чувствительные данные (токены, секреты)
- ✅ Валидация всех входящих сообщений
- ✅ Безопасный логгер с маскированием данных
- ✅ Контекст изоляция в Electron
- ✅ Local server работает только на localhost

## Устранение неполадок

### Проблема: VK ID SDK не загружен

**Решение:** Проверьте подключение к интернету и доступность `https://unpkg.com/@vkid/sdk@latest/dist/vkid-sdk.js`

### Проблема: electronAPI не доступен

**Решение:** Проверьте, что preload скрипт загружен корректно. В консоли DevTools окна авторизации должен быть лог `[OK Widget Preload] loaded`

### Проблема: Локальный сервер не запускается

**Решение:** Убедитесь, что порт 3000 не занят другим приложением. При необходимости измените порт в коде.

### Проблема: Redirect URI не совпадает

**Решение:** Убедитесь, что Redirect URI в настройках приложения VK ID совпадает с URL локального сервера.

### Проблема: Авторизация не проходит

**Решение:** 
1. Проверьте, что `VK_ID_APP_ID` установлен корректно
2. Проверьте настройки приложения VK ID
3. Проверьте логи в терминале и DevTools

## Дополнительные ресурсы

- **Документация VK ID**: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/getting-started
- **VK ID Widget Three-in-One**: https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web
- **OAuth 2.0 PKCE**: https://oauth.net/2/pkce/
- **Electron Security**: https://www.electronjs.org/docs/latest/tutorial/security

## Следующие шаги

1. Создать приложение VK ID и получить `app_id`
2. Настроить переменные окружения
3. Обновить UI компоненты для использования нового API
4. Протестировать авторизацию
5. Удалить старые файлы VK Mini App (если новый подход работает)
6. Обновить документацию

## Контакты

Если возникнут вопросы по этой реализации, свяжитесь с разработчиком.
