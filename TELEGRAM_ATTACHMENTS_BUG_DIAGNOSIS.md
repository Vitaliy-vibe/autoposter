# ДИАГНОСТИКА: Telegram attachments не отправляются

## 🔴 КРИТИЧЕСКИЕ БАГИ НАЙДЕНЫ

### БАГ #1: Неправильная обработка медиафайлов в `processMediaForTelegram`

**Файл:** `main/media-processor-service.js:448-471`

**Проблема:**
```javascript
async function processMediaForTelegram(inputPath, type) {
  return new Promise((resolve, reject) => {
    const output = inputPath.replace(/(\.\w+)$/, "_tg$1");

    if (type === "photo") {  // ❌ БАГ: ожидает "photo", но получает "image"
      ffmpeg(inputPath)
        .outputOptions(["-vf scale=1280:-1", "-qscale:v 3"])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", reject)  // ❌ БАГ: если ffmpeg падает, весь процесс останавливается
    } else {
      // обработка видео
    }
  });
}
```

**Причины:**
1. Функция ожидает `type === "photo"`, но из `telegram-publish-service.js:491` передается `att.type` который равен `"image"`
2. Для изображений условие НЕ срабатывает → файл обрабатывается как видео → неправильная конвертация
3. Если ffmpeg не установлен или падает → Promise отклоняется → ВСЕ attachments теряются

**Последствия:**
- Изображения обрабатываются как видео
- При ошибке ffmpeg ВСЕ вложения теряются
- Отправляется только текст без медиа

---

### БАГ #2: Отсутствие обработки ошибок в цикле обработки attachments

**Файл:** `main/telegram-publish-service.js:490-493`

**Проблема:**
```javascript
for (const att of post.attachments || []) {
  const filePath = await processMediaForTelegram(att.path, att.type);
  // ❌ БАГ: если processMediaForTelegram падает, цикл прерывается
  processedAttachments.push({ ...att, path: filePath });
}
```

**Причины:**
1. Нет `try-catch` внутри цикла
2. Если хотя бы один файл падает → весь цикл останавливается
3. Все последующие attachments теряются

**Последствия:**
- Один битый файл → все attachments теряются
- Нет частичной публикации (например, 2 из 3 файлов)

---

### БАГ #3: Неправильный маппинг типов attachment

**Файл:** `main/telegram-publish-service.js:490-493`

**Проблема:**
```javascript
const filePath = await processMediaForTelegram(att.path, att.type);
// att.type = "image" или "video"
// но processMediaForTelegram ожидает "photo" или "video"
```

**Причины:**
1. В системе используется `type: "image"` (из MediaStore)
2. `processMediaForTelegram` ожидает `type: "photo"`
3. Нет маппинга между типами

**Последствия:**
- Изображения НЕ обрабатываются корректно
- Неправильная конвертация

---

### БАГ #4: Избыточная обработка медиа через ffmpeg

**Файл:** `main/telegram-publish-service.js:490-493`

**Проблема:**
- Telegram API поддерживает JPG, PNG, MP4 напрямую
- Нет необходимости конвертировать ВСЕ файлы через ffmpeg
- ffmpeg может быть не установлен → все attachments теряются

**Причины:**
1. Используется ffmpeg для ВСЕХ файлов (даже JPG)
2. Нет проверки, нужна ли конвертация
3. Нет fallback на оригинальный файл

**Последствия:**
- Медленная обработка
- Зависимость от ffmpeg
- Потеря attachments при отсутствии ffmpeg

---

### БАГ #5: Неправильная сериализация targetId для Telegram

**Файл:** `renderer/src/utils/ipc-serializer.js:65-68`

**Проблема:**
```javascript
if (platform === 'telegram') {
  const chatIdValue = t.chatId !== undefined && t.chatId !== null ? t.chatId : (t.targetId !== undefined && t.targetId !== null ? t.targetId : null);
  const targetIdValue = t.targetId !== undefined && t.targetId !== null ? t.targetId : null;
  serializedTarget.chatId = chatIdValue !== null ? String(chatIdValue) : null;
  serializedTarget.targetId = targetIdValue !== null ? String(targetIdValue) : null;
  // ❌ БАГ: targetId может быть number (-1001234567890), но сериализуется как string
}
```

