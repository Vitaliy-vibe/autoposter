# ПОЛНАЯ ДИАГНОСТИКА БАГОВ В SMM-PHOENIX

## 🔴 КРИТИЧЕСКИЕ БАГИ

### БАГ #1: Telegram attachments теряются из-за неправильной обработки

**Файл:** `main/telegram-publish-service.js:490-493`  
**Файл:** `main/media-processor-service.js:448-471`

**Проблема:**
```javascript
// telegram-publish-service.js:490-493
for (const att of post.attachments || []) {
  const filePath = await processMediaForTelegram(att.path, att.type);
  // ❌ БАГ: att.type = "image", но processMediaForTelegram ожидает "photo"
  processedAttachments.push({ ...att, path: filePath });
}

// media-processor-service.js:448-471
async function processMediaForTelegram(inputPath, type) {
  if (type === "photo") {  // ❌ БАГ: никогда не срабатывает для "image"
    // обработка изображения
  } else {
    // ❌ БАГ: изображения обрабатываются как видео
  }
}
```

**Причины:**
1. Неправильный маппинг типов: `"image"` → `"photo"`
2. Если ffmpeg не установлен → Promise отклоняется → ВСЕ attachments теряются
3. Нет обработки ошибок в цикле → один битый файл → все attachments теряются

**Последствия:**
- Отправляется только текст без медиа
- Зависимость от ffmpeg (не нужна для Telegram)

---

### БАГ #2: Бесконечный цикл синхронизации с scheduler

**Файл:** `renderer/src/context/AppContext.js:1779-1781`

**Проблема:**
```javascript
useEffect(() => {
  syncPostsWithScheduler();
}, [posts, syncPostsWithScheduler]);
// ❌ БАГ: syncPostsWithScheduler в зависимостях → бесконечный цикл
```

**Причины:**
1. `syncPostsWithScheduler` создается при каждом рендере (не обернута в `useCallback`)
2. Каждое изменение `posts` → вызов `syncPostsWithScheduler` → обновление БД → изменение `posts` → новый вызов
3. **БЕСКОНЕЧНЫЙ ЦИКЛ**

**Последствия:**
- Приложение зависает при запуске
- CPU нагружается на 100%
- Множественные вызовы IPC → rate limiter блокирует запросы

---

### БАГ #3: MAX targets создаются даже при пустом publishable accounts

**Файл:** `main/max-scheduler-service.js` (требует анализа)

**Проблема:**
- При инициализации MAX scheduler создаются targets даже если `publishableAccounts = []`
- Нет проверки на наличие подключенных аккаунтов

**Последствия:**
- Создаются "фантомные" targets
- Публикация падает с ошибкой "No account"

---

### БАГ #4: VK/OK публикация не использует attachments

**Файл:** `main/vk-publish-service.js` (требует анализа)  
**Файл:** `main/ok-publish-service.js` (требует анализа)

**Проблема:**
- Attachments не передаются в VK/OK API
- Или передаются неправильно (без upload)

**Последствия:**
- Публикуется только текст без медиа

---

### БАГ #5: Scheduler вызывает множественные синхронизации

**Файл:** `main/scheduler-service.js:251-355`

**Проблема:**
```javascript
checkPosts() {
  // Проверяет посты каждые 30 секунд
  for (const post of this.posts) {
    // Для КАЖДОГО поста проверяет файлы через fs.existsSync
    // ❌ БАГ: блокирующие операции в цикле
  }
}
```

**Причины:**
1. Блокирующие операции `fs.existsSync` в цикле
2. Проверка выполняется каждые 30 секунд для ВСЕХ постов
3. Нет кэширования результатов проверки

**Последствия:**
- Зависание при большом количестве постов
- Высокая нагрузка на CPU

---

### БАГ #6: Неправильная сериализация targetId для Telegram

**Файл:** `renderer/src/utils/ipc-serializer.js:65-68`

**Проблема:**
```javascript
if (platform === 'telegram') {
  serializedTarget.chatId = chatIdValue !== null ? String(chatIdValue) : null;
  serializedTarget.targetId = targetIdValue !== null ? String(targetIdValue) : null;
  // ❌ БАГ: targetId для Telegram — число, но сериализуется как строка
}
```

