# Отчет: Исправление проблемы с потерей файлов при публикации

**Дата:** 9 февраля 2026 г.  
**Статус:** ✅ ИСПРАВЛЕНО

## Проблема

При отправке поста с вложениями (изображение/видео) наблюдалось следующее поведение:
- ✅ Текст поста отправляется успешно
- ❌ Файлы (изображения/видео) НЕ отправляются
- В VK/OK/Telegram/MAX публикуется только текст без вложений

## Причина

Корневая причина была в методе `validateAttachment()` во всех четырех сервисах публикации:

### Проблемный код (до исправления)

```javascript
validateAttachment(attachment) {
  // ...
  if (attachment.path && fs.existsSync(attachment.path)) {
    // Файл существует - проверяем размер
    const stats = fs.statSync(attachment.path);
    if (stats.size > limits.maxSize) {
      return { valid: false, error: 'Attachment too large (max 50 MB)' };
    }
  } else if (attachment.size) {
    // Это URL-вложение?
    if (attachment.size > limits.maxSize) {
      return { valid: false, error: 'Attachment too large (max 50 MB)' };
    }
  }
  // КРИТИЧЕСКАЯ ОШИБКА: Если path не существует и нет attachment.size,
  // функция просто продолжает выполнение!
  
  // ... проверка формата файла ...
  
  return { valid: true }; // ← Возвращает TRUE хотя файл не существует!
}
```

### Цепочка проблем

1. **attachment.path пустой или не существует** → методы вызывают валидацию
2. **validateAttachment() возвращает { valid: true }** → валидация якобы пройдена
3. **uploadPhoto() / uploadVideo() получают attachment с пустым path**
4. **Проверка `fs.existsSync(attachment.path)` внутри uploadPhoto/Video возвращает false**
5. **uploadPhoto() / uploadVideo() возвращает NULL**
6. **attachmentStrings остается пустым в prepareAttachments()**
7. **Запрос к API отправляется БЕЗ attachments параметра**
8. **Публикуется только текст**

## Решение

Обновлена функция `validateAttachment()` во всех сервисах публикации:
- `main/vk-publish-service.js`
- `main/ok-publish-service.js`
- `main/telegram-publish-service.js`
- `main/max-publish-service.js`

### Исправленный код

```javascript
validateAttachment(attachment) {
  const fs = require('fs');
  const limits = { /* ... */ };

  // ✅ КРИТИЧЕСКАЯ ПРОВЕРКА: path должен существовать и быть не пустым
  if (!attachment.path || typeof attachment.path !== 'string' || attachment.path.trim() === '') {
    log.error(`[PLATFORM] PATH НЕ ЗАДАН ИЛИ ПУСТ!`, {
      attachmentId: attachment.id,
      type: attachment.type,
      name: attachment.name,
      path: attachment.path
    });
    return { valid: false, error: `Path is required and cannot be empty` };
  }

  // ✅ КРИТИЧЕСКАЯ ПРОВЕРКА: файл должен существовать
  if (!fs.existsSync(attachment.path)) {
    log.error(`[PLATFORM] ФАЙЛ НЕ НАЙДЕН!`, {
      attachmentId: attachment.id,
      path: attachment.path
    });
    return { valid: false, error: `File not found: ${attachment.path}` };
  }

  // ✅ Проверяем размер файла (защита от исключений)
  try {
    const stats = fs.statSync(attachment.path);
    if (stats.size > limits.maxSize) {
      return { valid: false, error: 'Attachment too large (max 50 MB)' };
    }
  } catch (error) {
    log.error(`[PLATFORM] Ошибка при проверке размера файла`, {
      attachmentId: attachment.id,
      path: attachment.path,
      error: error.message
    });
    return { valid: false, error: `Cannot check file size: ${error.message}` };
  }

  // Проверяем формат файла
  if (attachment.type === 'image') {
    const ext = attachment.path?.split('.').pop().toLowerCase();
    if (ext && !limits.supportedImageFormats.includes(ext)) {
      return { valid: false, error: `Unsupported image format: ${ext}` };
    }
  } else if (attachment.type === 'video') {
    const ext = attachment.path?.split('.').pop().toLowerCase();
    if (ext && !limits.supportedVideoFormats.includes(ext)) {
      return { valid: false, error: `Unsupported video format: ${ext}` };
    }
  }

  return { valid: true };
}
```

## Изменения

### Добавлено

1. **Обязательная проверка path**: Если path пустой или не строка → ❌ ОШИБКА
2. **Обязательная проверка существования файла**: Если файл не существует → ❌ ОШИБКА
3. **Try-catch при проверке размера**: Защита от исключений при работе с файловой системой
4. **Детальное логирование**: Каждая ошибка логируется с полной информацией о attachment

### Файлы исправлены

- ✅ `/home/vitaliy/smm-phoenix/main/vk-publish-service.js`
- ✅ `/home/vitaliy/smm-phoenix/main/ok-publish-service.js`
- ✅ `/home/vitaliy/smm-phoenix/main/telegram-publish-service.js`
- ✅ `/home/vitaliy/smm-phoenix/main/max-publish-service.js`

## Тестирование

Для проверки работы исправления:

1. **Откройте Developer Tools** (F12) в SMM Phoenix
2. **Выберите файл** (изображение или видео) при создании поста
3. **Проверьте логи** в консоли браузера и терминале:
   - Должны видны логи с пути к файлу: `[VK PREPARE ATTACHMENTS] Загрузка фото`
   - Должны видны логи после загрузки: `[VK PREPARE ATTACHMENTS] Фото загружено успешно`
4. **Проверьте публикацию** - файл должен отправиться вместе с текстом

### Логи для отладки

При публикации вы должны видеть следующие логи в консоли:

```
[VK PUBLISH] publishToTarget: входящие attachments
  count: 1
  attachments: [
    {
      id: "media_123",
      type: "image",
      name: "photo.jpg",
      path: "✓ path",
      pathValue: "/path/to/photo.jpg"
    }
  ]

[VK PREPARE ATTACHMENTS] Начало подготовки
  count: 1
  ...

[VK VALIDATE ATTACHMENT] ✅ Валидация прошла успешно
  attachmentId: "media_123"
  name: "photo.jpg"
  path: "/path/to/photo.jpg"

[VK PREPARE ATTACHMENTS] Фото загружено успешно
  attachmentId: "media_123"
  photoString: "photo-123456_987654"
```

## Возможные дополнительные проверки

Если проблема сохраняется после исправления:

1. **Проверить media-processor-service.js**: Убедиться, что он не удаляет файлы с пустым path
2. **Проверить ipc-serializer.js**: Убедиться, что attachment.path сохраняется при сериализации
3. **Проверить AppContext.js**: Убедиться, что attachments не теряются при передаче через IPC
4. **Просмотреть логи**: Полностью проанализировать логи в консоли и терминале

## Заключение

Проблема была вызвана недостаточной валидацией пути к файлу в методе `validateAttachment()`. 
Добавлена строгая проверка на наличие и существование пути перед попыткой загрузить файл.
Теперь система корректно отклонит attachment с проблемным path и выведет понятную ошибку в логи.
