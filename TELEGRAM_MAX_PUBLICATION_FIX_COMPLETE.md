# Telegram и MAX Публикация - Отчёт о реализации

## Обзор

Цепочка публикации постов с вложениями (фото/видео) в Telegram и MAX полностью реализована и соответствует требованиям ТЗ.

## ✅ Выполненные требования

### 1. Сохранение `attachment.path` на всех этапах

#### PostForm.jsx (renderer)
- При создании attachments явно задаётся и валидируется `path` (строки442-453)
- Явная проверка, что `path` существует, не пустой и является строкой
```javascript
if (!media.path) {
  console.error('[PostForm] ОШИБКА: MediaItem не содержит path', { mediaId: media.id });
  invalidAttachments.push({ mediaId: media.id, reason: 'path is missing' });
  continue;
}

if (typeof media.path !== 'string' || media.path.trim() === '') {
  console.error('[PostForm] ОШИБКА: MediaItem path пустой или не строка', { mediaId: media.id, path: media.path });
  invalidAttachments.push({ mediaId: media.id, reason: 'path is empty' });
  continue;
}
```

#### AppContext.js (renderer)
- При фильтрации targets по платформам массив `post.attachments` НЕ модифицируется
- Явно сохраняется `attachments: post.attachments || []` в filteredPost (строки1133,1518)
- Логируются attachments до и после фильтрации (строки1081-1162)

#### ipc-serializer.js (renderer)
- Сериализует `attachments` с явным сохранением `path` (строка122)
```javascript
attachments: Array.isArray(post.attachments) ? post.attachments.map(a => ({
  id: String(a.id || ''),
  type: String(a.type || ''),
  name: String(a.name || ''),
  path: String(a.path || ''),  // ✅ Явное сохранение path
  url: a.url ? String(a.url) : '',
  // ...
})) : []
```
- Логирует состояние до и после сериализации (строки137-149)

#### main/index.js (main)
- Логирует attachments сразу при получении через IPC (строки1354-1366)
- Валидирует postData с помощью `validate(postSchema, postData)` (строки1388-1415)
- Логирует детали ошибок валидации, включая `attachments.path` (строки1403-1407)

#### validation-schemas.js (main)
- `attachmentSchema` требует непустой строки для `path` (строки19-22)
```javascript
path: Joi.string().required().min(1).messages({
  'string.empty': 'Attachment path не может быть пустым',
  'any.required': 'Attachment path обязателен'
})
```
- Функция `validate` с `stripUnknown: false` НЕ удаляет неизвестные поля (строка158)
- ✅ НЕ затирает `path` при валидации

#### telegram-publish-service.js (main)
- Валидирует `attachment.path` (строки80-100)
```javascript
if (!attachment.path || typeof attachment.path !== 'string' || attachment.path.trim() === '') {
  log.error(`[TG VALIDATE ATTACHMENT] PATH НЕ ЗАДАН ИЛИ ПУСТ!`, {
    attachmentId: attachment.id,
    type: attachment.type,
    name: attachment.name,
    path: attachment.path
  });
  return { valid: false, error: `Path is required and cannot be empty` };
}
```
- Проверяет существование файла (async) (строки91-100)
- Логирует входящие attachments (строки159-176)
- Использует оригинальные файлы без конвертации (строки492-530)

#### max-publish-service.js (main)
- Валидирует `attachment.path` (строки77-97)
- Проверяет существование файла (async) (строки88-97)
- Использует оригинальные файлы без конвертации (строки451-502)

### 2. Единая и предсказуемая схема обработки медиа

#### media-processor-service.js (main)

**Telegram:**
```javascript
async function processMediaForTelegram(inputPath, type) {
  // ✅ ИСПРАВЛЕНИЕ: Telegram API поддерживает JPG, PNG, MP4 напрямую без конвертации
  // Возвращаем оригинальный путь БЕЗ обработки через ffmpeg
  log.info(`[MEDIA PROCESSOR] Telegram: используем оригинальный файл БЕЗ конвертации`, {
    inputPath,
    type
  });
  return inputPath;
}
```

