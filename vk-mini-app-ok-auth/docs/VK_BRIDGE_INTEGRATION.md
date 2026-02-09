# VK Bridge Интеграция для VK Mini Apps

## Обзор

Данный документ описывает интеграцию VK Bridge в приложение SMM Phoenix - OK Auth Bridge для прохождения модерации VK Mini Apps.

## Требования модерации

Согласно требованиям модерации VK Mini Apps, приложение должно:

1. **Подключить JavaScript библиотеку VK Bridge**
2. **Корректно вызывать событие `VKWebAppInit` при запуске**

## Реализованная интеграция

### 1. Подключение VK Bridge

Библиотека VK Bridge подключена в [`index.html`](../frontend/index.html:9):

```html
<script src="https://unpkg.com/@vkontakte/vk-bridge/dist/browser.min.js"></script>
```

**Важно:** Скрипт загружается как можно раньше в `<head>` для гарантии доступности при инициализации.

### 2. Синхронная инициализация VK Bridge

Событие `VKWebAppInit` вызывается синхронно в конструкторе класса [`OKAuthApp`](../frontend/app.js:28):

```javascript
initVKBridgeSync() {
  try {
    if (typeof vkBridge !== 'undefined' && vkBridge) {
      this.isVKBridgeAvailable = true;
      console.log('[VK Bridge] Доступен');

      // Отправляем событие инициализации СИНХРОННО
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
    this.isVKBridgeAvailable = false;
  }
}
```

**Ключевые моменты:**
- Метод вызывается в конструкторе до любой другой логики
- Используется синхронный вызов без `await` для максимальной скорости
- Добавлена обработка ошибок для предотвращения сбоев
- Логирование всех операций для отладки

### 3. Получение параметров запуска

Метод [`getLaunchParams()`](../frontend/app.js:95) получает параметры запуска приложения:

```javascript
async getLaunchParams() {
  if (!this.isVKBridgeAvailable) return null;

  try {
    const data = await vkBridge.send('VKWebAppGetLaunchParams');
    console.log('[VK Bridge] Параметры запуска получены:', data);
    this.launchParams = data;
    return data;
  } catch (error) {
    console.error('[VK Bridge] Ошибка получения параметров запуска:', error);
    return null;
  }
}
```

### 4. Изменение размера окна

Метод [`resizeWindow()`](../frontend/app.js:123) позволяет динамически изменять размер окна:

```javascript
async resizeWindow(params) {
  if (!this.isVKBridgeAvailable) return false;

  try {
    const data = await vkBridge.send('VKWebAppResizeWindow', params);
    console.log('[VK Bridge] Размер окна изменен:', data);
    return true;
  } catch (error) {
    console.error('[VK Bridge] Ошибка изменения размера окна:', error);
    return false;
  }
}
```

Автоматическая настройка размера выполняется в методе [`adjustWindowSize()`](../frontend/app.js:179):

```javascript
async adjustWindowSize() {
  if (!this.isVKBridgeAvailable) return;

  try {
    const height = document.body.scrollHeight;
    await this.resizeWindow({ height });
    console.log('[VK Bridge] Размер окна настроен:', height);
  } catch (error) {
    console.error('[VK Bridge] Ошибка настройки размера окна:', error);
  }
}
```

### 5. Настройки вида

Метод [`setViewSettings()`](../frontend/app.js:135) применяет настройки вида приложения:

```javascript
async setViewSettings(params) {
  if (!this.isVKBridgeAvailable) return false;

  try {
    const data = await vkBridge.send('VKWebAppSetViewSettings', params);
    console.log('[VK Bridge] Настройки вида применены:', data);
    return true;
  } catch (error) {
    console.error('[VK Bridge] Ошибка настройки вида:', error);
    return false;
  }
}
```

Применяется при инициализации:

```javascript
await this.setViewSettings({
  status_bar_style: 'light',
  action_bar_style: 'light'
});
```

### 6. Обработка событий VK Bridge

Метод [`subscribeToVKBridgeEvents()`](../frontend/app.js:67) подписывается на события VK Bridge:

```javascript
subscribeToVKBridgeEvents() {
  if (!this.isVKBridgeAvailable) return;

  try {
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

    console.log('[VK Bridge] Подписка на события выполнена');
  } catch (error) {
    console.error('[VK Bridge] Ошибка подписки на события:', error);
  }
}
```

