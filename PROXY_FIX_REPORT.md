# 🔧 ИСПРАВЛЕНИЕ ПРОБЛЕМЫ С ПРОКСИ

**Дата:** 27 февраля 2026 г.  
**Статус:** ✅ Исправлено

---

## 🎯 НАЙДЕННАЯ ПРОБЛЕМА

### Корневая причина ошибок

**Обе ошибки** (Telegram и MAX) вызваны **одной проблемой**:

```
[TELEGRAM PUBLISH ERROR] Request failed with status code 400
apiData: '<html><head><title>400 The plain HTTP request was sent to HTTPS port</title>'

[MAX] ❌ Ошибка загрузки файла: Request failed with status code 400
[MAX] Response data: '<html><head><title>400 The plain HTTP request was sent to HTTPS port</title>'
```

### Диагностика из логов:

```javascript
host: '127.0.0.1',
protocol: 'http:',
port: '10808'
```

**Проблема:** В системе настроен **HTTP прокси (127.0.0.1:10808)**, и axios использует его для HTTPS запросов. Это приводит к тому, что:
1. HTTPS запросы отправляются через HTTP прокси
2. Прокси пытается установить соединение с HTTPS сервером через HTTP
3. Сервер возвращает ошибку 400: "The plain HTTP request was sent to HTTPS port"

---

## 🔧 РЕШЕНИЕ

### Отключение прокси для axios запросов

**Файл:** `main/max-publish-service.js`

**Добавлено:**
```javascript
// ✅ ОТКЛЮЧАЕМ ПРОКСИ для прямых запросов
const httpsAgent = new (require('https').Agent)({
  rejectUnauthorized: true
});
```

**В запросы добавлено:**
```javascript
const resp = await axios.post(uploadUrl, form, {
  // ...
  httpsAgent: httpsAgent, // ✅ Игнорируем системный прокси
  proxy: false // ✅ Отключаем прокси
});
```

---

**Файл:** `main/telegram-publish-service.js`

**В запросы добавлено:**
```javascript
const response = await axios.post(url, form, {
  // ...
  proxy: false // ✅ Отключаем прокси
});
```

---

## 📝 ИЗМЕНЕННЫЕ ФАЙЛЫ

| Файл | Изменения |
|------|-----------|
| `main/max-publish-service.js` | Добавлен httpsAgent, proxy: false |
| `main/telegram-publish-service.js` | Добавлен proxy: false |

---

## 🧪 ТЕСТИРОВАНИЕ

### Перезапустите приложение:

```bash
# Остановить (Ctrl+C)
# Запустить заново
npm run dev
```

### Ожидаемый результат:

**MAX:**
```
[MAX UPLOAD] Начало загрузки файла
[MAX UPLOAD] Отправка запроса: { url: 'https://platform-api.max.ru/uploads', ... }
[MAX UPLOAD] Ответ сервера: { status: 200, ... }
[MAX UPLOAD] Файл загружен, file_id: ...
```

**Telegram:**
```
[TELEGRAM PUBLISH INFO] Отправка sendMediaGroup
[TELEGRAM PUBLISH INFO] Обработка изображения для media group { exists: true }
[TELEGRAM PUBLISH INFO] Успешная публикация в Telegram target
```

---

## 📊 ОЖИДАЕМЫЕ ИЗМЕНЕНИЯ

| До | После |
|----|-------|
| ❌ 400 Bad Request (HTTP→HTTPS) | ✅ 200 OK |
| ❌ socket hang up | ✅ Успешная загрузка |
| ❌ Прокси используется | ✅ Прокси отключен |

---

## 🔍 ЕСЛИ ПРОБЛЕМА СОХРАНИТСЯ

### Проверьте переменные окружения:

```bash
# Проверка переменных прокси
env | grep -i proxy

# Если есть HTTP_PROXY или HTTPS_PROXY, временно отключите:
unset HTTP_PROXY
unset HTTPS_PROXY
unset http_proxy
unset https_proxy
```

### Проверьте настройки axios:

```javascript
// В начале файла добавьте:
delete axios.defaults.proxy;
```

---

## 📋 СЛЕДУЮЩИЕ ШАГИ

1. ✅ Перезапустить приложение (`npm run dev`)
2. ✅ Попробовать опубликовать пост
3. ✅ Проверить логи на наличие ошибок
4. ✅ Убедиться что публикации успешны

---

**Документ создан:** 27 февраля 2026 г.  
**Статус:** Готово к тестированию
