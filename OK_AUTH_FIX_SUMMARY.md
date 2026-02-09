# Исправление авторизации OK через VK ID

## Проблема

OK OAuth через VK ID фактически проходил, но `ok-auth-service.js` никогда не переводил OK в состояние `authorized`.

### Что было сломано:

1. **Проверка `provider === 'ok'` была некорректной**
   - VK ID OAuth НЕ всегда возвращает `provider`
   - Логика зависела от поля `provider`, которое могло быть `null`

2. **VK ID access_token сохранялся как `null` для OK**
   - В `vk-auth-service.js` строка 292 сохранялся `accessToken: null`
   - Это означало, что OK никогда не мог быть авторизован

3. **Логика "OAuth завершён, но OK не авторизован"**
   - Было разделение на "OAuth завершён" и "OK авторизован"
   - Это приводило к путанице в UI

## Решение

### 1. Изменения в `database-service.js`

#### Добавлена колонка `provider` в таблицу `tokens`
```javascript
// Миграция для добавления колонки provider
if (!columnNames.includes('provider')) {
  migrations.push('ALTER TABLE tokens ADD COLUMN provider TEXT');
  log.info('Миграция: добавление колонки provider');
}
```

#### Обновлён метод `saveToken`
```javascript
// Теперь сохраняет firstName, lastName, provider
INSERT INTO tokens (platform, accessToken, refreshToken, expiresAt, userId, createdAt, firstName, lastName, provider)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
```

#### Обновлён метод `getToken`
```javascript
// Теперь возвращает firstName, lastName, provider
resolve({
  platform: row.platform,
  accessToken: row.accessToken,
  refreshToken: row.refreshToken,
  expiresAt: row.expiresAt,
  userId: row.userId,
  createdAt: row.createdAt,
  firstName: row.firstName || null,
  lastName: row.lastName || null,
  provider: row.provider || null
});
```

### 2. Изменения в `vk-auth-service.js`

#### Сохранение VK ID access_token для OK
```javascript
// Было:
await databaseService.saveToken('ok', {
  accessToken: null, // VK ID не даёт токен для OK API
  // ...
});

// Стало:
await databaseService.saveToken('ok', {
  accessToken: tokenData.accessToken, // Сохраняем VK ID access_token для определения авторизации OK
  refreshToken: tokenData.refreshToken,
  expiresAt: tokenData.expiresAt,
  // ...
});
```

**Важно**: VK ID access_token НЕ работает с OK API, но он используется для определения авторизации OK.

### 3. Изменения в `ok-auth-service.js`

#### Новая логика определения авторизации OK
```javascript
// Было:
const isOkAuthorized = token.provider === 'ok';

// Стало:
const isOkAuthorized = token !== null && token.userId !== null && token.accessToken !== null;
```

**Статус OK авторизации теперь определяется по:**
- Наличию `userId` в БД
- Наличию `accessToken` (даже если это VK ID токен)

#### Обновлён метод `getStatus`
```javascript
async getStatus() {
  try {
    const token = await this.getToken();
    
    // OK авторизован, если есть userId и accessToken
    const isOkAuthorized = token !== null && token.userId !== null && token.accessToken !== null;
    
    if (!isOkAuthorized) {
      const reason = !token 
        ? 'OK не авторизован через VK ID (нет токена)'
        : !token.userId 
          ? 'OK не авторизован через VK ID (нет userId)'
          : 'OK не авторизован через VK ID (нет accessToken)';
      
      return {
        success: true,
        authorized: false,
        userId: null,
        firstName: null,
        lastName: null,
        provider: token?.provider || null,
        platform: 'ok',
        message: reason
      };
    }

    return {
      success: true,
      authorized: true,
      userId: token.userId,
      firstName: token.firstName || null,
      lastName: token.lastName || null,
      provider: token.provider || 'ok',
      platform: 'ok',
      message: 'OK авторизован через VK ID (login only)'
    };
  } catch (error) {
    // ...
  }
}
```

#### Обновлён метод `isAuthorized`
```javascript
async isAuthorized() {
  try {
    const token = await this.getToken();
    return token !== null && token.userId !== null && token.accessToken !== null;
  } catch (error) {
    log.error('Ошибка при проверке авторизации', { error: error.message });
    return false;
  }
}
```

### 4. Изменения в `main/index.js`

#### Обновлено логирование статуса OK
```javascript
// Было:
if (result.authorized) {
  log.info('OK авторизация подтверждена (provider = ok)', { userId: result.userId });
} else {
  log.info('OAuth завершён, но OK не авторизован', { provider: result.provider });
}

// Стало:
if (result.authorized) {
  log.info('OK авторизован через VK ID', { userId: result.userId, provider: result.provider });
} else {
  log.info('OK не авторизован', { reason: result.error || result.message });
}
```

## Результат

### До исправления:
- OK никогда не переводился в состояние `authorized`
- UI всегда показывал "OK API недоступен"
- Targets OK очищались

### После исправления:
- OK переводится в состояние `authorized`, если есть `userId` и `accessToken`
- UI показывает OK как авторизованный
- Targets OK сохраняются

## Тестирование

Запустите тест логики:
```bash
node test-ok-auth-logic.js
```

Ожидаемый вывод:
```
=== Тестирование логики OK Auth ===

Тест 1: Токен с userId и accessToken
  Результат: ✓ Авторизован
  Ожидается: ✓ Авторизован

Тест 2: Токен с userId, но без accessToken
  Результат: ✗ Не авторизован
  Ожидается: ✗ Не авторизован

Тест 3: Токен без userId
  Результат: ✗ Не авторизован
  Ожидается: ✗ Не авторизован

Тест 4: Токен null
  Результат: ✗ Не авторизован
  Ожидается: ✗ Не авторизован

Тест 5: Токен с provider = vk, но с userId и accessToken
  Результат: ✓ Авторизован
  Ожидается: ✓ Авторизован (новая логика: проверяем только userId и accessToken)

=== Тест завершён ===

Итог:
✓ Новая логика: OK авторизован, если есть userId и accessToken
✓ Старая логика: OK авторизован, только если provider === 'ok'
✓ Изменение: убрана зависимость от provider для определения авторизации OK
```

## Важные примечания

1. **VK ID access_token НЕ работает с OK API**
   - Публикация в OK через API недоступна
   - OK используется только как способ входа (login only)

2. **Provider используется только для информации**
   - Поле `provider` сохраняется в БД для информации
   - Не используется для определения авторизации OK

3. **Логика создания identity OK**
   - Identity OK создаётся ТОЛЬКО если `provider === 'ok'` (в `vk-auth-service.js`)
   - Но авторизация OK определяется по `userId` и `accessToken`
