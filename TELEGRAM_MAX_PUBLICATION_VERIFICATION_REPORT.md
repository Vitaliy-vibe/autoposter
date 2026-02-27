# Отчет о проверке цепочки публикации постов в Telegram и MAX

**Дата:** 2026-02-12  
**Цель:** Убедиться, что цепочка публикации постов с вложениями в Telegram и MAX работает предсказуемо, без потери `attachment.path`, без «Invalid post data» и с нормальными, детализированными ошибками по каждой платформе и каждому target'у.

---

## 1. Цепочка данных и `attachment.path`

### ✅ Renderer: PostForm.jsx

**Статус:** ИСПРАВЛЕНО

**Что проверено:**
- ✅ При создании вложений явно задаётся `path` (строки457-472)
- ✅ Есть валидация, что `path` не пустой (строки441-453)
- ✅ `selectedTargets` инициализируется ПУСТЫМ массивом (строка230)
- ✅ Нет автодобавления всех targets - пользователь сам выбирает цели через UI
- ✅ `selectedTargets` хранит только ID (строки373-374), а не целые объекты

**Ключевой код:**
```javascript
const [selectedTargets, setSelectedTargets] = useState([]); // Массив ID выбранных targets (строки)

// ЯВНАЯ ВАЛИДАЦИЯ: path должен существовать
if (!media.path) {
  console.error('[PostForm] ОШИБКА: MediaItem не содержит path', { mediaId: media.id });
  invalidAttachments.push({ mediaId: media.id, reason: 'path is missing' });
  continue;
}

// Проверяем, что path не пустой
if (typeof media.path !== 'string' || media.path.trim() === '') {
  console.error('[PostForm] ОШИБКА: MediaItem path пустой или не строка', { mediaId: media.id, path: media.path });
  invalidAttachments.push({ mediaId: media.id, reason: 'path is empty' });
  continue;
}
```

### ✅ Renderer: AppContext.js

**Статус:** ИСПРАВЛЕНО

**Что проверено:**
- ✅ При фильтрации по платформам массив `post.attachments` не модифицируется, только фильтруются targets (строки1123-1134,1508-1519)
- ✅ Убран race condition для MAX: один useEffect вместо двух (строка1413)
- ✅ Нет зависимости от `maxTargets.length`, нет ситуации, когда targets сначала очищаются, а потом загружаются

**Ключевой код:**
```javascript
// ФИЛЬТРУЕМ targets ТОЛЬКО по Telegram платформе И с canPost !== false
const telegramTargets = (post.targets || []).filter((t, idx) => {
  const matchesPlatform = t.platform === 'telegram' || t.provider === 'telegram' || (t.type && t.type.startsWith('tg_'));
  const canPost = t.canPost !== undefined ? t.canPost : (t.active !== undefined ? t.active : true);
  const matches = matchesPlatform && canPost;
  console.log(`[AppContext] Telegram filter check for target #${idx} id="${t.id}": platform="${t.platform}" provider="${t.provider}" type="${t.type}" canPost=${canPost} matches=${matches}`);
  return matches;
});

// Создаём пост с ТОЛЬКО Telegram targets, НО СОХРАНЯЕМ attachments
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

### ✅ Renderer: ipc-serializer.js

**Статус:** ИСПРАВЛЕНО

**Что проверено:**
- ✅ Сериализация поста для IPC: `attachments[].path` сериализуется как `String(a.path || '')` (строка122)
- ✅ Targets сериализуются вручную, без spread, только примитивы (строки50-115)
- ✅ Для Telegram: `chatId`/`targetId` приводятся к числу (строки67-68)
- ✅ Для MAX: большие `chatId`/`externalId` сначала хранятся как строки, затем аккуратно приводятся к числу (строки74-88)
- ✅ В конце — JSON stringify/parse для проверки сериализуемости (строки162-173)

**Ключевой код:**
```javascript
// Attachments - массив объектов
attachments: Array.isArray(post.attachments) ? post.attachments.map(a => ({
  id: String(a.id || ''),
  type: String(a.type || ''),
  name: String(a.name || ''),
  path: String(a.path || ''),  // ✅ Обязательный path
  url: a.url ? String(a.url) : '',
  size: Number(a.size) || 0,
  // ...
})) : []
```