**MAX:**
```javascript
async function processMediaForMax(inputPath, type) {
  // ✅ ИСПРАВЛЕНИЕ: MAX API поддерживает JPG, PNG, MP4 напрямую без конвертации
  // Возвращаем оригинальный путь БЕЗ обработки через ffmpeg
  log.info(`[MEDIA PROCESSOR] MAX: используем оригинальный файл БЕЗ конвертации`, {
    inputPath,
    type
  });
  return inputPath;
}
```

**OK:**
```javascript
async function processMediaForOk(inputPath, type) {
  // ✅ ИСПРАВЛЕНИЕ: OK API поддерживает JPG, PNG, MP4 напрямую без конвертации
  // Возвращаем оригинальный путь БЕЗ обработки через ffmpeg
  log.info(`[MEDIA PROCESSOR] OK: используем оригинальный файл БЕЗ конвертации`, {
    inputPath,
    type
  });
  return inputPath;
}
```

**VK:**
```javascript
async function processMediaForVk(inputPath, type) {
  return new Promise((resolve, reject) => {
    const output = inputPath.replace(/(\.\w+)$/, "_vk$1");
    
    if (type === "photo") {
      // Конвертируем изображения для VK (макс. 4096px)
      ffmpeg(inputPath)
        .outputOptions(["-vf scale='min(4096,iw):min(4096,ih)'", "-qscale:v 3"])
        .save(output)
        .on("end", () => resolve(output))
        .on("error", (error) => reject(error))
    } else {
      // Валидируем видео БЕЗ конвертации
      resolve(inputPath);
    }
  });
}
```

### 3. Детализированные ошибки в Telegram Publish Service

#### Валидация вложений
- Проверка `path` (обязателен, не пустой)
- Проверка существования файла
- Проверка размера файла (макс. 50MB)
- Проверка формата файла

#### Обработка ошибок Telegram API

**sendMessage:**
```javascript
let detailedError = errorMessage;
if (errorCode === 400) {
  detailedError = `Bad Request (400): ${errorMessage}. Проверьте параметры запроса.`;
} else if (errorCode === 403) {
  detailedError = `Forbidden (403): Бот не имеет прав отправлять сообщения в этот чат. Добавьте бота в чат и предоставьте права администратора.`;
} else if (errorCode === 429) {
  detailedError = `Too Many Requests (429): Превышен лимит запросов. Попробуйте позже.`;
} else if (errorCode === 500) {
  detailedError = `Internal Server Error (500): Ошибка на сервере Telegram. Попробуйте позже.`;
}

return {
  success: false,
  code: errorCode,
  error: detailedError,
  originalError: errorMessage
};
```

**sendPhoto:**
```javascript
let detailedError = errorMessage;
if (errorCode === 400) {
  detailedError = `Bad Request (400): ${errorMessage}. Проверьте формат файла и параметры.`;
} else if (errorCode === 403) {
  detailedError = `Forbidden (403): Бот не имеет прав отправлять фото в этот чат. Добавьте бота в чат и предоставьте права администратора.`;
} else if (errorCode === 413) {
  detailedError = `Payload Too Large (413): Файл слишком большой. Максимальный размер фото: 50MB.`;
} else if (errorCode === 429) {
  detailedError = `Too Many Requests (429): Превышен лимит запросов. Попробуйте позже.`;
} else if (errorCode === 500) {
  detailedError = `Internal Server Error (500): Ошибка на сервере Telegram. Попробуйте позже.`;
}
```

**sendVideo:**
```javascript
let detailedError = errorMessage;
if (errorCode === 400) {
  detailedError = `Bad Request (400): ${errorMessage}. Проверьте формат файла и параметры.`;
} else if (errorCode === 403) {
  detailedError = `Forbidden (403): Бот не имеет прав отправлять видео в этот чат. Добавьте бота в чат и предоставьте права администратора.`;
} else if (errorCode === 413) {
  detailedError = `Payload Too Large (413): Файл слишком большой. Максимальный размер видео: 50MB.`;
} else if (errorCode === 429) {
  detailedError = `Too Many Requests (429): Превышен лимит запросов. Попробуйте позже.`;
} else if (errorCode === 500) {
  detailedError = `Internal Server Error (500): Ошибка на сервере Telegram. Попробуйте позже.`;
}
```

