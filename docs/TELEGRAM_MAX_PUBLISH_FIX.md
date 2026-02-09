# Исправление ошибок публикации в Telegram и MAX

## 📋 Краткий диагноз

### Найденные проблемы:

1. **Некорректная сериализация идентификаторов в `ipc-serializer.js`**
   - `chatId` всегда приводился к строке для всех платформ
   - Для Telegram нужен `targetId` (number), но он терялся при сериализации
   - Для MAX `chatId` должен быть строкой, но тип не гарантировался

2. **Отсутствие детализированной обработки ошибок**
   - Main-процесс возвращал только общий статус `Some targets failed`
   - Нет разделения на partial success и full failure
   - Renderer не мог показать детальную информацию о результатах

3. **Несоответствие IPC контракта**
   - Renderer передавал `targetId` для Telegram, но сериализатор не гарантировал его сохранение
   - MAX API ожидал `chatId` (string), но тип не валидировался

---

## 🔧 Исправленный код

### 1. `renderer/src/utils/ipc-serializer.js`

**Проблема:** Все платформы обрабатывались одинаково, без учёта специфики.

**Решение:** Платформенно-специфичная обработка идентификаторов:

```javascript
// Telegram: использует targetId (number)
if (platform === 'telegram') {
  const chatIdValue = t.chatId !== undefined && t.chatId !== null ? t.chatId : null;
  const targetIdValue = t.targetId !== undefined && t.targetId !== null ? t.targetId : null;
  
  // Приоритет: targetId > chatId
  serializedTarget.targetId = targetIdValue !== null ? Number(targetIdValue) : (chatIdValue !== null ? Number(chatIdValue) : null);
  serializedTarget.chatId = null; // Для Telegram не нужен chatId
  serializedTarget.externalId = null;
}

// MAX: использует chatId (string) для чатов/групп, externalId для max_bot
else if (platform === 'max') {
  const isMaxBot = t.type === 'max_bot';
  const chatIdValue = t.chatId !== undefined && t.chatId !== null ? t.chatId : null;
  const externalIdValue = t.externalId !== undefined && t.externalId !== null ? t.externalId : null;
  
  if (isMaxBot) {
    serializedTarget.chatId = externalIdValue !== null ? String(externalIdValue) : null;
    serializedTarget.externalId = externalIdValue !== null ? String(externalIdValue) : null;
  } else {
    serializedTarget.chatId = chatIdValue !== null ? String(chatIdValue) : null;
    serializedTarget.externalId = null;
  }
  serializedTarget.targetId = null;
  serializedTarget.ownerId = null;
}

// VK: использует ownerId (number, отрицательный для групп)
else if (platform === 'vk') {
  const ownerIdValue = t.ownerId !== undefined && t.ownerId !== null ? t.ownerId : null;
  serializedTarget.ownerId = ownerIdValue !== null ? Number(ownerIdValue) : null;
  serializedTarget.targetId = null;
  serializedTarget.chatId = null;
  serializedTarget.externalId = null;
}

// OK: использует targetId (string)
else if (platform === 'ok') {
  const targetIdValue = t.targetId !== undefined && t.targetId !== null ? t.targetId : null;
  serializedTarget.targetId = targetIdValue !== null ? String(targetIdValue) : null;
  serializedTarget.ownerId = null;
  serializedTarget.chatId = null;
  serializedTarget.externalId = null;
}
```

**Ключевые изменения:**
- Платформенно-специфичная логика обработки идентификаторов
- Fallback: если `targetId` отсутствует, используется `chatId` (для Telegram)
- Гарантия корректного типа для каждой платформы
- Очистка неиспользуемых полей для каждой платформы

---

### 2. `main/telegram-publish-service.js`

**Проблема:** Только общий статус `Some targets failed` без детализации.

**Решение:** Детализированные результаты с подсчётом успехов/неудач:

```javascript
// Публикуем в каждый Telegram target
const results = [];
let successCount = 0;
let failureCount = 0;

for (const target of tgTargets) {
  log.info(`[TG PUBLISH] sending post ${postId} to ${target.targetId}`);

  try {
    const result = await this.publishToTarget(post, target, token);
    
    // Добавляем информацию о target в результат
    const detailedResult = {
      ...result,
      targetId: target.targetId,
      targetType: target.type,
      platform: 'telegram'
    };
    
    results.push(detailedResult);

    if (!result.success) {
      failureCount++;
      log.error(`[TG PUBLISH] error ${result.code} ${result.message}`, { target });
    } else {
      successCount++;
      log.info(`[TG PUBLISH] success for post ${postId} to ${target.targetId}`);
    }
  } catch (error) {
    failureCount++;
    results.push({ 
      success: false, 
      error: error.message, 
      targetId: target.targetId,
      targetType: target.type,
      platform: 'telegram'
    });
    log.error(`[TG PUBLISH] error ${error.message}`, { target });
  }
}

// Детализированный результат публикации
const totalTargets = tgTargets.length;
const allSuccess = failureCount === 0;
const partialSuccess = successCount > 0 && failureCount > 0;

if (allSuccess) {
  return { 
    success: true, 
    results,
    summary: {
      total: totalTargets,
      success: successCount,
      failure: failureCount,
      status: 'all_success'
    }
  };
} else if (partialSuccess) {
  return { 
    success: false, 
    error: 'Partial success: some targets failed', 
    results,
    summary: {
      total: totalTargets,
      success: successCount,
      failure: failureCount,
      status: 'partial_success'
    }
  };
} else {
  return { 
    success: false, 
    error: 'All targets failed', 
    results,
    summary: {
      total: totalTargets,
      success: successCount,
      failure: failureCount,
      status: 'all_failed'
    }
  };
}
```