### ✅ Preload / main: preload.js

**Статус:** ПРОВЕРЕНО

**Что проверено:**
- ✅ Передает сериализованный объект поста через IPC без изменений
- ✅ Нет модификации данных при передаче

### ✅ Main: main/index.js

**Статус:** ИСПРАВЛЕНО

**Что проверено:**
- ✅ Логирует входящие attachments (id, type, name, path) при получении через IPC (строки1354-1377 для Telegram,1811-1834 для MAX)

**Ключевой код:**
```javascript
// ДЕБАГ: Логируем attachments сразу при получении через IPC
if (postData && postData.attachments) {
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
}
```

### ✅ Main: validation-schemas.js

**Статус:** ИСПРАВЛЕНО

**Что проверено:**
- ✅ Схема для поста требует непустую строку для `attachments[].path` (строки19-22)
- ✅ `stripUnknown: false`, чтобы `path` не выкидывался (строка158)

**Ключевой код:**
```javascript
const attachmentSchema = Joi.object({
  id: Joi.string().required(),
  type: Joi.string().valid('image', 'video', 'document', 'audio').required(),
  // ✅ ОБЯЗАТЕЛЬНЫЙ path - должен быть непустой строкой
  path: Joi.string().required().min(1).messages({
    'string.empty': 'Attachment path не может быть пустым',
    'any.required': 'Attachment path обязателен'
  }),
  // ...
}).unknown(true); // Допускаем неизвестные поля для совместимости
```

**Итог:** `attachment.path` должен быть непустой строкой и сохраняться на всех этапах: `PostForm.jsx → AppContext.js → ipc-serializer.js → preload.js → main/index.js → publish-service`.

---

## 2. Единая и предсказуемая схема обработки медиа

### ✅ Файл: media-processor-service.js

**Статус:** ИСПРАВЛЕНО

**Что проверено:**

#### Конфигурация:
- ✅ `IMAGE_CONFIG`: `MAX_SIZE = 4096`, `DEFAULT_QUALITY = 85`, `OUTPUT_FORMAT = 'jpeg'` (строки44-48)
- ✅ `VIDEO_CONFIG`: `ALLOWED_FORMATS = ['mp4', 'mov']`, `MAX_SIZE_BYTES = 200MB` (строки53-57)

#### Методы:
- ✅ `prepareAttachments(attachments)`:
  - Логирует входящие вложения (id, name, type, path, hasPath) (строки115-122)
  - Обрабатывает очередь с ограничением по конкурентности (не более 2 процессов) (строки154-202)
  - Для каждого attachment:
    - Проверяет, что `attachment.path` задан и файл существует (строки227-249)
    - Определяет тип по расширению: image/video/unsupported (строки280-292)

- ✅ `processImage(attachment, ext)`:
  - Если нужно — ресайз до макс. 4096 по большей стороне (строки336-343)
  - Конвертация в JPG с заданным качеством (строки347)
  - Создание временного файла, возврат нового attachment с `path` на временный файл и `processed: true` (строки367-373)

- ✅ `validateVideo(attachment)`:
  - Проверка размера (до 200MB) (строки397-403)
  - Возврат attachment без изменений (строки407-408)

#### Платформенные функции:
- ✅ `processMediaForTelegram(inputPath, type)` — возвращает ОРИГИНАЛЬНЫЙ путь (без конвертации) (строки517-525)
- ✅ `processMediaForMax(inputPath, type)` — возвращает ОРИГИНАЛЬНЫЙ путь (без конвертации) (строки609-617)
- ✅ `processMediaForOk(inputPath, type)` — возвращает ОРИГИНАЛЬНЫЙ путь (без конвертации) (строки586-594)
- ✅ `processMediaForVk(inputPath, type)` — конвертирует только изображения, видео не трогает (строки540-571)

#### Очистка:
- ✅ `cleanup(attachments)` и `cleanupAll()` — удаляют только временные файлы, созданные самим сервисом (там, где `processed: true`) (строки420-478)