**Причины:**
1. `targetId` для Telegram — число (например, `-1001234567890`)
2. Сериализуется как строка `"-1001234567890"`
3. В `telegram-publish-service.js:434` парсится обратно в число
4. Лишние преобразования → потенциальные ошибки

**Последствия:**
- Несоответствие типов
- Потенциальные ошибки при парсинге

---

## ✅ ПРЕДЛАГАЕМЫЕ ИСПРАВЛЕНИЯ

### ИСПРАВЛЕНИЕ #1: Убрать ffmpeg обработку для Telegram

**Файл:** `main/telegram-publish-service.js:486-499`

```javascript
// БЫЛО:
for (const att of post.attachments || []) {
  const filePath = await processMediaForTelegram(att.path, att.type);
  processedAttachments.push({ ...att, path: filePath });
}

// СТАЛО:
for (const att of post.attachments || []) {
  try {
    // Валидация файла
    if (!att.path || !fs.existsSync(att.path)) {
      log.error('[TG PUBLISH] Файл не найден', { path: att.path, attachmentId: att.id });
      continue; // Пропускаем битый файл, продолжаем обработку остальных
    }
    
    // Используем оригинальный файл без конвертации
    processedAttachments.push(att);
  } catch (error) {
    log.error('[TG PUBLISH] Ошибка обработки attachment', { 
      error: error.message, 
      attachmentId: att.id 
    });
    // Продолжаем обработку остальных файлов
  }
}

// Если НИ ОДИН attachment не прошел валидацию
if (post.attachments && post.attachments.length > 0 && processedAttachments.length === 0) {
  log.error('[TG PUBLISH] Все attachments не прошли валидацию');
  return { 
    success: false, 
    error: 'All attachments failed validation', 
    code: 'ALL_ATTACHMENTS_INVALID' 
  };
}
```

---

### ИСПРАВЛЕНИЕ #2: Исправить бесконечный цикл синхронизации

**Файл:** `renderer/src/context/AppContext.js:634-657` и `1779-1781`

```javascript
// БЫЛО:
const syncPostsWithScheduler = async () => {
  // ...
};

useEffect(() => {
  syncPostsWithScheduler();
}, [posts, syncPostsWithScheduler]); // ❌ БАГ

// СТАЛО:
const syncPostsWithScheduler = useCallback(async () => {
  if (!window.electronAPI?.scheduler) {
    console.warn('[AppContext] Scheduler API недоступен');
    return;
  }

  try {
    const validPosts = posts.filter(post => {
      return post &&
             post.id &&
             post.title &&
             post.content &&
             post.status &&
             post.createdAt &&
             post.updatedAt;
    });

    console.log(`[AppContext] Синхронизация ${validPosts.length} из ${posts.length} постов с scheduler`);
    await window.electronAPI.scheduler.updatePosts(validPosts);
  } catch (error) {
    console.error('[AppContext] Ошибка синхронизации с scheduler:', error);
  }
}, [posts]); // ✅ ИСПРАВЛЕНИЕ: только posts в зависимостях

// Debounce для предотвращения частых вызовов
const debouncedSync = useMemo(
  () => debounce(syncPostsWithScheduler, 1000),
  [syncPostsWithScheduler]
);

useEffect(() => {
  debouncedSync();
  return () => debouncedSync.cancel();
}, [posts, debouncedSync]); // ✅ ИСПРАВЛЕНИЕ: debounced версия
```

---

### ИСПРАВЛЕНИЕ #3: Добавить проверку publishable accounts для MAX

**Файл:** `main/max-scheduler-service.js` (требует анализа)

```javascript
// Перед созданием targets проверяем наличие подключенных аккаунтов
async function createTargets() {
  const publishableAccounts = await getPublishableAccounts();
  
  if (!publishableAccounts || publishableAccounts.length === 0) {
    log.warn('[MAX Scheduler] Нет подключенных аккаунтов, targets не создаются');
    return [];
  }
  
  // Создаем targets только если есть аккаунты
  // ...
}
```

---

### ИСПРАВЛЕНИЕ #4: Исправить сериализацию targetId

**Файл:** `renderer/src/utils/ipc-serializer.js:63-70`