**Ключевые изменения:**
- Подсчёт успешных и неудачных публикаций
- Детализированные результаты с информацией о каждом target
- Три статуса: `all_success`, `partial_success`, `all_failed`
- Добавление `summary` объекта с агрегированной информацией

---

### 3. `main/max-publish-service.js`

**Проблема:** Только общий статус `Some targets failed` без детализации.

**Решение:** Детализированные результаты аналогично Telegram:

```javascript
// Публикуем в каждый target
const results = [];
let successCount = 0;
let failureCount = 0;

for (const target of targets) {
  const targetChatId = target.type === 'max_bot' ? target.externalId : target.chatId;
  log.info(`[MAX PUBLISH] Target: ${target.type} ${targetChatId}`);

  try {
    const result = await this.publishToTarget(post, target, token);
    
    // Добавляем информацию о target в результат
    const detailedResult = {
      ...result,
      targetId: targetChatId,
      targetType: target.type,
      platform: 'max'
    };
    
    results.push(detailedResult);

    if (!result.success) {
      failureCount++;
      log.error(`[MAX PUBLISH] Error: ${result.message}`, { target });
    } else {
      successCount++;
      log.info(`[MAX PUBLISH] Success for target ${target.type} ${targetChatId}`);
    }
  } catch (error) {
    failureCount++;
    results.push({ 
      success: false, 
      error: error.message, 
      targetId: targetChatId,
      targetType: target.type,
      platform: 'max'
    });
    log.error(`[MAX PUBLISH] Error: ${error.message}`, { target });
  }
}

// Детализированный результат публикации
const totalTargets = targets.length;
const allSuccess = failureCount === 0;
const partialSuccess = successCount > 0 && failureCount > 0;

if (allSuccess) {
  return { 
    success: true, 
    results,
    summary: {
      total: totalTargets,
      success: successCount,
      failure: failureCount,
      status: 'all_success'
    }
  };
} else if (partialSuccess) {
  return { 
    success: false, 
    error: 'Partial success: some targets failed', 
    results,
    summary: {
      total: totalTargets,
      success: successCount,
      failure: failureCount,
      status: 'partial_success'
    }
  };
} else {
  return { 
    success: false, 
    error: 'All targets failed', 
    results,
    summary: {
      total: totalTargets,
      success: successCount,
      failure: failureCount,
      status: 'all_failed'
    }
  };
}
```

**Ключевые изменения:**
- Подсчёт успешных и неудачных публикаций
- Детализированные результаты с информацией о каждом target
- Три статуса: `all_success`, `partial_success`, `all_failed`
- Добавление `summary` объекта с агрегированной информацией

---

### 4. `renderer/src/components/posts/PostForm.jsx`

**Проблема:** UI не мог показать детальную информацию о результатах публикации.

**Решение:** Детализированная обработка результатов с понятными сообщениями:

```javascript
// Детализированный анализ результатов публикации
const platformResults = {
  vk: vkResult,
  telegram: tgResult,
  ok: okResult,
  max: maxResult
};

// Проверяем наличие детализированных результатов
const hasDetailedResults = Object.values(platformResults).some(r => r.summary);

// Формируем сообщение о результатах
let successMessage = '';
let errorMessage = '';
let hasAnySuccess = false;

// Анализируем результаты по платформам
const platformMessages = [];

for (const [platform, result] of Object.entries(platformResults)) {
  if (!result) continue;
  
  const platformName = platform === 'vk' ? 'VK' : platform.charAt(0).toUpperCase() + platform.slice(1);
  
  if (result.summary) {
    // Используем детализированные результаты
    const { total, success, failure, status } = result.summary;
    
    if (status === 'all_success') {
      platformMessages.push(`✅ ${platformName}: ${success}/${total} успешно опубликовано`);
      hasAnySuccess = true;
    } else if (status === 'partial_success') {
      platformMessages.push(`⚠️ ${platformName}: ${success}/${total} опубликовано, ${failure} не удалось`);
      hasAnySuccess = true;
      errorMessage += `${platformName}: ${failure} из ${total} не удалось\n`;
    } else {
      platformMessages.push(`❌ ${platformName}: все ${total} публикаций не удались`);
      errorMessage += `${platformName}: ${result.error || 'Неизвестная ошибка'}\n`;
    }
  } else if (result.success) {
    // Обратная совместимость для старого формата
    platformMessages.push(`✅ ${platformName}: успешно опубликовано`);
    hasAnySuccess = true;
  } else {
    platformMessages.push(`❌ ${platformName}: ошибка публикации`);
    errorMessage += `${platformName}: ${result.error || 'Неизвестная ошибка'}\n`;
  }
}

if (hasAnySuccess) {
  successMessage = `Пост успешно опубликован!\n\n${platformMessages.join('\n')}`;
  alert(successMessage);
  resetCurrentPost();
  setCurrentScreen('planner');
} else {
  alert(`Ошибка публикации:\n${errorMessage.trim()}`);
  console.error('[PostForm] Ошибка публикации:', platformResults);
}
```

