# Исправление потери ID targets при публикации постов

## Описание проблемы

При публикации поста в VK Scheduler возникала ошибка `"An object could not be cloned"`, но реальная причина была глубже - при передаче данных через IPC терялись специфичные поля ID у targets.

### Доказательства из логов:

```
[VK PUBLISH INFO] Найдено 2 целей для публикации {
  targets: [
    { type: 'telegram_channel', id: undefined },  // ❌ ID потерян!
    { type: 'max_chat', id: undefined }          // ❌ ID потерян!
  ]
}
```

При этом в других частях кода ID существовал:
```
target: {
  id: 'tg_tg_channel_-1001255306251',     // ✅ ID есть
  type: 'telegram_channel',
  title: 'ТО "ЕДИНЫЙ ЦЕНТР ТУРИЗМА"',
  canPost: true
}
```

## Корневая причина

В функции [`sanitizePostForIPC()`](renderer/src/context/AppContext.js:1080) сохранялись только следующие поля:
- `id`
- `type`
- `title`
- `canPost`
- `platform`

Но НЕ сохранялись специфичные поля для каждой платформы:
- **VK**: `ownerId` (для групп - отрицательное число)
- **Telegram**: `targetId`
- **MAX**: `chatId`
- **OK**: `targetId`

Это приводило к тому, что при публикации сервисы не могли найти правильный провайдер, потому что специфичный ID был потерян.

## Внесенные изменения

### 1. Исправление функции `sanitizePostForIPC()`

**Файл**: [`renderer/src/context/AppContext.js`](renderer/src/context/AppContext.js:1093-1145)

**Изменения**:
- Добавлено сохранение специфичных полей для каждой платформы
- Для VK: сохраняется `ownerId` (число)
- Для Telegram: сохраняется `targetId` (число)
- Для MAX: сохраняется `chatId` (строка)
- Для OK: сохраняется `targetId` (строка)

```javascript
targets: Array.isArray(post.targets) ? post.targets.map(t => {
  const targetData = {
    id: String(t.id || ''),
    type: String(t.type || ''),
    title: String(t.title || t.name || ''),
    canPost: Boolean(t.canPost || t.active || true),
    platform: String(t.platform || '')
  };
  
  // Сохраняем специфичные поля для каждой платформы
  if (t.ownerId !== undefined && t.ownerId !== null) {
    targetData.ownerId = Number(t.ownerId);
  }
  
  if (t.targetId !== undefined && t.targetId !== null) {
    targetData.targetId = Number(t.targetId);
  }
  
  if (t.chatId !== undefined && t.chatId !== null) {
    targetData.chatId = String(t.chatId);
  }
  
  if (t.platform === 'ok' && t.targetId !== undefined && t.targetId !== null) {
    targetData.targetId = String(t.targetId);
  }
  
  return targetData;
}) : [],
```

### 2. Добавление функции валидации `validatePostTargets()`

**Файл**: [`renderer/src/context/AppContext.js`](renderer/src/context/AppContext.js:1073-1095)

**Описание**:
- Проверяет наличие обязательных полей (`id`, `type`) у всех targets
- Проверяет наличие специфичных полей для каждой платформы:
  - VK: `ownerId`
  - Telegram: `targetId`
  - MAX: `chatId`
  - OK: `targetId`
- Генерирует детальные ошибки с индексом и типом target