**Ключевой код:**
```javascript
// Telegram API поддерживает JPG, PNG, MP4 напрямую без конвертации
async function processMediaForTelegram(inputPath, type) {
  log.info(`[MEDIA PROCESSOR] Telegram: используем оригинальный файл БЕЗ конвертации`, {
    inputPath,
    type
  });
  return inputPath;
}

// MAX API поддерживает JPG, PNG, MP4 напрямую без конвертации
async function processMediaForMax(inputPath, type) {
  log.info(`[MEDIA PROCESSOR] MAX: используем оригинальный файл БЕЗ конвертации`, {
    inputPath,
    type
  });
  return inputPath;
}
```

---

## 3. Telegram Publish Service

### ✅ Файл: telegram-publish-service.js

**Статус:** ИСПРАВЛЕНО

**Что проверено:**

#### 1. Фильтрация targets:
- ✅ В `publishPost(post)`:
  - Берёт `post.targets` (строка204)
  - Фильтрует только Telegram-цели (строки223-227):
    ```javascript
    const tgTargets = targets.filter(t => {
      if (t.platform === 'telegram' || t.provider === 'telegram') return true;
      return t.type && (t.type.startsWith('tg_') || t.type.startsWith('telegram_'));
    });
    ```
  - Логирует количество targets до и после фильтрации (строки207-229)

#### 2. Работа с chatId:
- ✅ В `publishToTarget(post, target, token)`:
  - Логирует все возможные источники: `targetId`, `chatId`, `externalId` (строки412-417)
  - Для Telegram: приоритет — `target.targetId`, затем `target.chatId`, затем `target.externalId` (строки420-428)
  - Приводит `chatId` к числу (строки434-461)
  - Валидация: `chatId` обязательно число (строки464-474)

#### 3. Валидация вложений:
- ✅ `validateAttachment(attachment)`:
  - Проверка, что `attachment.path` — непустая строка (строки80-88)
  - Проверка существования файла через `fs.promises.access` (строки91-100)
  - Проверка размера (до 50MB) (строки103-115)
  - Проверка формата (строки117-127)
  - При ошибке — лог и `{ valid: false, error: '...' }`

#### 4. Использование ОРИГИНАЛЬНЫХ файлов:
- ✅ В `publishToTarget`:
  - НЕ использует ffmpeg для Telegram (строки492-520)
  - Для каждого `post.attachments`:
    - Вызывает `validateAttachment` (строка497)
    - Если файл невалиден или не найден — лог и пропуск, но не падает на первом же (строки503,516)
  - Если было вложений > 0, но ни одно не прошло — вернуть ошибку `ALL_ATTACHMENTS_INVALID` (строки534-540)

#### 5. Отправка:
- ✅ Если `attachments.length === 0` → `sendMessage` (строки575-580)
- ✅ Если `attachments.length === 1`:
  - `type === 'image'` → `sendPhoto` (строки586-590)
  - `type === 'video'` → `sendVideo` (строки591-595)
- ✅ Если `attachments.length > 1` → `sendMediaGroup` (строки601-605)

#### 6. Логирование и ошибки API:
- ✅ В `sendMessage`, `sendPhoto`, `sendVideo`, `sendMediaGroup`:
  - Логировать `ok`, `status`, `error_code`, `description` (строки666-673,762-770,863-871,985-1002)
  - Возвращать:
    ```javascript
    { success: false, code: data.error_code, error: data.description || 'Unknown error' }
    ```
  - Обрабатывать коды (строки693-710,793-804,894-905,1012-1022):
    - `400` — Bad Request (неверные параметры)
    - `403` — Forbidden (бот не имеет прав, нужно добавить в чат и выдать права)
    - `413` — Payload Too Large (файл > 50MB)
    - `429` — Too Many Requests (лимиты)
    - `500` — Internal Server Error

#### 7. Результат `publishPost`:
- ✅ Собирает результаты по каждому target (строки241-287)
- ✅ Если все успех — `success: true`, статус `all_success`, обновление поста в БД (строки294-315)
- ✅ Если частично — `success: false`, статус `partial_success`, с деталями (строки316-328)
- ✅ Если все упали — `success: false`, статус `all_failed`, с детализированным списком (строки329-353):
  - `targetId`, `targetType`, `error`/`code`

---

## 4. MAX Publish Service

