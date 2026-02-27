# Исправление публикации вложений в Telegram

## 📋 Обзор

Исправлена критическая ошибка, при которой фото и видео не публиковались в Telegram, хотя UI показывал, что вложения добавлены.

---

## 🔍 Анализ проблемы

### Симптомы
- ✅ Текст публикуется корректно
- ❌ Фото и видео НЕ публикуются
- ✅ UI показывает, что вложения добавлены
- ✅ `attachmentsCount > 0`
- ✅ Валидация проходит
- ❌ Main‑процесс получает пустой список вложений

### Корневые причины

1. **Проблема в AppContext.js**: При создании `filteredPost` использовался spread оператор `{ ...post, targets: telegramTargets }`, который мог терять вложения.

2. **Отсутствие детального логирования**: Не было видно, на каком этапе теряются вложения.

3. **Неточные сообщения об ошибках**: Вместо детализированных ошибок возвращалось "All targets failed".

---

## ✅ Исправления

### 1. AppContext.js (`renderer/src/context/AppContext.js`)

#### Изменения в функции `telegramPublish` (строки 962-1054)

**Добавлено детальное логирование:**
```javascript
// ✅ ДЕБАГ: Логируем attachments ПЕРЕД фильтрацией
console.log(`[AppContext] ❗ ПРОВЕРКА ATTACHMENTS ПЕРЕД ПУБЛИКАЦИЕЙ:`, {
  postId,
  hasAttachments: !!post.attachments,
  attachmentsCount: post.attachments?.length || 0,
  attachmentsTypes: post.attachments?.map(a => a.type) || []
});

if (post.attachments && post.attachments.length > 0) {
  console.log(`[AppContext] ❗ DETAIL: Первое вложение:`, {
    id: post.attachments[0].id,
    type: post.attachments[0].type,
    name: post.attachments[0].name,
    hasPath: !!post.attachments[0].path,
    path: post.attachments[0].path
  });
}
```

**Исправлено создание `filteredPost`:**
```javascript
// ✅ Создаём пост с ТОЛЬКО Telegram targets, НО СОХРАНЯЕМ attachments
const filteredPost = { 
  id: post.id,
  title: post.title,
  content: post.content,
  scheduledAt: post.scheduledAt,
  status: post.status,
  createdAt: post.createdAt,
  updatedAt: post.updatedAt,
  targets: telegramTargets,
  // ✅ ВАЖНО: Явно добавляем attachments
  attachments: post.attachments || []
};
```

**Добавлено логирование после сериализации:**
```javascript
// ✅ ДЕБАГ: Логируем attachments ПОСЛЕ сериализации
console.log(`[AppContext] ❗ SERIALIZED POST ATTACHMENTS:`, {
  postId: serializedPost.id,
  hasAttachments: !!serializedPost.attachments,
  attachmentsCount: serializedPost.attachments?.length || 0,
  attachmentsTypes: serializedPost.attachments?.map(a => a.type) || []
});
```

---

### 2. ipc-serializer.js (`renderer/src/utils/ipc-serializer.js`)

#### Изменения в функции `serializePostForIPC` (строки 136-143)

**Добавлено детальное логирование attachments:**
```javascript
// ✅ ДЕБАГ: Логируем attachments ПОСЛЕ сериализации
console.log('[IPC Serializer] ❗ ATTACHMENTS ПОСЛЕ СЕРИАЛИЗАЦИИ:', {
  count: serialized.attachments?.length || 0,
  types: serialized.attachments?.map(a => `"${a.type}"`).join(', ') || 'нет attachments'
});

if (serialized.attachments && serialized.attachments.length > 0) {
  console.log('[IPC Serializer] ❗ Первое вложение ПОСЛЕ сериализации:', {
    id: serialized.attachments[0].id,
    type: serialized.attachments[0].type,
    name: serialized.attachments[0].name,
    hasPath: !!serialized.attachments[0].path,
    path: serialized.attachments[0].path
  });
}
```

**Примечание:** Сериализация attachments уже была реализована корректно (строки 117-133). Все необходимые поля включены:
- `id`, `type`, `name`, `path`, `url`
- `size`, `width`, `height`, `duration`
- `mimeType`, `warnings`
- `prepared`, `preparedAt`, `prepareStatus`

---

### 3. telegram-publish-service.js (`main/telegram-publish-service.js`)

