# MAX Bot API Integration - Архитектура и Руководство

## 1. Причина ошибки

**Проблема:** Ошибка "Не удалось получить информацию о боте" возникала из-за того, что [`max-bot-service.js`](../main/max-bot-service.js) использовал прямые `fetch()` запросы к MAX API вместо официального SDK `@maxhub/max-bot-api`.

**Решение:** Создан новый [`MaxAuthService`](../main/max-auth-service.js) который использует официальный SDK и метод `bot.api.getMyInfo()` для валидации токена.

---

## 2. Архитектурное объяснение

### MAX Bot API vs MAX WebApp / Bridge

| Компонент | Где работает | Назначение |
|------------|--------------|-------------|
| **MAX Bot API** | Node.js (server-to-server) | Автопостинг, управление ботами, отправка сообщений |
| **MAX WebApp** | Веб-приложения, bridge | Пользовательский интерфейс внутри MAX |

**Ключевое ограничение:** MAX Bot API **НЕЛЬЗЯ** вызывать из:
- React / Browser
- Electron Renderer Process
- WebApp / Bridge

Bot API работает **только** из Node.js (Electron Main Process или backend).

### Почему WebApp не может проверять токен бота

1. **Безопасность:** Токен бота даёт полные права управления ботом. Вызов API из браузера раскрывает токен в network tab.
2. **CORS:** MAX Bot API не поддерживает CORS запросы из браузера.
3. **Архитектура:** WebApp предназначен для пользовательского интерфейса, а не для server-to-server операций.

---

## 3. Схема взаимодействия

```
┌─────────────────────────────────────────────────────────────────┐
│                     React UI (Renderer)                      │
│  MaxAuthStatus.js → window.electronAPI.max.saveToken()      │
└───────────────────────────────┬─────────────────────────────┘
                                │ IPC
                                ↓
┌─────────────────────────────────────────────────────────────────┐
│              Electron Main Process (Node.js)                   │
│  main/index.js → ipcMain.handle('max:saveToken')          │
│         ↓                                                   │
│  maxAuthService.saveToken()                                   │
│         ↓                                                   │
│  bot.api.getMyInfo() ← @maxhub/max-bot-api                │
└───────────────────────────────┬─────────────────────────────┘
                                │ HTTPS
                                ↓
┌─────────────────────────────────────────────────────────────────┐
│                    MAX Bot API                              │
│              platform-api.max.ru                              │
└─────────────────────────────────────────────────────────────────┘
```

### Поток данных

1. **UI:** Пользователь вводит токен в [`MaxAuthStatus`](../renderer/src/components/MaxAuthStatus.js)
2. **IPC:** React вызывает `window.electronAPI.max.saveToken(token, botName)`
3. **Main Process:** [`main/index.js`](../main/index.js) обрабатывает `ipcMain.handle('max:saveToken')`
4. **Auth Service:** [`maxAuthService`](../main/max-auth-service.js) вызывает `bot.api.getMyInfo()`
5. **MAX API:** Валидация токена и возврат информации о боте
6. **Database:** Токен сохраняется в SQLite через [`databaseService`](../main/database-service.js)

---

## 4. Код

### 4.1 MaxAuthService.js

```javascript
const { Bot } = require('@maxhub/max-bot-api');
const databaseService = require('./database-service');

class MaxAuthService {
  constructor() {
    this.bot = null;
    this.API_TIMEOUT = 30000;
  }

  createBot(token) {
    return new Bot(token);
  }

  async validateToken(token) {
    const bot = this.createBot(token);
    
    const getMyInfoPromise = bot.api.getMyInfo();
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Timeout')), this.API_TIMEOUT);
    });

    const botInfo = await Promise.race([getMyInfoPromise, timeoutPromise]);

    if (!botInfo || !botInfo.user_id) {
      return { success: false, error: 'Не удалось получить информацию о боте' };
    }

    return {
      success: true,
      bot: {
        id: String(botInfo.user_id),
        name: botInfo.name || 'MAX Bot',
        username: botInfo.username
      }
    };
  }

  async saveToken(token, botName = null) {
    const validation = await this.validateToken(token);
    
    if (!validation.success) {
      return { success: false, error: validation.error };
    }

    const tokenData = {
      accessToken: token,
      refreshToken: null,
      expiresAt: null,
      userId: validation.bot.id,
      firstName: botName || validation.bot.name,
      lastName: null,
      provider: 'max',
      createdAt: new Date().toISOString()
    };

    await databaseService.saveToken('max', tokenData);
    
    return {
      success: true,
      botId: tokenData.userId,
      botName: tokenData.firstName
    };
  }

  async getStatus() {
    const isAuth = await this.isAuthorized();
    
    if (!isAuth) {
      return { authorized: false, botId: null, botName: null, error: null, platform: 'max' };
    }

    const botInfo = await this.getBotInfo();
    
    if (!botInfo) {
      return {
        authorized: false,
        botId: null,
        botName: null,
        error: 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.',
        platform: 'max'
      };
    }

    return {
      authorized: true,
      botId: botInfo.id,
      botName: botInfo.name,
      error: null,
      platform: 'max'
    };
  }

  async logout() {
    await databaseService.deleteToken('max');
    return { success: true };
  }
}

module.exports = new MaxAuthService();
```