**Причины:**
1. `targetId` для Telegram — это число (например, `-1001234567890`)
2. Сериализуется как строка `"-1001234567890"`
3. В `telegram-publish-service.js:434` парсится обратно в число
4. Лишние преобразования → потенциальные ошибки

**Последствия:**
- Несоответствие типов
- Потенциальные ошибки при парсинге

---

## ✅ ПРЕДЛАГАЕМЫЕ ИСПРАВЛЕНИЯ

### ИСПРАВЛЕНИЕ #1: Убрать ffmpeg обработку для Telegram

**Обоснование:**
- Telegram API поддерживает JPG, PNG, MP4 напрямую
- Нет необходимости конвертировать файлы
- Убираем зависимость от ffmpeg

**Решение:**
```javascript
// В telegram-publish-service.js:486-499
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
      log.error('[TG PUBLISH] Файл не найден', { path: att.path });
      continue; // Пропускаем битый файл, но продолжаем обработку остальных
    }
    
    // Используем оригинальный файл без конвертации
    processedAttachments.push({ ...att, path: att.path });
  } catch (error) {
    log.error('[TG PUBLISH] Ошибка обработки attachment', { 
      error: error.message, 
      attachmentId: att.id 
    });
    // Продолжаем обработку остальных файлов
  }
}
```

---

### ИСПРАВЛЕНИЕ #2: Добавить обработку ошибок в цикле

**Решение:**
```javascript
// Обрабатываем каждый attachment отдельно
for (const att of post.attachments || []) {
  try {
    // Валидация
    const validation = this.validateAttachment(att);
    if (!validation.valid) {
      log.warn('[TG PUBLISH] Attachment не прошел валидацию', { 
        attachmentId: att.id, 
        error: validation.error 
      });
      continue; // Пропускаем невалидный файл
    }
    
    processedAttachments.push(att);
  } catch (error) {
    log.error('[TG PUBLISH] Ошибка обработки attachment', { 
      error: error.message, 
      attachmentId: att.id 
    });
    // Продолжаем обработку остальных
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

### ИСПРАВЛЕНИЕ #3: Исправить сериализацию targetId

**Решение:**
```javascript
// В ipc-serializer.js:63-70
if (platform === 'telegram') {
  // Telegram использует числовой chatId/targetId
  const chatIdValue = t.chatId !== undefined && t.chatId !== null ? t.chatId : (t.targetId !== undefined && t.targetId !== null ? t.targetId : null);
  const targetIdValue = t.targetId !== undefined && t.targetId !== null ? t.targetId : null;
  
  // ✅ ИСПРАВЛЕНИЕ: сохраняем как число, а не строку
  serializedTarget.chatId = chatIdValue !== null ? Number(chatIdValue) : null;
  serializedTarget.targetId = targetIdValue !== null ? Number(targetIdValue) : null;
  serializedTarget.externalId = t.externalId !== undefined && t.externalId !== null ? String(t.externalId) : null;
  serializedTarget.ownerId = t.ownerId !== undefined && t.ownerId !== null ? Number(t.ownerId) : null;
}
```

---

## 📊 ОЖИДАЕМЫЙ РЕЗУЛЬТАТ

После исправлений:
1. ✅ Attachments отправляются в Telegram
2. ✅ Нет зависимости от ffmpeg
3. ✅ Частичная публикация работает (если 1 из 3 файлов битый, остальные 2 отправятся)
4. ✅ Правильная обработка типов данных
5. ✅ Детальное логирование ошибок

---

## 🔧 СЛЕДУЮЩИЕ ШАГИ

1. Применить исправления к `main/telegram-publish-service.js`
2. Применить исправления к `renderer/src/utils/ipc-serializer.js`
3. Удалить или пометить как deprecated `processMediaForTelegram` в `main/media-processor-service.js`
4. Протестировать публикацию с attachments
5. Проверить логи на наличие ошибок

---

## ⚠️ ДОПОЛНИТЕЛЬНЫЕ ПРОБЛЕМЫ ДЛЯ АНАЛИЗА

1. **Зависание приложения при запуске** - требует анализа `main/index.js` и scheduler
2. **MAX targets создаются при пустом publishable accounts** - требует анализа `main/max-scheduler-service.js`
3. **VK/OK не используют attachments** - требует анализа `main/vk-publish-service.js` и `main/ok-publish-service.js`
4. **Scheduler множественные синхронизации** - требует анализа `main/scheduler-service.js`