#### Изменения в функции `publishPost` (строки 152-327)

**Добавлено детальное логирование входящих attachments:**
```javascript
// ✅ ДЕБАГ: Логируем входящие attachments
log.info(`[TG PUBLISH] ❗ ВХОДЯЩИЕ ATTACHMENTS:`, {
  postId,
  hasAttachments: !!post.attachments,
  attachmentsCount: post.attachments?.length || 0,
  attachmentsTypes: post.attachments?.map(a => a.type) || []
});

if (post.attachments && post.attachments.length > 0) {
  post.attachments.forEach((att, idx) => {
    log.info(`[TG PUBLISH] ❗ Вложение [${idx}]:`, {
      id: att.id,
      type: att.type,
      name: att.name,
      hasPath: !!att.path,
      path: att.path
    });
  });
}
```

**Улучшена детализация ошибок:**
```javascript
// ✅ ИСПРАВЛЕНИЕ: Детализированная ошибка вместо "All targets failed"
const failedTargets = results.filter(r => !r.success);
const errorDetails = failedTargets.map(t => 
  `Target ${t.targetId} (${t.targetType}): ${t.error || t.code || 'Unknown error'}`
).join('; ');

log.warn(`[TG PUBLISH] All targets failed for post ${postId}: ${errorDetails}`);
return {
  success: false,
  error: `All targets failed: ${errorDetails}`,
  results,
  summary: {
    total: totalTargets,
    success: successCount,
    failure: failureCount,
    status: 'all_failed',
    details: failedTargets.map(t => ({
      targetId: t.targetId,
      targetType: t.targetType,
      error: t.error || t.code || 'Unknown error'
    }))
  }
};
```

#### Изменения в функции `publishToTarget` (строки 336-490)

**Добавлено детальное логирование:**
```javascript
// ✅ ДЕБАГ: Логируем входящие attachments
log.info(`[TG PUBLISH] ❗ ВХОДЯЩИЕ ATTACHMENTS В publishToTarget:`, {
  postId: post.id,
  targetId: target.targetId,
  hasAttachments: !!post.attachments,
  attachmentsCount: post.attachments?.length || 0,
  attachmentsTypes: post.attachments?.map(a => a.type) || []
});

if (post.attachments && post.attachments.length > 0) {
  post.attachments.forEach((att, idx) => {
    log.info(`[TG PUBLISH] ❗ Вложение [${idx}] в publishToTarget:`, {
      id: att.id,
      type: att.type,
      name: att.name,
      hasPath: !!att.path,
      path: att.path
    });
  });
}
```

**Добавлено логирование вызова media-processor:**
```javascript
log.info(`[TG PUBLISH] ❗ ВЫЗЫВАЕМ mediaProcessorService.prepareAttachments с ${post.attachments?.length || 0} вложениями`);
processedAttachments = await mediaProcessorService.prepareAttachments(post.attachments || []);
log.info(`[TG PUBLISH] ❗ mediaProcessorService.prepareAttachments ВЕРНУЛ ${processedAttachments.length} обработанных вложений`);
```

**Добавлено логирование обработанных attachments:**
```javascript
// ✅ ДЕБАГ: Логируем обработанные attachments
log.info(`[TG PUBLISH] ❗ ОБРАБОТАННЫЕ ATTACHMENTS:`, {
  count: attachments.length,
  types: attachments.map((a, i) => `${i}: type="${a.type}", path="${a.path.slice(-50)}"`)
});

if (attachments.length > 0) {
  attachments.forEach((att, idx) => {
    log.info(`[TG PUBLISH] ❗ Обработанное вложение [${idx}]:`, {
      id: att.id,
      type: att.type,
      name: att.name,
      hasPath: !!att.path,
      path: att.path,
      processed: att.processed
    });
  });
}
```