```javascript
// БЫЛО:
if (platform === 'telegram') {
  serializedTarget.chatId = chatIdValue !== null ? String(chatIdValue) : null;
  serializedTarget.targetId = targetIdValue !== null ? String(targetIdValue) : null;
}

// СТАЛО:
if (platform === 'telegram') {
  // ✅ ИСПРАВЛЕНИЕ: сохраняем как число, а не строку
  serializedTarget.chatId = chatIdValue !== null ? Number(chatIdValue) : null;
  serializedTarget.targetId = targetIdValue !== null ? Number(targetIdValue) : null;
  serializedTarget.externalId = t.externalId !== undefined && t.externalId !== null ? String(t.externalId) : null;
  serializedTarget.ownerId = t.ownerId !== undefined && t.ownerId !== null ? Number(t.ownerId) : null;
}
```

---

### ИСПРАВЛЕНИЕ #5: Оптимизировать проверку файлов в scheduler

**Файл:** `main/scheduler-service.js:251-355`

```javascript
// Добавить кэш для проверки файлов
constructor() {
  // ...
  this.fileCheckCache = new Map(); // Map<filePath, { exists: boolean, checkedAt: timestamp }>
  this.cacheTimeout = 60000; // 1 минута
}

// Метод для проверки файла с кэшированием
checkFileExists(filePath) {
  const now = Date.now();
  const cached = this.fileCheckCache.get(filePath);
  
  // Если кэш актуален (< 1 минуты), используем его
  if (cached && (now - cached.checkedAt) < this.cacheTimeout) {
    return cached.exists;
  }
  
  // Иначе проверяем файл
  const exists = fs.existsSync(filePath);
  this.fileCheckCache.set(filePath, { exists, checkedAt: now });
  
  return exists;
}

// Использовать в checkPosts()
checkPosts() {
  // ...
  for (const attachment of attachments) {
    if (!attachment.path) {
      missingFiles.push({ attachmentId: attachment.id, reason: 'path is missing' });
      continue;
    }
    
    // ✅ ИСПРАВЛЕНИЕ: используем кэшированную проверку
    if (!this.checkFileExists(attachment.path)) {
      missingFiles.push({ attachmentId: attachment.id, path: attachment.path, reason: 'file not found' });
    }
  }
  // ...
}
```

---

## 📊 ПРИОРИТЕТЫ ИСПРАВЛЕНИЙ

1. **КРИТИЧЕСКИЙ** - БАГ #2 (бесконечный цикл) - **БЛОКИРУЕТ РАБОТУ ПРИЛОЖЕНИЯ**
2. **КРИТИЧЕСКИЙ** - БАГ #1 (Telegram attachments) - **ОСНОВНАЯ ФУНКЦИОНАЛЬНОСТЬ**
3. **ВЫСОКИЙ** - БАГ #5 (scheduler оптимизация) - **ПРОИЗВОДИТЕЛЬНОСТЬ**
4. **СРЕДНИЙ** - БАГ #6 (сериализация targetId) - **ПОТЕНЦИАЛЬНЫЕ ОШИБКИ**
5. **СРЕДНИЙ** - БАГ #3 (MAX targets) - **НЕКОРРЕКТНОЕ ПОВЕДЕНИЕ**
6. **НИЗКИЙ** - БАГ #4 (VK/OK attachments) - **ТРЕБУЕТ ДОПОЛНИТЕЛЬНОГО АНАЛИЗА**

---

## 🔧 СЛЕДУЮЩИЕ ШАГИ

1. ✅ Применить ИСПРАВЛЕНИЕ #2 (бесконечный цикл) - **СРОЧНО**
2. ✅ Применить ИСПРАВЛЕНИЕ #1 (Telegram attachments)
3. ✅ Применить ИСПРАВЛЕНИЕ #4 (сериализация targetId)
4. ✅ Применить ИСПРАВЛЕНИЕ #5 (scheduler оптимизация)
5. ⏳ Проанализировать БАГ #3 (MAX targets)
6. ⏳ Проанализировать БАГ #4 (VK/OK attachments)
7. ✅ Протестировать все исправления

---

## ⚠️ ДОПОЛНИТЕЛЬНЫЕ РЕКОМЕНДАЦИИ

1. **Добавить debounce для всех IPC вызовов** - предотвратить rate limiting
2. **Добавить кэширование для проверки файлов** - уменьшить нагрузку на FS
3. **Использовать `useCallback` для всех функций в useEffect** - предотвратить лишние рендеры
4. **Добавить мониторинг производительности** - отслеживать зависания
5. **Добавить graceful degradation** - если один attachment битый, публиковать остальные