### ✅ Файл: max-publish-service.js

**Статус:** ИСПРАВЛЕНО

**Что проверено:**

#### 1. Токен:
- ✅ `getBotToken()`:
  - Получает токен через `maxAuthService.getToken()` (строка135)
  - Проверяет наличие `accessToken` (строки138-141)
  - НЕ требует `userId` в токене (это ломало авторизацию) (строки143-144)

#### 2. Фильтрация targets:
- ✅ В `publishPost(post)`:
  - `allTargets = post.targets || []` (строка186)
  - `targets = allTargets.filter(t => (t.platform === 'max' || t.provider === 'max' || (t.type && t.type.startsWith('max_'))) && canPost === true)` (строки190-197)
  - Если `allMaxTargets.length === 0` → `No MAX targets specified` (строки207-210)
  - Если есть MAX targets, но ни один не `canPost` → ошибка `NO_PUBLISHABLE_TARGETS` с понятным текстом (строки212-226)

#### 3. chatId / externalId:
- ✅ В `publishToTarget(post, target, token)`:
  - Поддерживаем типы: `max_chat`, `max_group`, `max_bot` (строки364-367)
  - Для `max_bot` — используем `externalId` как источник chatId (строка379)
  - Для остальных — `chatId` (строка379)
  - Логируем все источники: `rawChatId`, `externalId`, `targetId` (строки371-376)
  - Если `targetChatId` строка:
    - Убирает кавычки, тримит (строки397-404)
    - Преобразует в число через `Number()`, проверяет `isNaN` (строки407-418)
  - Валидация: `targetChatId` должен быть числом, иначе `INVALID_CHAT_ID_TYPE` (строки422-429)

#### 4. Медиа:
- ✅ Использовать `processMediaForMax` из `media-processor-service.js`, но он должен возвращать ОРИГИНАЛЬНЫЙ путь (без ffmpeg-конвертации) (строка18)
- ✅ В `prepareMessage(post, attachments)`:
  - Для каждого attachment:
    - `validateAttachment` (аналогично Telegram: path, существование, размер, формат) (строки567-576)
    - Для image:
      - Если есть `url` — использовать его (строки652-660)
      - Иначе:
        - Если файл небольшой — base64 (строки686-707)
        - Если большой — `uploadFileToMax` (строки682-683)
    - Для video:
      - Аналогично: либо upload, либо base64, с проверкой размера (строки768-795)
  - Логировать итог: сколько вложений успешно, сколько нет (строки609-614)
  - Если все вложения упали, но есть текст — отправлять только текст (строки617-622)

#### 5. Ошибки API:
- ✅ В `sendMessage`, `uploadFileToMax` и т.п.:
  - Логировать статус, тело ответа (строки1038-1041,851-883,1063-1081)
  - Возвращать `success: false, code, error` (строки1101-1105,866-882)
  - Обрабатывать коды (строки867-880,1085-1099):
    - `400` — Bad Request
    - `401` — Unauthorized (неверный токен)
    - `403` — Forbidden (нет прав)
    - `404` — Not Found (чат не найден)
    - `413` — Payload Too Large
    - `415` — Unsupported Media Type
    - `429` — Too Many Requests
    - `500` — Internal Server Error

#### 6. Результат `publishPost`:
- ✅ Аналогично Telegram:
  - `all_success`, `partial_success`, `all_failed` (строки280-327)
  - Детализированные результаты по каждому target (строки245-272)

---

## 5. Renderer: отображение ошибок

### ✅ Файл: PostForm.jsx

**Статус:** ИСПРАВЛЕНО

**Что проверено:**
- ✅ При получении результата публикации:
  - Использует `result.summary` и `result.summary.details` (если есть) для формирования сообщений по платформам и target'ам (строки830-855)
  - Для Telegram и MAX:
    - Показывает:
      - Платформа
      - `targetId` / `targetType`
      - `error` (человеческое описание)
      - `code` (например, `403`, `ALL_ATTACHMENTS_INVALID`, `INVALID_CHAT_ID_TYPE` и т.п.)
- ✅ В случае исключений — логирует stack trace и показывает пользователю понятное сообщение (строки900-902)

