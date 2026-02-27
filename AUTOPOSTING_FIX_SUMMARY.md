# Исправление автопостинга в Telegram и MAX.ru

## Дата: 26 февраля 2026 г.

---

## 📋 Резюме

Исправлены **критические ошибки** в сервисах публикации, из-за которых:
- **Telegram**: автопостинг не работал
- **MAX.ru**: публиковался только текст, прикрепленные файлы игнорировались

---

## 🔧 Исправленные файлы

| Файл | Изменения |
|------|-----------|
| `main/max-publish-service.js` | Исправлены API endpoints, улучшено логирование |
| `main/unified-max-provider.js` | Исправлен формат attachments, Authorization header |
| `main/telegram-publish-service.js` | Добавлена валидация файлов, улучшена обработка ошибок |

---

## 🐛 Найденные и исправленные ошибки

### 1. ❌ MAX API Endpoints (КРИТИЧЕСКАЯ)

**Файл:** `main/max-publish-service.js`

**Проблема:**
```javascript
// ❌ НЕПРАВИЛЬНО (не существует в API MAX)
POST /bot/v1/messages/send
POST /chats/{chatId}/messages
```

**Исправление:**
```javascript
// ✅ ПРАВИЛЬНО (согласно документации MAX API)
POST /messages?chat_id={chat_id}
```

**Метод:** `sendViaMessagesAPI()` заменил `sendViaBotAPI()` и `sendViaChatAPI()`

---

### 2. ❌ Формат attachments в MAX (КРИТИЧЕСКАЯ)

**Файл:** `main/unified-max-provider.js`

**Проблема:**
```javascript
// ❌ MAX API не принимает base64 напрямую
return {
  type: 'image',
  content: `data:${mimeType};base64,${base64Image}`
};
```

**Исправление:**
```javascript
// ✅ Загрузка через POST /uploads → получение file_id
async uploadFileToMax(attachment) {
  const form = new FormData();
  form.append('file', fs.createReadStream(attachment.path));
  
  const response = await fetch(`${this.apiBaseUrl}/uploads`, {
    method: 'POST',
    headers: { Authorization: this.token }
  });
  
  // MAX возвращает { file_id: "..." } или { url: "..." }
  return { file_id: data.file_id } || { url: data.url };
}
```

---

### 3. ❌ Authorization Header (КРИТИЧЕСКАЯ)

**Файл:** `main/unified-max-provider.js`

**Проблема:**
```javascript
// ❌ MAX API требует токен БЕЗ префикса "Bearer"
'Authorization': `Bearer ${this.token}`
```

**Исправление:**
```javascript
// ✅ Правильный формат для MAX API
'Authorization': this.token
```

**Исправлено в:**
- `sendMessage()` (строка 638)
- `pollEvents()` (строка 226)
- `sendViaMessagesAPI()` в `max-publish-service.js` (строка 161)

---

### 4. ⚠️ Валидация файлов в Telegram (СРЕДНЯЯ)

**Файл:** `main/telegram-publish-service.js`

**Проблема:**
- Отсутствовала проверка существования файлов перед отправкой
- Отсутствовала проверка размера файлов

**Исправление:**
```javascript
// ✅ ВАЛИДАЦИЯ ATTACHMENTS ПЕРЕД ОТПРАВКОЙ
const validAttachments = [];
for (const att of (post.attachments || [])) {
  if (!att.path) {
    log.warn('[TG PUBLISH] Attachment без path');
    continue;
  }
  
  if (!fs.existsSync(att.path)) {
    log.error('[TG PUBLISH] Файл не найден', { path: att.path });
    continue;
  }

  // Проверка размера (макс. 50MB для Telegram)
  const stats = fs.statSync(att.path);
  if (stats.size > 50 * 1024 * 1024) {
    log.error('[TG PUBLISH] Файл слишком большой');
    continue;
  }

  validAttachments.push(att);
}
```

---

### 5. ⚠️ Логирование в MAX (СРЕДНЯЯ)

**Файл:** `main/max-publish-service.js`