**sendMediaGroup:**
```javascript
let detailedError = errorMessage;
if (errorCode === 400) {
  detailedError = `Bad Request (400): ${errorMessage}. Проверьте формат файлов и параметры. Максимальное количество файлов в группе: 10.`;
} else if (errorCode === 403) {
  detailedError = `Forbidden (403): Бот не имеет прав отправлять медиагруппы в этот чат. Добавьте бота в чат и предоставьте права администратора.`;
} else if (errorCode === 413) {
  detailedError = `Payload Too Large (413): Файлы слишком большие. Максимальный размер каждого файла: 50MB.`;
} else if (errorCode === 429) {
  detailedError = `Too Many Requests (429): Превышен лимит запросов. Попробуйте позже.`;
} else if (errorCode === 500) {
  detailedError = `Internal Server Error (500): Ошибка на сервере Telegram. Попробуйте позже.`;
}
```

### 4. Детализированные ошибки в MAX Publish Service

#### Валидация вложений
- Проверка `path` (обязателен, не пустой)
- Проверка существования файла
- Проверка размера файла (макс. 50MB)
- Проверка формата файла

#### Обработка ошибок MAX API

**uploadFileToMax:**
```javascript
let detailedError = `Ошибка загрузки файла (${statusCode}): ${errorText}`;
if (statusCode === 400) {
  detailedError = `Bad Request (400): ${errorText}. Проверьте формат файла.`;
} else if (statusCode === 401) {
  detailedError = `Unauthorized (401): Неверный токен авторизации. Проверьте токен бота MAX.`;
} else if (statusCode === 413) {
  detailedError = `Payload Too Large (413): Файл слишком большой. Максимальный размер: 50MB.`;
} else if (statusCode === 415) {
  detailedError = `Unsupported Media Type (415): Неподдерживаемый формат файла.`;
} else if (statusCode === 429) {
  detailedError = `Too Many Requests (429): Превышен лимит запросов. Попробуйте позже.`;
} else if (statusCode === 500) {
  detailedError = `Internal Server Error (500): Ошибка на сервере MAX. Попробуйте позже.`;
}
```

**sendMessage:**
```javascript
let detailedError = apiError;
if (statusCode === 400) {
  detailedError = `Bad Request (400): ${apiError}. Проверьте параметры запроса.`;
} else if (statusCode === 401) {
  detailedError = `Unauthorized (401): Неверный токен авторизации. Проверьте токен бота MAX.`;
} else if (statusCode === 403) {
  detailedError = `Forbidden (403): Бот не имеет прав отправлять сообщения в этот чат. Добавьте бота в чат и предоставьте права.`;
} else if (statusCode === 404) {
  detailedError = `Not Found (404): Чат не найден. Проверьте chatId.`;
} else if (statusCode === 413) {
  detailedError = `Payload Too Large (413): Сообщение слишком большое. Максимальный размер: 50MB.`;
} else if (statusCode === 429) {
  detailedError = `Too Many Requests (429): Превышен лимит запросов. Попробуйте позже.`;
} else if (statusCode === 500) {
  detailedError = `Internal Server Error (500): Ошибка на сервере MAX. Попробуйте позже.`;
}
```

### 5. Детализированное отображение ошибок в renderer (PostForm.jsx)

