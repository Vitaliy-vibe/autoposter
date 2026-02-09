# Исправление ошибки "An object could not be cloned"

## Описание проблемы

При публикации поста возникала ошибка `Error: An object could not be cloned` во всех методах публикации (VK, Telegram, OK, MAX). Ошибка происходила при передаче данных через IPC (Inter-Process Communication) при использовании `structuredClone()` или `postMessage()`.

## Причина ошибки

Объект поста содержал несериализуемые данные, которые нельзя клонировать при передаче через IPC:
- File/Blob объекты в attachments
- Функции
- DOM элементы
- Circular references (циклические ссылки)
- Symbol типы
- WeakMap/WeakSet

## Решение

### 1. Добавлена helper функция `convertAttachmentForIPC()`

**Файл:** `renderer/src/context/AppContext.js` (строки 900-977)

Функция конвертирует attachment объекты в сериализуемый формат для IPC:

```javascript
const convertAttachmentForIPC = (att) => {
  // Если attachment это File или Blob объект, извлекаем метаданные
  if (typeof File !== 'undefined' && att instanceof File) {
    return {
      id: String(att.id || `file_${Date.now()}`),
      type: String(att.type || 'unknown'),
      name: String(att.name || 'unknown'),
      path: String(att.path || ''),
      url: String(att.url || ''),
      size: Number(att.size) || 0,
      width: Number(att.width) || null,
      height: Number(att.height) || null,
      duration: Number(att.duration) || null,
      mimeType: String(att.mimeType || att.type || ''),
      warnings: Array.isArray(att.warnings) ? att.warnings : [],
      prepared: Boolean(att.prepared),
      preparedAt: att.preparedAt ? String(att.preparedAt) : null,
      prepareStatus: String(att.prepareStatus || 'idle'),
      lastModified: Number(att.lastModified) || null
    };
  }
  // ... обработка Blob и обычных объектов
};
```

### 2. Обновлен метод `sanitizePostForIPC()`

**Файл:** `renderer/src/context/AppContext.js` (строки 1084-1177)

**Изменения:**
- Вместо выбрасывания ошибки при обнаружении File/Blob объектов, теперь они преобразуются в сериализуемый формат
- Добавлено использование `convertAttachmentForIPC()` для конвертации attachments
- Добавлена проверка клонирования с помощью `structuredClone()`
- Добавлено детальное логирование для отладки

**До:**
```javascript
// Runtime-проверка на наличие неклонируемых объектов
const nonCloneableIssues = findNonCloneableData(post);
if (nonCloneableIssues.length > 0) {
  const error = new Error(
    `Обнаружены неклонируемые объекты в посте ${post.id}: ${nonCloneableIssues.join(', ')}. ` +
    'File, Blob, DOM элементы и class instances не могут быть переданы через IPC.'
  );
  console.error('[AppContext] Ошибка клонирования:', error.message);
  console.error('[AppContext] Обнаруженные проблемы:', nonCloneableIssues);
  throw error;  // ❌ Выбрасывала ошибку
}
```

**После:**
```javascript
// Проверяем наличие неклонируемых данных для логирования
const nonCloneableIssues = findNonCloneableData(post);
if (nonCloneableIssues.length > 0) {
  console.warn('[AppContext] Обнаружены неклонируемые объекты:', nonCloneableIssues);
  console.warn('[AppContext] Они будут преобразованы в сериализуемый формат');
}

// Используем helper функцию для конвертации attachments
attachments: Array.isArray(post.attachments) 
  ? post.attachments.map(att => convertAttachmentForIPC(att)).filter(att => att !== null)
  : [],

// Проверяем, что объект можно клонировать
try {
  structuredClone(sanitized);
  console.log('[AppContext] Проверка клонирования прошла успешно');
} catch (cloneError) {
  console.error('[AppContext] Ошибка при проверке клонирования:', cloneError);
  throw new Error(`Объект поста не может быть клонирован: ${cloneError.message}`);
}
```

### 3. Добавлено детальное логирование

**Добавлено логирование:**
- Детали каждого attachment (id, type, name, path, size)
- Результат проверки клонирования
- Детали поста при ошибке (id, contentLength, targetsCount, attachmentsCount, attachmentTypes)
- Stack trace при ошибках

## Затронутые методы публикации

Все методы публикации используют обновленный `sanitizePostForIPC()`:
- `vkPublish()` (строка 1774)
- `telegramPublish()` (строка 1094)
- `okPublish()` (строка 1486)
- `maxPublish()` (строка 1411)

## Тестирование

### Ручное тестирование

1. Создайте пост с attachments (изображения, видео)
2. Выберите targets для публикации
3. Нажмите кнопку "Опубликовать"
4. Проверьте консоль на наличие логов:
   - `[AppContext] Начало очистки поста {id} для IPC`
   - `[AppContext] Конвертация File объекта: {filename}`
   - `[AppContext] Пост очищен для IPC: {id}`
   - `[AppContext] Проверка клонирования прошла успешно`

### Ожидаемый результат

- Пост успешно публикуется во все выбранные платформы
- В консоли нет ошибок "An object could not be cloned"
- Attachments корректно передаются через IPC

## Изменения в размере сборки

- Размер JavaScript файла увеличился на **1.17 kB** (с 76.05 kB до 77.22 kB)
- Размер CSS файла увеличился на **41 B** (с 6.60 kB до 6.64 kB)

## Дополнительные улучшения

1. **Обработка ошибок:** В случае ошибки конвертации attachment возвращается минимальный валидный объект вместо null
2. **Фильтрация null attachments:** После конвертации фильтруются null значения
3. **Проверка клонирования:** Перед отправкой через IPC выполняется проверка с помощью `structuredClone()`

## Совместимость

Исправление обратно совместимо с существующим кодом:
- Все существующие методы публикации продолжают работать
- Формат данных для IPC остается прежним
- Добавлена поддержка File/Blob объектов без изменения API

## Будущие улучшения

1. Рассмотреть возможность передачи файлов через временные директории вместо сериализации метаданных
2. Добавить поддержку других типов несериализуемых объектов (если появятся)
3. Оптимизировать размер кода путем выноса общих функций в отдельный модуль

---

**Дата:** 2026-02-07  
**Приоритет:** Высокий  
**Затронутые платформы:** VK, Telegram, OK, MAX  
**Статус:** ✅ Завершено