### 4.2 Node-скрипт проверки токена

Файл: [`scripts/validate-max-token.js`](../scripts/validate-max-token.js)

**Использование:**

```bash
# Через переменную окружения
MAX_BOT_TOKEN=ваш_токен node scripts/validate-max-token.js

# Или через .env файл
echo "MAX_BOT_TOKEN=ваш_токен" > .env
node scripts/validate-max-token.js
```

**Пример вывода:**

```
========================================
  MAX Bot Token Validator
========================================

[INFO] Проверка токена { token: 'abcd...1234' }
[INFO] Запрос к MAX API: getMyInfo()
[INFO] ✅ Токен валиден! { botId: 123456, botName: 'My Bot' }

========================================
  Результат валидации
========================================

✅ Статус: УСПЕХ

Информация о боте:
  ID:          123456
  Имя:         My Bot
  Username:     my_bot
  Тип:         Бот

Токен корректен и готов к использованию.
```

### 4.3 IPC Handler (main/index.js)

```javascript
const maxAuthService = require('./max-auth-service');

ipcMain.handle('max:saveToken', async (event, token, botName) => {
  const check = rateLimiter.check('max:saveToken');
  if (!check.allowed) {
    return { success: false, error: 'Rate limit exceeded' };
  }

  try {
    const result = await maxAuthService.saveToken(token, botName);
    return { success: true, botId: result.botId, botName: result.botName };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:getStatus', async () => {
  try {
    const status = await maxAuthService.getStatus();
    return { success: true, ...status };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('max:logout', async () => {
  try {
    await maxAuthService.logout();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
```

### 4.4 React вызов (MaxAuthStatus.js)

```javascript
const MaxAuthStatus = () => {
  const [status, setStatus] = useState({
    authorized: false,
    botId: null,
    botName: null,
    error: null,
    loading: true
  });

  const handleSaveToken = async () => {
    const result = await window.electronAPI.max.saveToken(tokenInput, botNameInput);
    
    if (result.success) {
      await loadStatus();
    } else {
      setStatus(prev => ({ ...prev, error: result.error }));
    }
  };

  const loadStatus = async () => {
    const result = await window.electronAPI.max.getStatus();
    
    if (result.success) {
      setStatus({
        authorized: result.authorized,
        botId: result.botId,
        botName: result.botName,
        error: result.error,
        loading: false
      });
    }
  };

  // ... UI рендеринг
};
```

---

## 5. Checklist для разработчика

- [x] Использовать `@maxhub/max-bot-api` вместо прямых fetch запросов
- [x] Вызывать `bot.api.getMyInfo()` для валидации токена
- [x] MAX Bot API вызывать только из Node.js (Electron Main Process)
- [x] НЕ вызывать MAX API из React / Renderer
- [x] Использовать IPC для общения между UI и Main Process
- [x] Маскировать токены в логах
- [x] Обрабатывать таймауты и ошибки сети
- [x] Сохранять токены в SQLite через databaseService
- [x] Использовать Rate Limiter для IPC handlers

---

## 6. Production-советы (Webhook)

### Текущая архитектура: Long Polling

[`maxProvider`](../main/max-provider.js) использует Long Polling для получения событий:

```javascript
async pollEvents() {
  const url = `${this.apiBaseUrl}/events`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Authorization': this.token }
  });
  // Обработка событий...
}
```

**Плюсы Long Polling:**
- Простота реализации
- Работает без внешнего сервера

**Минусы Long Polling:**
- Высокая нагрузка на сеть
- Задержки в доставке сообщений
- Не масштабируется

### Переход на Webhook

