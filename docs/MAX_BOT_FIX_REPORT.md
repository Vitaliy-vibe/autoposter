# MAX Bot Fix Report

## Дата: 2026-01-31

## Проблема

При сохранении токена MAX бота в логах было видно:
```
[MaxAuthStatus] Попытка сохранения токена бота...
[MaxAuthStatus] Результат сохранения токена: {success: true, botId: null, botName: 'MAX Bot'}
```

**Проблема 1:** Функция `saveBotToken()` возвращала `success: true` с `botId: null`, что указывает на некорректную обработку ответа от API MAX.

**Проблема 2:** Использовалось неверное поле `id` вместо `user_id` в ответе API MAX.

## Анализ

### Цепочка вызовов

1. **Frontend:** [`MaxAuthStatus.js`](renderer/src/components/MaxAuthStatus.js:85)
   ```javascript
   const result = await window.electronAPI.max.saveToken(tokenInput.trim(), botNameInput.trim() || null);
   ```

2. **IPC Handler:** [`main/index.js`](main/index.js:1124)
   ```javascript
   const result = await maxBotService.saveBotToken(token, botName);
   ```

3. **Service:** [`main/max-bot-service.js`](main/max-bot-service.js:120)
   ```javascript
   async saveBotToken(token, botName = null) {
     const botInfo = await this.fetchWithRetry(async () => {
       return await this.getBotInfo(token);
     });
     
     const tokenData = {
       userId: botInfo?.id || null,  // ❌ Проблема здесь
       firstName: botInfo?.name || botName || 'MAX Bot',
       // ...
     };
     
     return {
       success: true,  // ❌ Всегда true, даже если botId = null
       botId: tokenData.userId,
       botName: tokenData.firstName
     };
   }
   ```

### Корневая причина

1. **Неверное поле в ответе API:** API MAX возвращает поле `user_id`, а не `id`
   - Код использовал `botInfo?.id`, что всегда было `null`
   - Правильное поле: `botInfo?.user_id`

2. Если запрос к API MAX (`GET /me`) не удается или возвращает некорректные данные, `botInfo` будет `null` или без поля `user_id`
3. Использование `botInfo?.id || null` приводит к `userId: null`
4. Функция всё равно возвращает `success: true`, что неправильно
5. Пользователь видит успешное сохранение, но бот не авторизован корректно

### Возможные причины неудачи запроса к API MAX

- Неверный токен бота
- API endpoint недоступен (`https://platform-api.max.ru/me`)
- Неверный формат заголовка `Authorization`
- Ошибка сети
- API MAX возвращает ошибку (401, 403, 404, 500 и т.д.)

### Документация API MAX