```javascript
const validatePostTargets = (post) => {
  if (!post.targets || post.targets.length === 0) {
    throw new Error('Post has no targets');
  }
  
  post.targets.forEach((target, index) => {
    // Проверяем наличие id
    if (!target.id || target.id === '') {
      throw new Error(`Target #${index} (${target.type}) is missing ID`);
    }
    
    // Проверяем наличие type
    if (!target.type || target.type === '') {
      throw new Error(`Target #${index} is missing type`);
    }
    
    // Проверяем специфичные поля для каждой платформы
    if (target.platform === 'vk' && target.ownerId === undefined) {
      throw new Error(`VK Target #${index} (${target.type}) is missing ownerId`);
    }
    
    if (target.platform === 'telegram' && target.targetId === undefined) {
      throw new Error(`Telegram Target #${index} (${target.type}) is missing targetId`);
    }
    
    if (target.platform === 'max' && target.chatId === undefined) {
      throw new Error(`MAX Target #${index} (${target.type}) is missing chatId`);
    }
    
    if (target.platform === 'ok' && target.targetId === undefined) {
      throw new Error(`OK Target #${index} (${target.type}) is missing targetId`);
    }
  });
  
  return true;
};
```

### 3. Интеграция валидации в функции публикации

**Файл**: [`renderer/src/context/AppContext.js`](renderer/src/context/AppContext.js)

**Измененные функции**:
- [`vkPublish()`](renderer/src/context/AppContext.js:1973-1998)
- [`telegramPublish()`](renderer/src/context/AppContext.js:1295-1320)
- [`okPublish()`](renderer/src/context/AppContext.js:1680-1705)
- [`maxPublish()`](renderer/src/context/AppContext.js:1603-1628)

**Добавлено**:
```javascript
// Валидируем targets перед публикацией
try {
  validatePostTargets(post);
} catch (validationError) {
  console.error(`[AppContext] Валидация targets не прошла для поста ${postId}:`, validationError);
  return { success: false, error: validationError.message };
}
```

### 4. Добавление детального логирования

**Файл**: [`renderer/src/context/AppContext.js`](renderer/src/context/AppContext.js:1088-1092, 1148-1155)

**Добавлено**:
- Логирование targets ДО очистки (с всеми полями)
- Логирование targets ПОСЛЕ очистки (для проверки что поля сохранены)

```javascript
// Логируем targets ДО очистки
console.log('[DEBUG] Post targets BEFORE cleanup:', 
  post.targets?.map(t => ({ 
    id: t.id, 
    type: t.type, 
    ownerId: t.ownerId, 
    targetId: t.targetId, 
    chatId: t.chatId,
    title: t.title || t.name 
  })) || []
);

// ... очистка ...

// Логируем targets ПОСЛЕ очистки
console.log('[DEBUG] Post targets AFTER cleanup:', 
  sanitized.targets.map(t => ({ 
    id: t.id, 
    type: t.type, 
    ownerId: t.ownerId, 
    targetId: t.targetId, 
    chatId: t.chatId,
    title: t.title 
  }))
);
```

## Ожидаемый результат

После исправления логи должны показывать:

```
[DEBUG] Post targets BEFORE cleanup: [
  {
    id: 'tg_tg_channel_-1001255306251',
    type: 'telegram_channel',
    targetId: -1001255306251,
    title: 'ТО "ЕДИНЫЙ ЦЕНТР ТУРИЗМА"'
  },
  {
    id: 'max_max_chat_-69951955348072',
    type: 'max_chat',
    chatId: '-69951955348072',
    title: 'Тестовый чат'
  }
]

[DEBUG] Post targets AFTER cleanup: [
  {
    id: 'tg_tg_channel_-1001255306251',
    type: 'telegram_channel',
    targetId: -1001255306251,
    title: 'ТО "ЕДИНЫЙ ЦЕНТР ТУРИЗМА"'
  },
  {
    id: 'max_max_chat_-69951955348072',
    type: 'max_chat',
    chatId: '-69951955348072',
    title: 'Тестовый чат'
  }
]

[VK PUBLISH INFO] Найдено 2 целей для публикации {
  targets: [
    { 
      type: 'telegram_channel', 
      targetId: -1001255306251  // ✅ ID присутствует
    },
    { 
      type: 'max_chat', 
      chatId: '-69951955348072'  // ✅ ID присутствует
    }
  ]
}
```

И публикация должна пройти успешно без ошибок `"An object could not be cloned"`.

## Затронутые компоненты

- ✅ VK Scheduler
- ✅ Telegram Publisher
- ✅ MAX Publisher
- ✅ OK Publisher
- ✅ AppContext

## Приоритет

**КРИТИЧЕСКИЙ** - Исправление необходимо для корректной работы всех функций публикации.

## Тестирование

Для тестирования необходимо:
1. Создать пост с выбранными targets для нескольких платформ
2. Попубликовать пост
3. Проверить логи на наличие `[DEBUG]` сообщений
4. Убедиться что специфичные ID сохранены (ownerId, targetId, chatId)
5. Убедиться что публикация прошла успешно

## Дополнительные улучшения

1. Добавлена валидация targets перед публикацией для раннего обнаружения проблем
2. Добавлено детальное логирование для отладки
3. Улучшена обработка ошибок с более информативными сообщениями
