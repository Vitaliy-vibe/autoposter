# Исправление функционала OK (Одноклассники)

## Обзор

В ходе анализа логов Dev Tools была выявлена критическая проблема с функционалом OK (Одноклассники) в приложении SMM Phoenix. Проблема заключалась в том, что авторизация через VK ID Widget работала корректно, но функции получения групп и публикации постов не работали из-за архитектурного разделения между старой и новой реализациями.

## Проблемы

### 1. Архитектурное разделение реализаций OK

В проекте существовали две реализации авторизации OK:

- **Старая реализация** (`ok-auth-service.js`): через VK Mini App
  - Имела метод `getGroups()`, но возвращал пустой массив
  - Публиковала посты через `ok-publish-service.js`, но с ошибкой "OK API недоступен через VK ID"

- **Новая реализация** (`ok-widget-auth-service.js`): через VK ID Widget
  - Использовалась UI для авторизации
  - **Не имела метода `getGroups()`**
  - Токен сохранялся в базе данных

### 2. Несоответствие между UI и backend

- UI использовал новый метод авторизации через VK ID Widget (`okWidget.authStart`)
- UI запрашивал группы через старый API (`ok.getGroups`), который возвращал пустой массив
- UI пытался публиковать посты через старый API (`ok.publish`), который возвращал ошибку

### 3. Отсутствие MD5 подписи в запросах к OK API

OK API требует MD5 подпись для всех запросов, но в некоторых методах она отсутствовала:

- `publishToTarget()` в `ok-publish-service.js`
- `getPhotoUploadUrl()` в `ok-publish-service.js`

### 4. Отсутствие проверки статуса HTTP ответа

При вызовах OK API не проверялся статус HTTP ответа перед парсингом JSON, что могло привести к ошибкам при сетевых проблемах.

## Исправления

### 1. Добавление метода `getGroups()` в `ok-widget-auth-service.js`

**Файл:** [`main/ok-widget-auth-service.js`](../main/ok-widget-auth-service.js)

Добавлен метод `getGroups()`, который:

1. Получает токен из базы данных
2. Вызывает OK API `users.getCurrentUser` с MD5 подписью для получения ID пользователя
3. Вызывает OK API `group.getJoined` с MD5 подписью для получения групп пользователя
4. Форматирует результат в ожидаемый формат

```javascript
async getGroups() {
  // Получение токена
  const token = await this.getToken();
  
  // Вызов users.getCurrentUser
  const userData = await this.callOKAPI({
    method: 'users.getCurrentUser',
    // ... параметры
  });
  
  // Вызов group.getJoined
  const groupsData = await this.callOKAPI({
    method: 'group.getJoined',
    uid: userData.uid,
    // ... параметры
  });
  
  // Форматирование результата
  return {
    success: true,
    groups: formattedGroups
  };
}
```

### 2. Обновление обработчика в `main/index.js`

**Файл:** [`main/index.js`](../main/index.js:1127)

Обработчик `ok:groups:get` теперь вызывает метод `getGroups()` из нового сервиса:

```javascript
// Было:
const groups = await okAuthService.getGroups();

// Стало:
const result = await okWidgetAuthService.getGroups();
return result;
```

### 3. Исправление метода `publishPost()` в `ok-publish-service.js`

**Файл:** [`main/ok-publish-service.js`](../main/ok-publish-service.js:95)

Метод `publishPost()` полностью переписан для работы с токенами из VK ID Widget:

```javascript
async publishPost(post) {
  // Получение токена
  const token = await this.getToken();
  
  // Публикация в каждый target
  for (const target of post.targets) {
    if (target.provider !== 'ok') continue;
    
    const result = await this.publishToTarget(post, target, token);
    // Обработка результата
  }
  
  // Формирование общего результата
  return { success, results };
}
```

### 4. Добавление MD5 подписи в запросы OK API

#### В `ok-publish-service.js`:

**Метод `publishToTarget()`:**
```javascript
// Формирование подписи
const sortedKeys = Object.keys(params).sort();
const signString = sortedKeys.map(key => `${key}=${params[key]}`).join('');
const signStringWithSecret = signString + (token.sessionSecret || process.env.OK_SECRET_KEY);
const signature = crypto.createHash('md5').update(signStringWithSecret).digest('hex');

// Добавление подписи к запросу
const urlParams = new URLSearchParams({ ...params, sig: signature });
```

**Метод `getPhotoUploadUrl()`:**
- Добавлена аналогичная логика формирования MD5 подписи

### 5. Добавление проверки статуса HTTP ответа

Во всех методах, вызывающих OK API, добавлена проверка статуса HTTP ответа:

```javascript
const response = await fetch(url);

// Проверка статуса HTTP ответа
if (!response.ok) {
  log.error('Ошибка HTTP', { status: response.status, statusText: response.statusText });
  return { success: false, error: `HTTP error: ${response.status}` };
}

const data = await response.json();
```

Это сделано в:
- `ok-widget-auth-service.js`: метод `getGroups()` (2 вызова fetch)
- `ok-publish-service.js`: методы `publishToTarget()` и `getPhotoUploadUrl()`

### 6. Обновление комментариев

Удалены устаревшие комментарии о том, что VK ID не даёт токен для OK API и публикация недоступна.

## Архитектура после исправлений

### Текущая архитектура