### 7. Открытие внешних URL

Метод [`openAuthWindow()`](../frontend/app.js:229) использует `VKWebAppOpenExternalURL`:

```javascript
openAuthWindow(authUrl) {
  if (this.isVKBridgeAvailable) {
    try {
      vkBridge.send('VKWebAppOpenExternalURL', { url: authUrl })
        .then((data) => {
          console.log('[VK Bridge] Внешний URL открыт:', data);
        })
        .catch((error) => {
          console.error('[VK Bridge] Ошибка открытия внешнего URL:', error);
          this.openAuthWindowFallback(authUrl);
        });
    } catch (error) {
      console.error('[VK Bridge] Критическая ошибка:', error);
      this.openAuthWindowFallback(authUrl);
    }
  } else {
    this.openAuthWindowFallback(authUrl);
  }
}
```

### 8. Поддержка тем VK Mini Apps

CSS переменные для тем определены в [`style.css`](../frontend/style.css:4):

```css
:root {
  --background-color: #f5f5f5;
  --container-background: #ffffff;
  --text-color: #333333;
  /* ... */
}

[scheme="dark"] {
  --background-color: #1a1a1a;
  --container-background: #2a2a2a;
  --text-color: #ffffff;
  /* ... */
}
```

Применение темы в [`applyConfig()`](../frontend/app.js:157):

```javascript
applyConfig() {
  if (!this.appConfig) return;

  if (this.appConfig.scheme) {
    document.documentElement.setAttribute('scheme', this.appConfig.scheme);
    console.log('[VK Bridge] Тема применена:', this.appConfig.scheme);
  }

  if (this.appConfig.app_type) {
    document.body.setAttribute('data-app-type', this.appConfig.app_type);
  }
}
```

### 9. Отправка данных в родительское приложение

Метод [`sendResultToParent()`](../frontend/app.js:283) использует `VKWebAppSendToClient`:

```javascript
sendResultToParent(result) {
  const message = {
    type: "OK_AUTH_SUCCESS",
    version: 1,
    payload: {
      provider: "ok",
      userId: result.userId,
      accessToken: result.accessToken,
      sessionSecret: result.sessionSecret,
      expiresAt: result.expiresAt
    }
  };

  if (this.isVKBridgeAvailable) {
    vkBridge.send('VKWebAppSendToClient', {
      app_id: parseInt(result.userId) || 0,
      data: message
    })
    .then((data) => {
      console.log('[VK Bridge] Результат отправлен успешно:', data);
    })
    .catch((error) => {
      console.error('[VK Bridge] Ошибка отправки результата:', error);
    });
  }
}
```

### 10. Закрытие приложения

Метод [`closeApp()`](../frontend/app.js:418) использует `VKWebAppClose`:

```javascript
async closeApp() {
  if (!this.isVKBridgeAvailable) {
    window.close();
    return;
  }

  try {
    await vkBridge.send('VKWebAppClose');
    console.log('[VK Bridge] Приложение закрыто');
  } catch (error) {
    console.error('[VK Bridge] Ошибка закрытия приложения:', error);
    window.close();
  }
}
```

## Используемые методы VK Bridge

| Метод | Назначение | Где используется |
|-------|-----------|-----------------|
| `VKWebAppInit` | Инициализация приложения | [`initVKBridgeSync()`](../frontend/app.js:28) |
| `VKWebAppGetLaunchParams` | Получение параметров запуска | [`getLaunchParams()`](../frontend/app.js:95) |
| `VKWebAppGetClientVersion` | Получение версии клиента | [`getClientVersion()`](../frontend/app.js:107) |
| `VKWebAppGetConfig` | Получение конфигурации | [`getAppConfig()`](../frontend/app.js:119) |
| `VKWebAppResizeWindow` | Изменение размера окна | [`resizeWindow()`](../frontend/app.js:123) |
| `VKWebAppSetViewSettings` | Настройки вида | [`setViewSettings()`](../frontend/app.js:135) |
| `VKWebAppOpenExternalURL` | Открытие внешнего URL | [`openAuthWindow()`](../frontend/app.js:229) |
| `VKWebAppSendToClient` | Отправка данных клиенту | [`sendResultToParent()`](../frontend/app.js:283) |
| `VKWebAppClose` | Закрытие приложения | [`closeApp()`](../frontend/app.js:418) |