#### Где должен жить webhook

Webhook должен быть на **внешнем сервере** с публичным IP и HTTPS:

```
┌─────────────────────────────────────────────────────────────┐
│                   MAX Platform                         │
│  При отправке сообщения → POST на webhook URL           │
└───────────────────────┬─────────────────────────────────┘
                        │ HTTPS POST
                        ↓
        ┌───────────────────────────────┐
        │  Внешний Webhook Server     │
        │  (Node.js + Express)        │
        │  - Обработка событий        │
        │  - Сохранение в очередь     │
        │  - Отправка в Electron     │
        └───────────┬───────────────┘
                    │ WebSocket / SSE
                    ↓
        ┌───────────────────────────────┐
        │  Electron Desktop App       │
        │  - Подписка на события     │
        │  - Обновление UI          │
        └───────────────────────────────┘
```

#### Изменения в архитектуре

1. **Создать внешний webhook server:**

```javascript
// webhook-server.js (внешний сервер)
const express = require('express');
const app = express();

app.post('/webhook/max', express.json(), (req, res) => {
  const event = req.body;
  
  // Сохранить в очередь (Redis, RabbitMQ, PostgreSQL)
  await saveToQueue('max-events', event);
  
  res.sendStatus(200);
});

app.listen(3000, () => {
  console.log('Webhook server listening on port 3000');
});
```

2. **Настроить webhook в MAX:**

```javascript
// При старте приложения
const webhookUrl = 'https://your-server.com/webhook/max';
await bot.api.setWebhook(webhookUrl);
```

3. **Подписать Electron на события:**

```javascript
// В Electron Main Process
const WebSocket = require('ws');
const ws = new WebSocket('wss://your-server.com/events');

ws.on('message', (data) => {
  const event = JSON.parse(data);
  mainWindow.webContents.send('max:event', event);
});
```

4. **Обновить React компонент:**

```javascript
// В MaxAuthStatus.js
useEffect(() => {
  const unsubscribe = window.electronAPI.onMaxEvent((event) => {
    console.log('Событие MAX:', event);
    // Обновить UI
  });

  return unsubscribe;
}, []);
```

#### Рекомендации

1. **Использовать очередь сообщений** (Redis, RabbitMQ) для обработки событий
2. **Добавить retry-механизм** для webhook delivery
3. **Логировать все события** для отладки
4. **Использовать секрет** для валидации webhook запросов:
   ```javascript
   const secret = 'your-webhook-secret';
   const receivedSecret = req.headers['x-webhook-secret'];
   if (receivedSecret !== secret) {
     return res.sendStatus(403);
   }
   ```
5. **Мониторить здоровье webhook** и автоматически переключаться на Long Polling при проблемах

---

## 7. Файлы проекта

| Файл | Назначение |
|-------|-------------|
| [`main/max-auth-service.js`](../main/max-auth-service.js) | Сервис авторизации MAX Bot API (новый) |
| [`main/max-bot-service.js`](../main/max-bot-service.js) | Старый сервис (можно удалить) |
| [`main/max-provider.js`](../main/max-provider.js) | Provider для Long Polling |
| [`main/index.js`](../main/index.js) | IPC handlers |
| [`main/preload.js`](../main/preload.js) | Expose API для renderer |
| [`renderer/src/components/MaxAuthStatus.js`](../renderer/src/components/MaxAuthStatus.js) | UI компонент |
| [`scripts/validate-max-token.js`](../scripts/validate-max-token.js) | Скрипт проверки токена |

---

## 8. Тестирование

### Тест валидации токена

```bash
# Установите токен в .env
echo "MAX_BOT_TOKEN=ваш_токен" > .env

# Запустите валидацию
node scripts/validate-max-token.js
```

### Тест в Electron

1. Запустите приложение: `npm start`
2. Откройте Settings → MAX
3. Введите токен бота
4. Проверьте логи в DevTools (F12)

---

## 9. Ссылки

- [MAX Bot API Documentation](https://dev.max.ru/docs/chatbots/bots-coding/prepare)
- [MAX Bot API Library (JS)](https://dev.max.ru/docs/chatbots/bots-coding/library/js)
- [MAX WebApp / Bridge](https://dev.max.ru/docs/webapps/bridge)
- [MAX WebApp Validation](https://dev.max.ru/docs/webapps/validation)
- [PrimeBot](https://max.ru/primebot) - Получение токена бота

---

**Документация обновлена:** 2026-01-31