```
┌─────────────────────────────────────────────────────────────┐
│                        Renderer Process                     │
├─────────────────────────────────────────────────────────────┤
│  Socials.js                                               │
│  - Авторизация: window.electronAPI.okWidget.authStart()    │
│  - Получение групп: window.electronAPI.ok.getGroups()      │
│  - Публикация: window.electronAPI.ok.publish()            │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                         Main Process                       │
├─────────────────────────────────────────────────────────────┤
│  okWidgetAuthService (ok-widget-auth-service.js)           │
│  - startAuth(): Авторизация через VK ID Widget            │
│  - getStatus(): Проверка статуса авторизации              │
│  - logout(): Выход из системы                            │
│  - getGroups(): Получение групп пользователя OK            │
│                                                            │
│  okPublishService (ok-publish-service.js)                  │
│  - publishPost(): Публикация поста в OK                   │
│  - publishToTarget(): Публикация в конкретный target       │
│  - uploadPhoto(): Загрузка фото                           │
│  - getPhotoUploadUrl(): Получение URL для загрузки        │
│                                                            │
│  databaseService                                          │
│  - Хранение токенов OK (accessToken, sessionSecret)       │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                         OK API                            │
├─────────────────────────────────────────────────────────────┤
│  - users.getCurrentUser                                   │
│  - group.getJoined                                        │
│  - mediatopic.post                                        │
│  - photosV2.getUploadUrl                                  │
└─────────────────────────────────────────────────────────────┘
```

### Поток авторизации OK

1. Пользователь нажимает кнопку "Войти через OK" в UI
2. UI вызывает `window.electronAPI.okWidget.authStart()`
3. Открывается окно авторизации VK ID Widget
4. После успешной авторизации токен сохраняется в базе данных
5. UI получает статус авторизации через `window.electronAPI.okWidget.getStatus()`

### Поток получения групп OK

1. UI вызывает `window.electronAPI.ok.getGroups()`
2. Обработчик `ok:groups:get` в `main/index.js` вызывает `okWidgetAuthService.getGroups()`
3. Сервис получает токен из базы данных
4. Сервис вызывает OK API `users.getCurrentUser` с MD5 подписью
5. Сервис вызывает OK API `group.getJoined` с MD5 подписью
6. Результат возвращается в UI

### Поток публикации поста в OK

1. UI вызывает `window.electronAPI.ok.publish(postId)`
2. Обработчик `ok:publish` в `main/index.js` вызывает `okPublishService.publishPost()`
3. Сервис получает токен из базы данных
4. Для каждого OK target:
   - Подготавливаются media-файлы
   - Загружаются фото через `photosV2.getUploadUrl`
   - Публикуется пост через `mediatopic.post` с MD5 подписью
5. Результат возвращается в UI

## Изменённые файлы

1. **main/ok-widget-auth-service.js**
   - Добавлен метод `getGroups()`
   - Добавлена проверка статуса HTTP ответа

2. **main/index.js**
   - Обновлён обработчик `ok:groups:get` для использования нового сервиса

3. **main/ok-publish-service.js**
   - Переписан метод `publishPost()`
   - Добавлена MD5 подпись в `publishToTarget()`
   - Добавлена MD5 подпись в `getPhotoUploadUrl()`
   - Добавлена проверка статуса HTTP ответа
   - Обновлены комментарии

## Требования к окружению

Для работы исправленного функционала OK необходимо наличие следующих переменных окружения в файле `.env`:

```env
OK_APP_ID=your_ok_app_id
OK_PUBLIC_KEY=your_ok_public_key
OK_SECRET_KEY=your_ok_secret_key
OK_REDIRECT_URI=http://localhost:3001/api/auth/ok/callback
```

## Тестирование

### Тестирование авторизации OK

1. Откройте приложение
2. Перейдите на экран "Социальные сети"
3. Нажмите кнопку "Войти через OK"
4. Пройдите авторизацию через VK ID Widget
5. Проверьте, что статус авторизации отображается как авторизованный

### Тестирование получения групп OK

1. Убедитесь, что вы авторизованы в OK
2. Перейдите на экран "Планировщик"
3. Нажмите кнопку "Добавить группу"
4. Выберите провайдера "OK"
5. Проверьте, что список групп загружается корректно

### Тестирование публикации поста в OK

1. Создайте пост с контентом и изображениями
2. Выберите группу OK для публикации
3. Нажмите кнопку "Опубликовать"
4. Проверьте, что пост успешно публикуется в выбранной группе

## Известные ограничения

1. **Видео**: Загрузка видео в OK пока не реализована (TODO в коде)
2. **Старая реализация**: Старый сервис `ok-auth-service.js` остаётся в проекте для обратной совместимости, но не используется активно

## Дальнейшие улучшения

1. Реализовать загрузку видео в OK
2. Добавить поддержку публикаций с несколькими изображениями
3. Добавить поддержку редактирования и удаления постов
4. Удалить или задокументировать старую реализацию `ok-auth-service.js`
5. Добавить unit-тесты для методов OK API
6. Добавить интеграционные тесты для всего потока OK

## Связанные документы

- [DEV_TOOLS_LOGS_FIX.md](./DEV_TOOLS_LOGS_FIX.md) - Первичные исправления по логам
- [OK_VK_ID_WIDGET_IMPLEMENTATION.md](./OK_VK_ID_WIDGET_IMPLEMENTATION.md) - Реализация VK ID Widget
- [OK_AUTH_BACKEND_IMPLEMENTATION_REPORT.md](./OK_AUTH_BACKEND_IMPLEMENTATION_REPORT.md) - Реализация backend для OK авторизации

---

**Дата:** 2026-02-01  
**Версия:** 1.0  
**Автор:** Kilo Code