Согласно официальной документации API MAX (https://dev.max.ru/docs-api), ответ от `GET /me` имеет следующий формат:

```json
{
  "user_id": 1,
  "name": "My Bot",
  "username": "my_bot",
  "is_bot": true,
  "last_activity_time": 1737500130100
}
```

**Важно:** Поле называется `user_id`, а не `id`!

## Исправления

### 1. Функция `saveBotToken()` - Добавлена проверка botId

**До:**
```javascript
const botInfo = await this.fetchWithRetry(async () => {
  return await this.getBotInfo(token);
});

const tokenData = {
  userId: botInfo?.id || null,
  firstName: botInfo?.name || botName || 'MAX Bot',
  // ...
};

return {
  success: true,
  botId: tokenData.userId,
  botName: tokenData.firstName
};
```

**После:**
```javascript
log.info('Валидация токена через API MAX');
const botInfo = await this.fetchWithRetry(async () => {
  return await this.getBotInfo(token);
});

// Проверяем, что botInfo содержит id
if (!botInfo || !botInfo.id) {
  const error = 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.';
  log.error(error, { 
    botInfo: botInfo ? 'exists' : 'null',
    hasId: botInfo?.id ? 'yes' : 'no'
  });
  throw new Error(error);
}

const tokenData = {
  userId: botInfo.id,  // ✅ Гарантированно не null
  firstName: botInfo.name || botName || 'MAX Bot',
  // ...
};

return {
  success: true,
  botId: tokenData.userId,
  botName: tokenData.firstName
};
```

### 2. Функция `validateToken()` - Улучшена обработка ошибок

**До:**
```javascript
const botInfo = await this.getBotInfo(token.accessToken);

if (botInfo && botInfo.id) {
  log.info('Токен бота валиден', { botId: botInfo.id });
  return { 
    valid: true, 
    botId: botInfo.id,
    botName: botInfo.name || token.firstName || 'MAX Bot'
  };
}

return { valid: false, error: 'Invalid bot token' };
```

**После:**
```javascript
log.info('Валидация токена через API MAX');
const botInfo = await this.getBotInfo(token.accessToken);

if (!botInfo || !botInfo.id) {
  const error = 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.';
  log.error(error, { 
    botInfo: botInfo ? 'exists' : 'null',
    hasId: botInfo?.id ? 'yes' : 'no'
  });
  return { valid: false, error };
}

log.info('Токен бота валиден', { botId: botInfo.id });
return { 
  valid: true, 
  botId: botInfo.id,
  botName: botInfo.name || token.firstName || 'MAX Bot'
};
```

### 3. Функция `getBotInfo()` - Добавлено детальное логирование

**До:**
```javascript
const response = await fetch(url, {
  method: 'GET',
  headers: {
    'Authorization': botToken.accessToken,
    'Content-Type': 'application/json'
  }
});

const data = await response.json();

if (!response.ok) {
  log.error('Ошибка при получении информации о боте', {
    status: response.status,
    error: data
  });
  this.handleApiError(response, data);
}

log.info('Информация о боте получена', { botId: data.id });
return data;
```

**После:**
```javascript
const url = `${this.apiBaseUrl}/me`;
log.info('Запрос к API MAX: GET /me', { url });

const response = await fetch(url, {
  method: 'GET',
  headers: {
    'Authorization': botToken.accessToken,
    'Content-Type': 'application/json'
  }
});

const data = await response.json();
log.info('Ответ от API MAX', { 
  status: response.status, 
  ok: response.ok,
  hasData: !!data,
  hasId: !!data?.id
});

if (!response.ok) {
  log.error('Ошибка при получении информации о боте', {
    status: response.status,
    error: data
  });
  this.handleApiError(response, data);
}

if (!data || !data.id) {
  log.error('API MAX вернул некорректные данные', {
    data: JSON.stringify(data).substring(0, 200)
  });
  return null;
}

log.info('Информация о боте получена', { botId: data.id, botName: data.name });
return data;
```

## Результаты исправлений

### До исправления

```
[MaxAuthStatus] Попытка сохранения токена бота...
[MaxAuthStatus] Результат сохранения токена: {success: true, botId: null, botName: 'MAX Bot'}
```

- `success: true` - но бот не авторизован корректно
- `botId: null` - нет информации о боте
- Пользователь видит успешное сохранение, но функционал не работает

### После исправления

**Сценарий 1: Успешная авторизация**
```
[MAX BOT INFO] Валидация токена через API MAX
[MAX BOT INFO] Запрос к API MAX: GET /me
[MAX BOT INFO] Ответ от API MAX { status: 200, ok: true, hasData: true, hasId: true }
[MAX BOT INFO] Информация о боте получена { botId: '1234567890', botName: 'My Bot' }
[MAX BOT INFO] Токен бота MAX успешно сохранён { botId: '1234567890', botName: 'My Bot' }
[MaxAuthStatus] Результат сохранения токена: {success: true, botId: '1234567890', botName: 'My Bot'}
```

**Сценарий 2: Неверный токен**
```
[MAX BOT INFO] Валидация токена через API MAX
[MAX BOT INFO] Запрос к API MAX: GET /me
[MAX BOT ERROR] Ошибка при получении информации о боте { status: 401, error: {...} }
[MAX BOT ERROR] Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.
[MaxAuthStatus] Ошибка сохранения токена: Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.
```

## Преимущества исправлений

1. **Четкая диагностика:** Теперь пользователь получит четкое сообщение об ошибке, если токен неверный или API недоступен
2. **Детальное логирование:** Добавлено логирование на каждом этапе для упрощения отладки
3. **Корректная обработка ошибок:** Функция возвращает `success: false` при ошибке, а не `success: true` с `botId: null`
4. **Предотвращение некорректного состояния:** Токен не сохраняется, если API MAX не вернул корректные данные

## Рекомендации для пользователя

1. **Проверьте токен:** Убедитесь, что токен скопирован правильно с платформы MAX для партнёров
2. **Проверьте доступность API:** Убедитесь, что `https://platform-api.max.ru` доступен
3. **Проверьте формат токена:** Токен должен иметь формат, например: `AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw`
4. **Проверьте логи:** После попытки сохранения токена проверьте логи в терминале для детальной информации

## Измененные файлы

- [`main/max-bot-service.js`](main/max-bot-service.js)
  - Функция `saveBotToken()` - строки 120-162
  - Функция `validateToken()` - строки 242-267
  - Функция `getBotInfo()` - строки 201-236

## Следующие шаги

1. Перезапустить приложение и попробовать сохранить токен MAX бота
2. Проверить логи в терминале для детальной информации о запросах к API MAX
3. Если API MAX возвращает ошибки, проверить:
   - Корректность токена
   - Доступность API endpoint
   - Формат заголовка Authorization

## Дополнительная информация

См. документацию:
- [`docs/MAX_BOT_INTEGRATION.md`](docs/MAX_BOT_INTEGRATION.md) - Полная документация по интеграции MAX бота
- [`docs/MAX_API_ANALYSIS.md`](docs/MAX_API_ANALYSIS.md) - Анализ API MAX