**Ключевые изменения:**
- Детализированный анализ результатов по платформам
- Понятные сообщения с эмодзи для статусов
- Разделение на полный успех, частичный успех и полный провал
- Обратная совместимость со старым форматом результатов

---

## ✅ Ожидаемый результат

После исправлений:

1. **Telegram публикуется в канал без ошибок**
   - `targetId` корректно передаётся как number
   - Fallback на `chatId` если `targetId` отсутствует

2. **MAX публикуется в чат без ошибок**
   - `chatId` корректно передаётся как string
   - Для `max_bot` используется `externalId`

3. **`chatId` всегда присутствует и корректного типа**
   - Telegram: `targetId` (number)
   - MAX: `chatId` (string)
   - VK: `ownerId` (number)
   - OK: `targetId` (string)

4. **В логах main-процесса видно корректные входные данные**
   - Детализированные результаты для каждого target
   - Подсчёт успешных и неудачных публикаций

5. **UI не падает при частичном успехе**
   - Детализированные сообщения о результатах
   - Понятное разделение статусов

---

## 🛡️ Рекомендации по защите от регрессий

### 1. Unit тесты для `ipc-serializer.js`

```javascript
describe('ipc-serializer', () => {
  test('Telegram target должен использовать targetId (number)', () => {
    const target = {
      platform: 'telegram',
      type: 'tg_channel',
      targetId: -1001255306251,
      chatId: null
    };
    
    const serialized = serializePostForIPC({ targets: [target] });
    expect(serialized.targets[0].targetId).toBe(-1001255306251);
    expect(serialized.targets[0].chatId).toBeNull();
  });

  test('MAX target должен использовать chatId (string)', () => {
    const target = {
      platform: 'max',
      type: 'max_chat',
      chatId: '-69951955348072'
    };
    
    const serialized = serializePostForIPC({ targets: [target] });
    expect(serialized.targets[0].chatId).toBe('-69951955348072');
    expect(serialized.targets[0].targetId).toBeNull();
  });

  test('MAX bot target должен использовать externalId', () => {
    const target = {
      platform: 'max',
      type: 'max_bot',
      externalId: '123456'
    };
    
    const serialized = serializePostForIPC({ targets: [target] });
    expect(serialized.targets[0].chatId).toBe('123456');
    expect(serialized.targets[0].externalId).toBe('123456');
  });
});
```

### 2. Интеграционные тесты для публикации

```javascript
describe('Publish services', () => {
  test('Telegram publish должен возвращать детализированные результаты', async () => {
    const result = await telegramPublish(mockPost);
    
    expect(result).toHaveProperty('summary');
    expect(result.summary).toHaveProperty('total');
    expect(result.summary).toHaveProperty('success');
    expect(result.summary).toHaveProperty('failure');
    expect(result.summary).toHaveProperty('status');
  });

  test('MAX publish должен возвращать детализированные результаты', async () => {
    const result = await maxPublish(mockPost);
    
    expect(result).toHaveProperty('summary');
    expect(result.summary).toHaveProperty('total');
    expect(result.summary).toHaveProperty('success');
    expect(result.summary).toHaveProperty('failure');
    expect(result.summary).toHaveProperty('status');
  });
});
```

### 3. Логирование изменений

- Все изменения в `ipc-serializer.js` должны сопровождаться детальным логированием
- Добавить валидацию типов для всех платформ в main-процессах
- Добавить unit тесты для каждого сценария публикации

### 4. Code review checklist

- [ ] Проверить, что все платформы обрабатываются корректно
- [ ] Убедиться, что типы данных соответствуют API требованиям
- [ ] Проверить fallback логику для каждого поля
- [ ] Убедиться, что результаты содержат детализированную информацию
- [ ] Проверить, что UI корректно отображает результаты

---

## 📝 Изменённые файлы

1. `renderer/src/utils/ipc-serializer.js` - платформенно-специфичная сериализация
2. `main/telegram-publish-service.js` - детализированные результаты
3. `main/max-publish-service.js` - детализированные результаты
4. `renderer/src/components/posts/PostForm.jsx` - детализированная обработка результатов

---

## 🎯 Тестирование

Для проверки исправлений:

1. Создать пост с текстом
2. Выбрать Telegram канал и MAX чат
3. Нажать "Опубликовать"
4. Проверить, что:
   - Пост опубликован в Telegram
   - Пост опубликован в MAX
   - UI показывает детализированные результаты
   - Логи содержат корректные идентификаторы

---

**Дата:** 2026-02-07  
**Автор:** Kilo Code (Debug Mode)