## Обработка событий VK Bridge

| Событие | Назначение | Обработчик |
|---------|-----------|------------|
| `VKWebAppViewHide` | Окно скрыто | [`subscribeToVKBridgeEvents()`](../frontend/app.js:67) |
| `VKWebAppViewRestore` | Окно восстановлено | [`handleViewRestore()`](../frontend/app.js:169) |
| `VKWebAppConfigChanged` | Конфигурация изменена | [`applyConfig()`](../frontend/app.js:157) |

## Fallback механизмы

Приложение включает fallback механизмы для работы без VK Bridge:

1. **Открытие URL**: При ошибке `VKWebAppOpenExternalURL` используется `window.open()`
2. **Отправка данных**: Используются `postMessage` и `localStorage`
3. **Закрытие приложения**: При ошибке используется `window.close()`

## Тестирование

### Локальное тестирование

1. Запустите backend сервер:
   ```bash
   cd vk-mini-app-ok-auth
   npm install:backend
   npm start
   ```

2. Откройте приложение в браузере:
   ```
   http://localhost:3000
   ```

3. Проверьте консоль браузера на наличие логов VK Bridge:
   ```
   [VK Bridge] Доступен
   [VK Bridge] VKWebAppInit отправлен успешно
   ```

### Тестирование в VK Mini Apps

1. Загрузите приложение на хостинг
2. Укажите URL в настройках VK Mini App
3. Откройте приложение в VK
4. Проверьте консоль на наличие логов VK Bridge
5. Убедитесь, что приложение корректно работает

## Проверка перед подачей на модерацию

Перед подачей на модерацию убедитесь:

1. ✅ VK Bridge подключен в `<head>` HTML файла
2. ✅ Событие `VKWebAppInit` вызывается при запуске приложения
3. ✅ Приложение корректно загружается в VK Mini Apps
4. ✅ Нет ошибок в консоли браузера
5. ✅ Все функции приложения работают корректно
6. ✅ Поддерживаются светлая и темная темы
7. ✅ Размер окна адаптируется под контент

## Полезные ссылки

- [VK Bridge Getting Started](https://dev.vk.com/ru/bridge/getting-started)
- [VKWebAppInit](https://dev.vk.com/ru/bridge/VKWebAppInit)
- [VKWebAppGetLaunchParams](https://dev.vk.com/ru/bridge/VKWebAppGetLaunchParams)
- [VKWebAppResizeWindow](https://dev.vk.com/ru/bridge/VKWebAppResizeWindow)
- [VKWebAppSetViewSettings](https://dev.vk.com/ru/bridge/VKWebAppSetViewSettings)
- [VK Mini Apps Rules](https://dev.vk.com/ru/mini-apps-rules)

## Решение проблем

### VK Bridge недоступен

Если VK Bridge недоступен, приложение продолжит работу в обычном режиме. Проверьте:
- Скрипт VK Bridge загружен
- Приложение открыто в контексте VK Mini Apps
- Нет ошибок в консоли

### Ошибка отправки VKWebAppInit

Если возникает ошибка при отправке `VKWebAppInit`:
- Проверьте, что метод вызывается синхронно
- Убедитесь, что VK Bridge загружен перед вызовом
- Проверьте консоль на наличие других ошибок

### Тема не применяется

Если тема не применяется корректно:
- Проверьте, что `appConfig.scheme` получен
- Убедитесь, что CSS переменные определены
- Проверьте, что атрибут `scheme` установлен на `<html>`

## Заключение

Интеграция VK Bridge выполнена в соответствии с требованиями модерации VK Mini Apps. Приложение:

- ✅ Подключает библиотеку VK Bridge
- ✅ Корректно вызывает `VKWebAppInit` при запуске
- ✅ Использует дополнительные методы VK Bridge для улучшения UX
- ✅ Поддерживает темы VK Mini Apps
- ✅ Включает fallback механизмы для работы без VK Bridge
- ✅ Логирует все операции для отладки

Приложение готово к подаче на модерацию.