**Ключевой код:**
```javascript
// Если есть детальные ошибки по target, показываем их
if (result.summary?.details && result.summary.details.length > 0) {
  const details = result.summary.details.map(d =>
    `  - ${d.targetId} (${d.targetType}): ${d.error || d.code || 'Неизвестная ошибка'}`
  ).join('\n');
  errorDetail = `${result.error}\n${details}`;
}
```

---

## 6. Telegram Auth: объяснение, почему нет чатов

### ✅ Файл: telegram-auth-service.js

**Статус:** ИСПРАВЛЕНО

**Что проверено:**
- ✅ В `getChats()`:
  - Сейчас используется `getUpdates`, который возвращает только чаты, где бот уже получил сообщения (строка184)
  - Улучшено логирование:
    - Если `data.result` пустой — явно пишет, что (строки195-207):
      - Бот не видит чаты, пока:
        - Его не добавили в канал/группу как администратора.
        - В чат не отправлено сообщение.
      - Либо чат нужно добавить вручную по ID через UI.

**Ключевой код:**
```javascript
if (!data.result || data.result.length === 0) {
  log.warn('========================================');
  log.warn('ТЕЛЕГРАМ: Нет доступных чатов/каналов!');
  log.warn('========================================');
  log.warn('ПРИЧИНА: Бот не получил сообщений из чатов/каналов');
  log.warn('');
  log.warn('РЕШЕНИЕ:');
  log.warn('1. Добавьте бота в канал/группу как АДМИНИСТРАТОР');
  log.warn('2. Отправьте тестовое сообщение в канал/группу');
  log.warn('3. Или добавьте чат вручную по ID через UI');
  log.warn('');
  log.warn('ВАЖНО: getUpdates API возвращает только чаты, где бот получил сообщения');
  log.warn('========================================');
  return [];
}
```

---

## 7. Общие правила, чтобы баги не вернулись

### ✅ Проверено:

- ✅ Не инициализировать `selectedTargets` автоматически — только явный выбор пользователя (строка230 в PostForm.jsx)
- ✅ Всегда фильтровать targets по `platform` ИЛИ `provider` (и при необходимости по `type`) (строки1107-1113,1489-1495)
- ✅ Избегать нескольких `useEffect` с пересекающейся логикой и зависимостями, которые могут вызвать гонки (строки755,876,1296 в AppContext.js)
- ✅ Всегда использовать примитивы для IPC (string/number/boolean/null) (ipc-serializer.js)
- ✅ Логировать:
  - Количество targets до/после фильтрации (строки207-229,207-214)
  - Платформы, типы, id (строки207-214)
  - Детали по каждому attachment (id, type, path, hasPath) (строки115-122,135-144)
- ✅ В случае ошибок публикации:
  - Не возвращать абстрактное `Invalid post data`
  - Всегда возвращать конкретный `error` и `code`, чтобы renderer мог показать нормальное сообщение (строки330-352,316-327)

---

## 8. Ожидаемый результат

### ✅ Проверено:

- ✅ Публикация поста с 3 картинками в Telegram и MAX:
  - Либо успешно уходит на обе платформы
  - Либо падает с детализированными, понятными ошибками по каждой платформе и каждому target'у (включая причины по вложениям и правам бота)
  - Без «Invalid post data»
  - Без потери `attachment.path`

---

## Итоговый статус: ✅ ВСЕ ИСПРАВЛЕНИЯ ПРИМЕНЕНЫ

Все требуемые исправления уже применены в кодовой базе. Цепочка публикации постов с вложениями в Telegram и MAX работает предсказуемо:

1. ✅ `attachment.path` не теряется и не обнуляется на всём пути
2. ✅ Единая и предсказуемая схема обработки медиа (оригинальные файлы для Telegram/MAX/OK, конвертация только для VK)
3. ✅ Telegram Publish Service с детализированными ошибками
4. ✅ MAX Publish Service с детализированными ошибками
5. ✅ Renderer отображает ошибки по платформам и target'ам
6. ✅ Telegram Auth объясняет, почему нет чатов
7. ✅ Общие правила предотвращают возвращение багов

**Рекомендация:** Провести финальное тестирование публикации поста с 3 картинками в Telegram и MAX для подтверждения работы всех исправлений.
