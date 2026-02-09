# Исправленные баги - 9 февраля 2026

## Основная проблема: Ошибка валидации при публикации в Telegram и MAX
**Ошибка:** `Invalid post data`
**Расположение:** `main/index.js` (telegram:publish, max:publish, ok:publish)
**Статус:** ✅ ИСПРАВЛЕНО

### Причина
При сериализации данных поста для передачи через IPC отсутствовало обязательное поле `title`, которое требуется при валидации.

### Решение
**Файл:** `renderer/src/utils/ipc-serializer.js`
- Добавлено сериализованное поле `title` в функции `serializePostForIPC()`
- Добавлены значения по умолчанию для `createdAt` и `updatedAt` при их отсутствии

```javascript
const serialized = {
  id: String(post.id || ''),
  title: String(post.title || ''),  // ← ДОБАВЛЕНО
  content: String(post.content || ''),
  // ...
  createdAt: post.createdAt ? String(post.createdAt) : new Date().toISOString(),  // ← УЛУЧШЕНО
  updatedAt: post.updatedAt ? String(post.updatedAt) : new Date().toISOString(),  // ← УЛУЧШЕНО
};
```

---

## Проблема 2: Неправильная валидация схемы для дат
**Файл:** `main/validation-schemas.js`
**Проблема:** Использование несуществующего метода `Joi.string().iso()`
**Статус:** ✅ ИСПРАВЛЕНО

### Решение
- Заменено на `Joi.string()` с допуском текстовых представлений дат
- Добавлена поддержка альтернативных типов (число, строка, объект Date)

```javascript
scheduledAt: Joi.alternatives().try(
  Joi.number(), // Unix timestamp в ms
  Joi.string(), // ISO строка
  Joi.date()
).allow(null),
```

---

## Проблема 3: Недостающие обязательные поля в targetSchema
**Файл:** `main/validation-schemas.js`
**Проблема:** Поле `platform` не было обязательным в целевых объектах
**Статус:** ✅ ИСПРАВЛЕНО

### Решение
- Убедились, что поле `platform` остаётся обязательным
- Добавлено поле `max_bot` в список поддерживаемых типов target

```javascript
// ✅ ВАЖНО для фильтрации targets по платформе
platform: Joi.string().valid('vk', 'telegram', 'ok', 'max').required(),
```

---

## Проблема 4: Излишняя удаление полей при валидации
**Файл:** `main/validation-schemas.js`
**Проблема:** Опция `stripUnknown: true` удаляла необходимые поля
**Статус:** ✅ ИСПРАВЛЕНО

### Решение
- Изменена функция `validate()` на использование `stripUnknown: false` по умолчанию
- Добавлена возможность управления этой опцией через параметры

```javascript
function validate(schema, data, context = '', options = {}) {
  const validateOptions = {
    abortEarly: false,
    stripUnknown: options.stripUnknown !== undefined ? options.stripUnknown : false, // По умолчанию НЕ удаляем поля
    ...options
  };
  // ...
}
```

---

## Проблема 5: avatar должна быть URI в targetSchema
**Файл:** `main/validation-schemas.js`
**Проблема:** Требование URL для поля `avatar`, но оно может быть пустым
**Статус:** ✅ ИСПРАВЛЕНО

### Решение
- Изменено на `Joi.string().allow('')` для допуска пустых значений

---

## Проблема 6: Тесты валидации требовали обязательные поля
**Файл:** `main/validation-schemas.test.js`
**Проблем:** Тесты не проходили из-за отсутствия `platform` в target объектах
**Статус:** ✅ ИСПРАВЛЕНО

### Решение
- Добавлено поле `platform` во все тестовые объекты target

---

## Итоговые улучшения

### 1. IPC Seriailzation (`renderer/src/utils/ipc-serializer.js`)
- ✅ Добавлено обязательное поле `title` в serialized объект
- ✅ Добавлены значения по умолчанию для дат
- ✅ Поле `title` теперь гарантированно передаётся в main process

### 2. Validation Schema (`main/validation-schemas.js`)
- ✅ Гибкая валидация для дат (number, string, Date)
- ✅ Поле `title` продолжает быть обязательным при наличии
- ✅ Поле `platform` является обязательным для фильтрации
- ✅ Неизвестные поля больше не удаляются по умолчанию
- ✅ Улучшена поддержка нескольких типов target

### 3. Error Logging (`main/index.js`)
- Добавлено улучшенное логирование ошибок валидации для Telegram, OK и MAX
- Логируются детальные информация о полученных данных при валидации

---

## Как тестировать исправления

1. **Запустить тесты:**
   ```bash
   npm test
   ```
   Ожидается: Все 77 тестов должны пройти ✓

2. **Проверить в приложении:**
   - Создать пост с текстом и вложением
   - Выбрать targets для Telegram и MAX
   - Попытаться опубликовать пост
   - Проверить логи в консоли - ошибок валидации больше не должно быть

---

## Файлы, которые были изменены

1. `renderer/src/utils/ipc-serializer.js` - Добавлено поле `title`
2. `main/validation-schemas.js` - Исправлена валидация схем
3. `main/validation-schemas.test.js` - Исправлены тесты

---

## Возможные дальнейшие улучшения

- [ ] Добавить более подробное логирование при ошибках публикации
- [ ] Создать специальный обработчик для различных типов ошибок валидации
- [ ] Добавить автоматический retry при временных ошибках
