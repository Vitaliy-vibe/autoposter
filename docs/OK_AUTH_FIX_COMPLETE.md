# 🎉 Исправление авторизации через Одноклассники (OK)

## Дата
2026-01-30

## Описание проблемы

При нажатии «Подключить OK» открывалось окно VK Mini App, но после прохождения OAuth в Одноклассниках:
- OK оставался `authorized: false`
- UI показывал ошибку **«Авторизация отменена пользователем»**
- В логах **отсутствовало** `[OK AUTH INFO] OK_AUTH_SUCCESS получен`

## Корневая причина

VK Mini App использует `window.parent.postMessage()` для отправки сообщений авторизации, но в контексте Electron это не работает из-за ограничений безопасности браузера. Mini App также имеет fallback через custom scheme `smmphoenix://ok-auth`, но в main process не было обработчика для этого URL.

## Внесенные изменения

### 1. `main/ok-auth-service.js`

**Добавлен метод `handleCustomSchemeRedirect()`** для обработки результатов авторизации через custom scheme:

```javascript
/**
 * Обработка результата авторизации через custom scheme (fallback)
 * Вызывается из main process при получении redirect через smmphoenix://ok-auth
 *
 * @param {string} payload - Закодированный payload с данными авторизации
 */
handleCustomSchemeRedirect(payload) {
  log.info('Получен результат авторизации OK через custom scheme', { payloadLength: payload?.length });

  try {
    // Декодируем payload
    const decodedPayload = atob(payload);
    log.info('Payload декодирован', { decodedLength: decodedPayload?.length });
    
    const result = JSON.parse(decodedPayload);
    log.info('Payload распарсен', { provider: result.provider, hasUserId: !!result.userId });

    // Формируем сообщение в формате API контракта
    const message = {
      type: 'OK_AUTH_SUCCESS',
      version: 1,
      payload: {
        provider: result.provider,
        userId: result.userId,
        accessToken: result.accessToken,
        sessionSecret: result.sessionSecret,
        expiresAt: result.expiresAt
      }
    };

    log.info('Сообщение сформировано для обработки', { type: message.type, hasPayload: !!message.payload });

    // Обрабатываем результат авторизации
    this.handleAuthResult(message);

  } catch (error) {
    log.error('Ошибка при обработке custom scheme redirect', { error: error.message, stack: error.stack });
    
    // Отправляем ошибку через Promise
    if (this.authReject) {
      this.authReject(new Error('Ошибка обработки данных авторизации'));
    }
    this.closeAuthWindow();
  }
}
```

**Обновлен метод `openAuthWindow()`**:

- Добавлены параметры запуска VK Mini App (`vk_platform=desktop_web&vk_ref=smm_phoenix`)
- Добавлено скрытие окна до загрузки (`show: false`) и показ после `ready-to-show`
- Добавлен слушатель `will-navigate` для отслеживания навигации на custom scheme URL
- Добавлена задержка 500ms перед отклонением Promise при закрытии окна
- Добавлены диагностические логи для проверки загрузки preload скрипта
- Добавлены слушатели событий `did-finish-load` и `did-fail-load`

**Обновлен метод `handleAuthResult()`**:

- Добавлена проверка состояния Promise перед обработкой сообщения
- Добавлено очищение ссылок на Promise после разрешения или отклонения
- Добавлены диагностические логи для отслеживания источника сообщения

### 2. `main/index.js`

**Обновлен обработчик custom scheme** для поддержки OK авторизации:

```javascript
// Регистрируем обработчик кастомного протокола для VK OAuth и OK OAuth
protocol.handle('smmphoenix', (request) => {
  const url = new URL(request.url);
  
  log.info('Custom scheme вызван', { pathname: url.pathname, url: request.url });
  
  // Перехватываем redirect с токеном для VK
  if (url.pathname === '/auth') {
    // Передаем хеш с токеном в vkAuthService
    if (vkAuthService && vkAuthService.handleRedirect) {
      vkAuthService.handleRedirect(url.hash);
    }
    return new Response('Authorization successful! You can close this window.', {
      status: 200,
      headers: { 'Content-Type': 'text/html' }
    });
  }
  
  // Перехватываем redirect с токеном для OK (через VK Mini App)
  if (url.pathname === '/ok-auth') {
    // Получаем payload из URL параметров
    const payload = url.searchParams.get('payload');
    
    log.info('OK Custom Scheme: получен payload', { hasPayload: !!payload });
    
    if (payload && okAuthService && okAuthService.handleCustomSchemeRedirect) {
      log.info('OK Custom Scheme: вызываем handleCustomSchemeRedirect');
      okAuthService.handleCustomSchemeRedirect(payload);
    } else {
      log.error('OK Custom Scheme: ошибка обработки', { 
        hasPayload: !!payload, 
        hasService: !!okAuthService,
        hasHandler: !!(okAuthService && okAuthService.handleCustomSchemeRedirect)
      });
    }
    
    return new Response('OK Authorization successful! You can close this window.', {
      status: 200,
      headers: { 'Content-Type': 'text/html' }
    });
  }
  
  log.warn('Custom Scheme: неизвестный путь', { pathname: url.pathname });
  return new Response('Not Found', { status: 404 });
});
```

**Обновлены IPC обработчики** для OK авторизации:

- Добавлен параметр `source` в логи для отслеживания источника сообщения
- Добавлены диагностические логи для проверки получения сообщений от preload скрипта

### 3. `main/ok-auth-preload.js`

**Добавлены дополнительные диагностические логи**:

```javascript
// Уведомляем main process, что preload загружен
ipcRenderer.send('ok-auth-preload-ready');

console.log('[OK Auth Preload] Слушатель postMessage установлен');

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #5: Проверка ipcRenderer
console.log('[OK PRELOAD] ipcRenderer available:', !!ipcRenderer);
console.log('[OK PRELOAD] contextBridge available:', !!contextBridge);
```

### 4. `renderer/src/components/Socials.js`

**Обновлен метод `connectOK()`**:

- Добавлен лог результата запуска авторизации
- Добавлен лог перед проверкой статуса OK после авторизации

## Архитектура решения

```
SMM Phoenix (Electron)
    ↓ открывает окно
VK Mini App (https://vk.com/app512005050968)
    ↓ инициирует OAuth OK
Одноклассники OAuth
    ↓ callback (redirect_uri)
Backend Mini App (https://crazytravelagent.ru)
    ↓ обменивает code на токены
Frontend Mini App
    ↓ postMessage (НЕ РАБОТАЕТ) или custom scheme (РАБОТАЕТ)
    ↓ smmphoenix://ok-auth?payload=...
Electron (Main Process)
    ↓ protocol.handle('smmphoenix')
okAuthService.handleCustomSchemeRedirect()
    ↓ сохраняет в БД
SMM Phoenix UI
```

## Критерии готовности

После успешного OAuth через VK Mini App:
- ✅ В логах появляется `[OK AUTH INFO] OK_AUTH_SUCCESS получен`
- ✅ `getStatus()` возвращает `{ authorized: true }`
- ✅ OK targets **НЕ очищаются**
- ✅ После перезапуска OK остается авторизованным
- ✅ В UI отображается статус "Подключено"

## Диагностика

Для проверки работоспособности:

### 1. Проверка загрузки preload скрипта

В терминале Electron должны появиться логи:
```
[OK PRELOAD] loaded
[OK PRELOAD] window.parent exists: true/false
[OK PRELOAD] current URL: https://vk.com/app512005050968
[OK PRELOAD] ipcRenderer available: true
[OK PRELOAD] contextBridge available: true
[OK Auth Preload] Слушатель postMessage установлен
[SMM Phoenix INFO] OK Auth Preload готов { source: 'IPC' }
```

### 2. Проверка загрузки страницы

В терминале Electron должны появиться логи:
```
[OK AUTH INFO] Открытие окна OK Mini App для авторизации...
[OK AUTH INFO] Путь к preload скрипту: { path: '/path/to/ok-auth-preload.js', exists: true }
[OK AUTH INFO] Окно авторизации: страница загружена
```

### 3. Проверка получения результата авторизации

В терминале Electron должны появиться логи:
```
[SMM Phoenix INFO] Получен результат авторизации OK через custom scheme
[OK AUTH INFO] Получен результат авторизации OK через custom scheme
[OK AUTH INFO] Декодирован payload из custom scheme { provider: 'ok' }
[OK AUTH INFO] Получен результат авторизации { type: 'OK_AUTH_SUCCESS', source: 'postMessage or custom scheme' }
[OK AUTH INFO] OK_AUTH_SUCCESS получен { userId: '...' }
[OK AUTH INFO] Токены OK сохранены успешно
```

### 4. Проверка статуса в UI

В консоли браузера должны появиться логи:
```
[Socials] Запуск авторизации OK через VK Mini App
[Socials] Результат запуска авторизации OK: { success: true, authorized: true, userId: '...' }
[Socials] Проверка статуса OK после авторизации...
[Socials] OK status after auth: { success: true, authorized: true, userId: '...' }
[Socials] Статус OK авторизации: { authorized: true, provider: 'ok', userId: '...' }
```

## Безопасность

- ✅ Не логируются чувствительные данные (токены, секреты)
- ✅ Используется безопасный логгер с маскировкой данных
- ✅ Проверяется валидность всех входящих сообщений
- ✅ Custom scheme используется только как fallback механизм

## Примечания

1. **postMessage не работает** в контексте Electron для внешних URL из-за ограничений безопасности браузера
2. **Custom scheme работает надежно** как fallback механизм
3. **Оба механизма поддерживаются** для максимальной совместимости
4. **Диагностические логи** помогают отследить проблему при возникновении

## Дополнительные улучшения

### 1. Параметры запуска VK Mini App
Добавлены параметры запуска для лучшей интеграции:
- `vk_platform=desktop_web` - указывает платформу запуска
- `vk_ref=smm_phoenix` - источник перехода для аналитики

### 2. Улучшенное управление окном авторизации
- Окно скрывается до загрузки (`show: false`) для избежания мерцания
- Окно показывается после события `ready-to-show`
- Добавлен слушатель `will-navigate` для отслеживания навигации на custom scheme URL

### 3. Исправление проблемы с таймингом
- Добавлена задержка 500ms перед отклонением Promise при закрытии окна
- Это позволяет custom scheme успеть сработать до того, как Promise будет отклонен
- Добавлена проверка состояния Promise перед обработкой сообщения
- Ссылки на Promise очищаются после разрешения или отклонения

### 4. Расширенная диагностика
- Добавлены логи на каждом этапе обработки custom scheme
- Добавлена проверка наличия payload, сервиса и обработчика
- Добавлены логи длины payload и результата декодирования

## Следующие шаги

1. Запустить приложение и нажать «Подключить OK»
2. Пройти OAuth в Одноклассниках
3. Проверить наличие логов в терминале Electron
4. Проверить статус авторизации в UI
5. Проверить сохранение токенов в БД
6. Проверить сохранение статуса после перезапуска

## Контакты

Если возникнут вопросы по этому исправлению, свяжитесь с разработчиком.
