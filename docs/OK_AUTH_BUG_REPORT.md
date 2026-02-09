# 🐞 BUG REPORT: OK OAuth через VK Mini App не завершает авторизацию

## Контекст

OK OAuth переведён с VK ID на **VK Mini App**.
Backend и Mini App реализованы корректно, но UI и preload не синхронизированы.

---

## ❌ Симптомы

* При нажатии «Подключить OK» открывается VK
* После логина:

  * OK остаётся `authorized: false`
  * UI показывает ошибку **«Авторизация отменена пользователем»**
* В логах **нет** `[OK AUTH INFO] OK_AUTH_SUCCESS получен`

---

## 🔴 Причины

### 1. Renderer (`Socials.js`) всё ещё использует VK ID flow

* ждёт callback
* кидает ошибку при отсутствии результата
* **НЕ ПОДДЕРЖИВАЕТ Mini App архитектуру**

### 2. Preload либо:

* не подключён к окну Mini App
* либо не ловит `window.parent.postMessage`

---

## ✅ Что нужно исправить

### A. `Socials.js`

* Убрать ожидание результата авторизации
* Убрать ошибки:

  * «Авторизация отменена пользователем»
  * «OK не авторизован через VK ID»
* Кнопка OK должна:

  ```js
  await window.electronAPI.ok.authStart();
  ```
* Статус OK — только через `ok.getStatus()`

---

### B. `ok-auth-preload.js`

* Проверить, что preload реально подключён
* Добавить лог `window.addEventListener('message')`
* Проверить origin-фильтрацию

---

### C. Критерий готовности

* После успешного OAuth:

  * лог: `[OK AUTH INFO] OK_AUTH_SUCCESS получен`
  * `getStatus()` → `{ authorized: true }`
  * OK targets **НЕ очищаются**
  * после перезапуска OK остаётся авторизован

---

## 📌 Итог

* ❌ Это **не ошибка пользователя**
* ❌ Это **не VK / OK**
* ✅ Это рассинхрон **renderer ↔ Mini App flow**

Исправление требует **только UI + preload**, backend готов.

---

## 🔍 Диагностика

### Шаг 1. Проверить: Mini App вообще отправляет message?

В **DevTools окна Mini App** выполнить:

```js
window.parent.postMessage(
  { type: 'TEST_MESSAGE_FROM_OK' },
  '*'
);
```

**Ожидание:**
Если preload работает — в терминале Electron появится лог.
Если **тишина** → preload не подключён.

---

### Шаг 2. Жёсткий лог в `ok-auth-preload.js`

В САМОЕ НАЧАЛО файла:

```js
console.log('[OK PRELOAD] loaded');

window.addEventListener('message', (event) => {
  console.log('[OK PRELOAD] message received:', event.data);
});
```

**Если НЕТ логов:**
❌ preload **не применился к окну**

---

### Шаг 3. Проверить создание окна в `ok-auth-service.js`

ДОЛЖНО БЫТЬ примерно так:

```js
new BrowserWindow({
  webPreferences: {
    preload: path.join(__dirname, 'ok-auth-preload.js'),
    contextIsolation: true,
    nodeIntegration: false
  }
});
```

❗️Если preload **не указан** → `postMessage` никогда не поймается.

---

### Шаг 4. Проверить origin-фильтр

Если есть код вида:

```js
if (event.origin !== 'https://vk.com') return;
```

⚠️ Временно **УБРАТЬ** для отладки
(потом вернуть с whitelist).

---

## 📝 Изменения, которые были применены

### 1. `renderer/src/components/Socials.js`

**Было:**
```js
const connectOK = async () => {
  try {
    setLoading(true);
    setError(null);

    if (!window.electronAPI?.ok) {
      throw new Error('Публикация в OK будет доступна позже');
    }

    console.log('[Socials] Запуск авторизации OK через VK ID');
    const result = await window.electronAPI.ok.authStart();

    if (result.success) {
      if (result.authorized) {
        console.log('[OK] Авторизация подтверждена (provider = ok)', result);
        await loadOkStatus();
      } else {
        console.log('[OK] OAuth завершён, но OK не авторизован', { provider: result.provider });
        setError('Вы вошли через VK ID, но не через OK. Для авторизации OK используйте аккаунт OK.');
        await loadOkStatus();
      }
    } else {
      throw new Error(result.error || 'Ошибка авторизации');
    }
  } catch (err) {
    console.error('[Socials] Ошибка при подключении OK:', err);
    setError(err.message);
  } finally {
    setLoading(false);
  }
};
```

**Стало:**
```js
const connectOK = async () => {
  try {
    setLoading(true);
    setError(null);

    if (!window.electronAPI?.ok) {
      throw new Error('Публикация в OK будет доступна позже');
    }

    console.log('[Socials] Запуск авторизации OK через VK Mini App');

    // 1. Просто запускаем авторизацию
    await window.electronAPI.ok.authStart();

    // 2. НИЧЕГО НЕ ЖДЁМ ЗДЕСЬ
    // Результат придёт асинхронно через main → БД → getStatus()

    // 3. Опционально: мягкий polling статуса
    setTimeout(async () => {
      const status = await window.electronAPI.ok.getStatus();
      console.log('[Socials] OK status after auth:', status);
      // Перезагружаем статус для обновления UI
      await loadOkStatus();
    }, 3000);

  } catch (err) {
    console.error('[Socials] Ошибка запуска OK Mini App', err);
    setError(err.message);
  } finally {
    setLoading(false);
  }
};
```

---

### 2. `main/ok-auth-preload.js`

Добавлены диагностические логи:

```js
// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #1: Проверка загрузки preload
console.log('[OK PRELOAD] loaded');

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #2: Проверка window.parent
console.log('[OK PRELOAD] window.parent exists:', !!window.parent);

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #3: Проверка текущего URL
console.log('[OK PRELOAD] current URL:', window.location.href);

// 🔍 ДИАГНОСТИЧЕСКИЙ ЛОГ #4: Жёсткий лог всех postMessage
window.addEventListener('message', (event) => {
  console.log('[OK PRELOAD] message received:', event.data);
  // ... остальная логика обработки
});
```

---

### 3. `main/ok-auth-service.js`

Preload уже подключён правильно:

```js
this.authWindow = new BrowserWindow({
  width: 500,
  height: 700,
  modal: true,
  parent: BrowserWindow.getAllWindows()[0],
  webPreferences: {
    nodeIntegration: false,
    contextIsolation: true,
    preload: path.join(__dirname, 'ok-auth-preload.js')
  },
  title: 'Авторизация OK'
});
```

---

## 🚀 Следующие шаги

1. Запустить приложение и нажать «Подключить OK»
2. Открыть DevTools окна Mini App
3. Выполнить тестовый `postMessage` (см. Шаг 1 диагностики)
4. Проверить наличие логов в терминале Electron
5. Если логов нет — проверить, что preload файл находится в правильной директории
6. Если логи есть, но `OK_AUTH_SUCCESS` не приходит — проверить логику Mini App

---

## 📞 Контакты

Если возникнут вопросы по этому баг-репорту, свяжитесь с разработчиком.