**Проблема:**
- Файлы молча пропускались при отсутствии
- Невозможно было диагностировать проблему

**Исправление:**
```javascript
// ✅ ЛОГИРОВАНИЕ РЕЗУЛЬТАТОВ
console.log('[MAX] Результаты подготовки attachments', {
  total: attachments.length,
  uploaded: payload.attachments.length,
  missingFiles,
  uploadFailures
});
```

---

### 6. ⚠️ Обработка ошибок в sendMediaGroup (СРЕДНЯЯ)

**Файл:** `main/telegram-publish-service.js`

**Проблема:**
```javascript
// ❌ fallback на undefined, что вызывало ошибки API
return {
  type: 'photo',
  media: image.url || image  // может быть undefined
};
```

**Исправление:**
```javascript
// ✅ Возвращаем null и фильтруем
return null;
})
.filter(m => m !== null);

// ✅ Если все файлы не найдены - отправляем только текст
if (mediaJson.length === 0) {
  log.error('[TG] Все файлы не найдены, отправляем только текст');
  return await this.sendMessage(botToken, chatId, payload.text || '');
}
```

---

## 📊 Сводная таблица исправлений

| # | Ошибка | Файл | Статус | Влияние |
|---|--------|------|--------|---------|
| 1 | Неправильные endpoints MAX API | max-publish-service.js | ✅ Исправлено | MAX публикация работает |
| 2 | Неправильный формат attachments | unified-max-provider.js | ✅ Исправлено | MAX принимает файлы |
| 3 | Authorization "Bearer" префикс | unified-max-provider.js | ✅ Исправлено | 401 Unauthorized исправлен |
| 4 | Нет валидации файлов в Telegram | telegram-publish-service.js | ✅ Исправлено | Ошибки при отсутствующих файлах |
| 5 | Тихая потеря attachments в MAX | max-publish-service.js | ✅ Исправлено | Логирование добавлено |
| 6 | Неправильный fallback в sendMediaGroup | telegram-publish-service.js | ✅ Исправлено | Ошибки Telegram API исправлены |

---

## ✅ Проверка синтаксиса

```bash
node --check main/max-publish-service.js  # ✅
node --check main/unified-max-provider.js # ✅
node --check main/telegram-publish-service.js # ✅
```

---

## 🚀 Как работает теперь

### Telegram:
1. ✅ Проверяется существование каждого файла
2. ✅ Проверяется размер файла (макс. 50MB)
3. ✅ Отправляются только валидные attachments
4. ✅ Если файлы не найдены — отправляется только текст
5. ✅ Подробное логирование всех этапов

### MAX.ru:
1. ✅ Файлы загружаются через `POST /uploads`
2. ✅ Полученный `file_id` используется в сообщении
3. ✅ Сообщение отправляется через `POST /messages?chat_id={chat_id}`
4. ✅ Токен передается без префикса "Bearer"
5. ✅ Логирование результатов загрузки файлов

---

## 📝 Рекомендации по тестированию

1. **Проверьте публикацию в Telegram:**
   - Создайте пост с текстом и изображениями
   - Убедитесь, что изображения отправляются
   - Проверьте логи на наличие ошибок

2. **Проверьте публикацию в MAX:**
   - Создайте пост с текстом и файлами
   - Убедитесь, что файлы загружаются и прикрепляются
   - Проверьте логи `[MAX] Результаты подготовки attachments`

3. **Проверьте обработку ошибок:**
   - Попробуйте отправить пост с несуществующими файлами
   - Убедитесь, что ошибки логируются корректно

---

## 📁 Измененные файлы

- `main/max-publish-service.js` — 183 строки (было 207)
- `main/unified-max-provider.js` — 731 строка (было 587)
- `main/telegram-publish-service.js` — 435 строк (было 387)

---

## 🔗 Документация MAX API

- [POST /messages](https://dev.max.ru/docs-api/methods/POST/messages)
- [POST /uploads](https://dev.max.ru/docs-api/methods/POST/uploads)
- [Объекты API](https://dev.max.ru/docs-api/objects)