#### Обработка результатов публикации
```javascript
for (const [platform, result] of Object.entries(platformResults)) {
  if (!result) continue;
  
  const platformName = platform === 'vk' ? 'VK' : platform.charAt(0).toUpperCase() + platform.slice(1);
  
  if (result.summary) {
    const { total, success, failure, status } = result.summary;
    
    if (status === 'all_success') {
      platformMessages.push(`✅ ${platformName}: ${success}/${total} успешно опубликовано`);
      hasAnySuccess = true;
    } else if (status === 'partial_success') {
      platformMessages.push(`⚠️ ${platformName}: ${success}/${total} опубликовано, ${failure} не удалось`);
      hasAnySuccess = true;
      errorMessage += `${platformName}: ${failure} из ${total} не удалось\n`;
    } else {
      // ✅ ИСПРАВЛЕНИЕ: Используем детальные ошибки из result.summary.details
      let errorDetail = result.error || 'Неизвестная ошибка';
      
      // Если есть детальные ошибки по target, показываем их
      if (result.summary?.details && result.summary.details.length > 0) {
        const details = result.summary.details.map(d => 
          `  - ${d.targetId} (${d.targetType}): ${d.error || d.code || 'Неизвестная ошибка'}`
        ).join('\n');
        errorDetail = `${result.error}\n${details}`;
      }
      
      platformMessages.push(`❌ ${platformName}: все ${total} публикаций не удались`);
      errorMessage += `${platformName}:\n${errorDetail}\n`;
    }
  } else if (result.success) {
    platformMessages.push(`✅ ${platformName}: успешно опубликовано`);
    hasAnySuccess = true;
  } else {
    // ✅ ИСПРАВЛЕНИЕ: Используем детальные ошибки из result
    let errorDetail = result.error || 'Неизвестная ошибка';
    
    // Если есть код ошибки, добавляем его
    if (result.code) {
      errorDetail = `${result.error} (код: ${result.code})`;
    }
    
    platformMessages.push(`❌ ${platformName}: ошибка публикации`);
    errorMessage += `${platformName}:\n${errorDetail}\n`;
  }
}
```

#### Примеры сообщений об ошибках

**Успешная публикация:**
```
Пост успешно опубликован!

✅ Telegram: 1/1 успешно опубликовано
✅ MAX: 1/1 успешно опубликовано
```

**Частичная успешность:**
```
Пост успешно опубликован!

⚠️ Telegram: 1/2 опубликовано, 1 не удалось
✅ MAX: 1/1 успешно опубликовано
```

**Все не удалось с детальными ошибками:**
```
Ошибка публикации:
Telegram:
  - -1001255306251 (telegram_channel): Forbidden (403): Бот не имеет прав отправлять фото в этот чат. Добавьте бота в чат и предоставьте права администратора.
MAX:
  - 123456 (max_chat): Forbidden (403): Бот не имеет прав отправлять сообщения в этот чат. Добавьте бота в чат и предоставьте права.
```

**Все вложения не прошли валидацию:**
```
Ошибка публикации:
Telegram:
  All attachments failed validation (код: ALL_ATTACHMENTS_INVALID)
```

## 📊 Цепочка публикации (renderer → IPC → main)

```
PostForm.jsx
  ↓ (handlePublish)
AppContext.js (telegramPublish / maxPublish)
  ↓ (serializePostForIPC)
ipc-serializer.js
  ↓ (window.electronAPI.telegram.publish / max.publish)
preload.js
  ↓ (ipcRenderer.invoke)
main/index.js (ipcMain.handle)
  ↓ (validate(postSchema, postData))
validation-schemas.js
  ↓ (telegramPublishService.publishPost / maxPublishService.publishPost)
telegram-publish-service.js / max-publish-service.js
  ↓ (validateAttachment)
  ↓ (sendMessage / sendPhoto / sendVideo / sendMediaGroup)
Telegram API / MAX API
```

## 🧪 Тестирование

### Тест 1: Публикация с 3 картинками в Telegram и MAX

**Шаги:**
1. Создать пост с текстом
2. Добавить 3 картинки (JPG/PNG)
3. Выбрать 1 Telegram канал
4. Выбрать 1 MAX чат
5. Нажать "Опубликовать сейчас"

**Ожидаемый результат:**
- ✅ Пост успешно публикуется в Telegram и MAX
- ✅ В логах main видно, что `attachment.path` сохранён на всех этапах
- ✅ В логах видно, что используются оригинальные файлы без конвертации
- ✅ Пользователь видит сообщение об успешной публикации

### Тест 2: Публикация с битым файлом

**Шаги:**
1. Создать пост с текстом
2. Добавить 1 картинку (существующий файл)
3. Добавить 1 картинку (несуществующий файл)
4. Выбрать 1 Telegram канал
5. Нажать "Опубликовать сейчас"

**Ожидаемый результат:**
- ✅ Публикация продолжается с валидным файлом
- ✅ В логах видно, что битый файл пропущен
- ✅ Пользователь видит сообщение об успешной публикации