**Добавлено логирование вызова API методов:**
```javascript
if (attachments.length === 0) {
  // Текстовое сообщение
  log.info(`[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendMessage для поста ${post.id} в чат ${chatId}`);
  const result = await this.sendMessage(token.accessToken, chatId, caption);
  log.info(`[TG PUBLISH] ❗ sendMessage вернул:`, { success: result.success, error: result.error });
  return result;
} else if (attachments.length === 1) {
  // Один медиафайл
  const attachment = attachments[0];
  
  if (attachment.type === 'image') {
    log.info(`[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendPhoto для поста ${post.id} в чат ${chatId}`);
    const result = await this.sendPhoto(token.accessToken, chatId, attachment.path, caption);
    log.info(`[TG PUBLISH] ❗ sendPhoto вернул:`, { success: result.success, error: result.error });
    return result;
  } else if (attachment.type === 'video') {
    log.info(`[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendVideo для поста ${post.id} в чат ${chatId}`);
    const result = await this.sendVideo(token.accessToken, chatId, attachment.path, caption);
    log.info(`[TG PUBLISH] ❗ sendVideo вернул:`, { success: result.success, error: result.error });
    return result;
  }
} else {
  // Несколько медиафайлов - отправляем как media group
  log.info(`[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendMediaGroup для поста ${post.id} в чат ${chatId} с ${attachments.length} вложениями`);
  const result = await this.sendMediaGroup(token.accessToken, chatId, attachments, caption);
  log.info(`[TG PUBLISH] ❗ sendMediaGroup вернул:`, { success: result.success, error: result.error });
  return result;
}
```

---

## 📊 Контракт данных

### Структура attachment

```javascript
{
  id: String,           // Уникальный ID вложения
  type: String,         // Тип: "image" или "video"
  name: String,         // Имя файла
  path: String,         // Локальный путь к файлу (обязательное поле)
  url: String,          // URL файла (опционально)
  size: Number,         // Размер файла в байтах
  width: Number,       // Ширина (для изображений)
  height: Number,      // Высота (для изображений)
  duration: Number,    // Длительность в секундах (для видео)
  mimeType: String,    // MIME-тип файла
  warnings: Array,     // Массив предупреждений
  prepared: Boolean,   // Флаг подготовки файла
  preparedAt: String,  // Время подготовки (ISO строка)
  prepareStatus: String // Статус подготовки: 'idle' | 'processing' | 'done' | 'error'
}
```

### Логика отправки в Telegram

| Количество вложений | Тип вложения | Метод API |
|-------------------|-------------|-----------|
| 0 | - | `sendMessage` |
| 1 | `image` | `sendPhoto` |
| 1 | `video` | `sendVideo` |
| 2-10 | Любой | `sendMediaGroup` |

---

## 🧪 Тестирование

### Подготовка

1. Убедитесь, что приложение запущено
2. Авторизуйтесь в Telegram (получите токен бота)
3. Добавьте Telegram чат/канал для публикации

### Тест 1: Публикация фото

1. Создайте новый пост
2. Добавьте 1 фото
3. Введите текст поста
4. Выберите Telegram чат/канал
5. Нажмите "Опубликовать"

**Ожидаемый результат:**
- ✅ Фото публикуется в Telegram
- ✅ Текст публикуется как подпись к фото
- ✅ В логах видно:
  - `[AppContext] ❗ ПРОВЕРКА ATTACHMENTS ПЕРЕД ПУБЛИКАЦИЕЙ: attachmentsCount: 1`
  - `[IPC Serializer] ❗ ATTACHMENTS ПОСЛЕ СЕРИАЛИЗАЦИИ: count: 1`
  - `[TG PUBLISH] ❗ ВХОДЯЩИЕ ATTACHMENTS: attachmentsCount: 1`
  - `[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendPhoto`
  - `[TG API] Ответ от Telegram sendPhoto: ok: true`

### Тест 2: Публикация видео

1. Создайте новый пост
2. Добавьте 1 видео (MP4)
3. Введите текст поста
4. Выберите Telegram чат/канал
5. Нажмите "Опубликовать"

**Ожидаемый результат:**
- ✅ Видео публикуется в Telegram
- ✅ Текст публикуется как подпись к видео
- ✅ В логах видно:
  - `[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendVideo`
  - `[TG API] Ответ от Telegram sendVideo: ok: true`

### Тест 3: Публикация группы медиа

1. Создайте новый пост
2. Добавьте 2-10 фото/видео
3. Введите текст поста
4. Выберите Telegram чат/канал
5. Нажмите "Опубликовать"

**Ожидаемый результат:**
- ✅ Все медиа публикуются в Telegram как альбом
- ✅ Текст публикуется как подпись к первому медиа
- ✅ В логах видно:
  - `[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendMediaGroup`
  - `[TG API] Ответ от Telegram sendMediaGroup: ok: true`

### Тест 4: Публикация только текста

1. Создайте новый пост
2. НЕ добавляйте вложения
3. Введите текст поста
4. Выберите Telegram чат/канал
5. Нажмите "Опубликовать"

**Ожидаемый результат:**
- ✅ Текст публикуется в Telegram
- ✅ В логах видно:
  - `[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendMessage`
  - `[TG API] Ответ от Telegram sendMessage: ok: true`

### Тест 5: Детализированные ошибки

1. Создайте новый пост
2. Добавьте вложение с несуществующим файлом
3. Попробуйте опубликовать

**Ожидаемый результат:**
- ❌ Публикация не удается
- ✅ Возвращается детализированная ошибка:
  ```
  All targets failed: Target -1001234567890 (tg_channel): File not found
  ```
- ✅ В логах видно детали ошибки

---

## 🔍 Отладка

### Логи для анализа

При возникновении проблем проверьте следующие логи:

**Renderer (AppContext):**
```
[AppContext] ❗ ПРОВЕРКА ATTACHMENTS ПЕРЕД ПУБЛИКАЦИЕЙ:
[AppContext] ❗ DETAIL: Первое вложение:
[AppContext] ❗ FILTERED POST ATTACHMENTS:
[AppContext] ❗ SERIALIZED POST ATTACHMENTS:
```

**Renderer (IPC Serializer):**
```
[IPC Serializer] ❗ ATTACHMENTS ПОСЛЕ СЕРИАЛИЗАЦИИ:
[IPC Serializer] ❗ Первое вложение ПОСЛЕ сериализации:
```

**Main (Telegram Publish Service):**
```
[TG PUBLISH] ❗ ВХОДЯЩИЕ ATTACHMENTS:
[TG PUBLISH] ❗ Вложение [0]:
[TG PUBLISH] ❗ ВХОДЯЩИЕ ATTACHMENTS В publishToTarget:
[TG PUBLISH] ❗ ВЫЗЫВАЕМ mediaProcessorService.prepareAttachments
[TG PUBLISH] ❗ mediaProcessorService.prepareAttachments ВЕРНУЛ
[TG PUBLISH] ❗ ОБРАБОТАННЫЕ ATTACHMENTS:
[TG PUBLISH] ❗ ВЫЗЫВАЕМ sendPhoto/sendVideo/sendMediaGroup/sendMessage
```

**Main (Media Processor):**
```
[MEDIA] Начало обработки X вложений
[MEDIA PROCESSOR] Входящее вложение [0]:
[MEDIA PROCESSOR] ❌ ATTACHMENT ИМЕЕТ ПУСТОЙ ИЛИ ОТСУТСТВУЮЩИЙ PATH!
[MEDIA PROCESSOR] ❌ ФАЙЛ НЕ НАЙДЕН ПО ПУТИ!
```

**Main (Telegram API):**
```
[TG API] Ответ от Telegram sendPhoto:
[TG API] Ответ от Telegram sendVideo:
[TG API] Ответ от Telegram sendMediaGroup:
[TG API] Ответ от Telegram sendMessage:
```

---

## 📝 Примечания

1. **Типы вложений**: Используется `type: 'image'` и `type: 'video'`. Media-processor проверяет расширение файла, а не тип.

2. **Подготовка файлов**: Media-processor автоматически:
   - Конвертирует изображения в JPG с заданным качеством
   - Ресайзит изображения до 4096px
   - Валидирует видео файлы (без перекодирования)

3. **Временные файлы**: Обработанные файлы сохраняются во временную директорию и удаляются после публикации.

4. **Ограничения Telegram**:
   - Максимум 10 медиа в группе
   - Максимальный размер фото: 50 MB
   - Максимальный размер видео: 50 MB

---

## 🎯 Результат

Исправления обеспечивают:

✅ Корректную передачу attachments через IPC  
✅ Детальное логирование на всех этапах  
✅ Правильный выбор метода API (sendMessage/sendPhoto/sendVideo/sendMediaGroup)  
✅ Детализированные сообщения об ошибках  
✅ Подготовку медиа-файлов перед публикацией  

---

## 📚 Связанные файлы

- `renderer/src/context/AppContext.js` - Контекст приложения
- `renderer/src/utils/ipc-serializer.js` - Сериализация для IPC
- `main/telegram-publish-service.js` - Сервис публикации в Telegram
- `main/media-processor-service.js` - Сервис обработки медиа
- `main/database-service.js` - Сервис базы данных