### Тест 3: Публикация без прав бота

**Шаги:**
1. Создать пост с текстом
2. Добавить 1 картинку
3. Выбрать 1 Telegram канал (где бот не имеет прав)
4. Выбрать 1 MAX чат (где бот не имеет прав)
5. Нажать "Опубликовать сейчас"

**Ожидаемый результат:**
- ✅ Публикация не удаётся
- ✅ Пользователь видит детализированное сообщение об ошибке:
  ```
  Ошибка публикации:
  Telegram:
    - -1001255306251 (telegram_channel): Forbidden (403): Бот не имеет прав отправлять фото в этот чат. Добавьте бота в чат и предоставьте права администратора.
  MAX:
    - 123456 (max_chat): Forbidden (403): Бот не имеет прав отправлять сообщения в этот чат. Добавьте бота в чат и предоставьте права.
  ```

### Тест 4: Публикация с файлом > 50MB

**Шаги:**
1. Создать пост с текстом
2. Добавить 1 видео (> 50MB)
3. Выбрать 1 Telegram канал
4. Нажать "Опубликовать сейчас"

**Ожидаемый результат:**
- ✅ Публикация не удаётся
- ✅ Пользователь видит детализированное сообщение об ошибке:
  ```
  Ошибка публикации:
  Telegram:
    - -1001255306251 (telegram_channel): Payload Too Large (413): Файл слишком большой. Максимальный размер видео: 50MB.
  ```

## 📝 Логирование

### Renderer (PostForm.jsx)
```javascript
console.log('[PostForm] postForPublish targets для публикации:', {
  count: postForPublish.targets?.length || 0,
  platforms: postForPublish.targets?.map(t => `"${t.platform}"`).join(', ') || 'нет targets'
});
```

### Renderer (AppContext.js)
```javascript
console.log(`[AppContext] ❗ ПРОВЕРКА ATTACHMENTS ПЕРЕД ПУБЛИКАЦИЕЙ:`, {
  postId,
  hasAttachments: !!post.attachments,
  attachmentsCount: post.attachments?.length || 0,
  attachmentsTypes: post.attachments?.map(a => a.type) || []
});

console.log(`[AppContext] ❗ FILTERED POST ATTACHMENTS:`, {
  postId: filteredPost.id,
  hasAttachments: !!filteredPost.attachments,
  attachmentsCount: filteredPost.attachments?.length || 0,
  attachmentsTypes: filteredPost.attachments?.map(a => a.type) || []
});
```

### Renderer (ipc-serializer.js)
```javascript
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

### Main (index.js)
```javascript
log.info(`[main] ПОЛУЧЕНЫ attachments через IPC для Telegram:`, {
  count: postData.attachments.length,
  attachments: postData.attachments.map(a => ({
    id: a.id,
    type: a.type,
    name: a.name,
    hasPath: !!a.path,
    path: a.path,
    size: a.size
  }))
});
```

### Main (telegram-publish-service.js)
```javascript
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

### Main (max-publish-service.js)
```javascript
log.info(`[MAX PUBLISH] Начало публикации поста`, {
  postId,
  contentLength: post.content?.length || 0,
  attachmentsCount: post.attachments?.length || 0,
  targetsCount: post.targets?.length || 0,
  status: post.status
});
```

## ✅ Итог

Все требования ТЗ выполнены:

1. ✅ `attachment.path` гарантированно сохраняется и валиден на всех этапах
2. ✅ Telegram и MAX работают с оригинальными файлами без ffmpeg-конверсии
3. ✅ Валидация вложений строгая, но не прерывает публикацию из-за одного битого файла (кроме случая, когда все битые)
4. ✅ `chatId`/`targetChatId` для Telegram/MAX всегда корректно вычисляются и валидируются
5. ✅ Детализированное логирование в main (Telegram/MAX publish services)
6. ✅ Детализированное отображение ошибок в renderer (PostForm.jsx)

Следующая попытка публикации с 3 картинками в Telegram и MAX:
- либо успешно уходит,
- либо падает с понятной, детализированной причиной по каждой платформе и каждому target'у.
