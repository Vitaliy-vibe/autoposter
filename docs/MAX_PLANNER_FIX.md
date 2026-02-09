# MAX не отображается в планировщике постов - Анализ и решение

## Проблема

В планировщике постов не отображается выбор мессенджера MAX для публикации постов.

## Причины проблемы

### 1. MAX бот не авторизован
Если MAX бот не авторизован, то `maxAccount.connected` будет `false`, и эффект в [`AppContext.js`](../renderer/src/context/AppContext.js:1172-1180) не будет загружать чаты MAX.

### 2. MAX API не возвращает чаты
MAX API endpoint `/chats` может возвращать пустой массив, если:
- Бот не добавлен ни в один чат
- У бота нет прав на просмотр списка чатов
- API возвращает ошибку

### 3. Ошибка при запросе к MAX API
Если запрос к MAX API падает с ошибкой (например, неверный токен, проблемы с сетью), то чаты не будут загружены.

## Как работает система

### Цепочка вызовов

1. **Авторизация MAX бота**
   - Пользователь вводит токен бота в [`MaxAuthStatus.js`](../renderer/src/components/MaxAuthStatus.js)
   - Токен валидируется через `max:saveToken` IPC handler
   - При успешной валидации устанавливается `maxAccount`:
     ```javascript
     setMaxAccount({
       connected: true,
       bot: {
         id: result.botId,
         name: result.botName || 'MAX Бот'
       },
       token: null
     });
     ```

2. **Загрузка чатов MAX**
   - Эффект в [`AppContext.js`](../renderer/src/context/AppContext.js:1172-1180) отслеживает изменения `maxAccount.connected` и `maxAccount.bot?.id`
   - Когда оба значения установлены, вызывается `loadMaxChatsAndCreateTargets()`
   - Эта функция вызывает `window.electronAPI.max.getChats()`

3. **IPC обработчик**
   - IPC handler `max:getChats` в [`main/index.js`](../main/index.js:1157-1171) вызывает `maxAuthService.getChats()`

4. **Запрос к MAX API**
   - [`maxAuthService.getChats()`](../main/max-auth-service.js:466-513) делает запрос к `https://platform-api.max.ru/chats`
   - Возвращает массив чатов в формате:
     ```json
     {
       "chats": [
         {
           "chat_id": "1234567890",
           "name": "Имя чата",
           "avatar": "https://...",
           "type": "private",
           "active": true
         }
       ]
     }
     ```

5. **Создание targets**
   - [`loadMaxChatsAndCreateTargets()`](../renderer/src/context/AppContext.js:920-962) создает targets из чатов:
     ```javascript
     const newTargets = result.chats.map(chat => {
       const targetType = chat.type === 'group' ? 'max_group' : 'max_chat';
       return {
         id: `max_${targetType}_${chat.chat_id}`,
         provider: 'max',
         type: targetType,
         chatId: chat.chat_id,
         name: chat.name || chat.title || `Чат ${chat.chat_id}`,
         avatar: null,
         active: true
       };
     });
     setMaxTargets(newTargets);
     ```

6. **Отображение в планировщике**
   - В [`PostForm.jsx`](../renderer/src/components/posts/PostForm.jsx:488-516) MAX targets отображаются только если `maxTargets.length > 0`:
     ```javascript
     {maxTargets.length > 0 && (
       <div className="targets-group">
         <h5 className="targets-group-title">MAX</h5>
         <div className="targets-selector">
           {maxTargets.map(target => (
             <label key={target.id} className="target-checkbox">
               <input
                 type="checkbox"
                 checked={selectedTargets.includes(target.id)}
                 onChange={(e) => {
                   if (e.target.checked) {
                     setSelectedTargets([...selectedTargets, target.id]);
                   } else {
                     setSelectedTargets(selectedTargets.filter(id => id !== target.id));
                   }
                 }}
                 disabled={!target.active}
               />
               <span className="target-name">
                 <span className="target-icon">M</span>
                 {target.name}
               </span>
               {!target.active && <span className="target-inactive">(неактивен)</span>}
             </label>
           ))}
         </div>
       </div>
     )}
     ```

## Улучшенное логирование

Добавлено расширенное логирование для отладки:

### В `max-auth-service.js`
- Логирование URL запроса и botId
- Полный ответ от API (RAW)
- Статус и статусText ответа
- Логирование каждого чата отдельно

### В `AppContext.js`
- Логирование состояния `maxAccount` перед загрузкой чатов
- Полный ответ от API
- Проверка на пустой массив чатов
- Логирование каждого созданного target
- Инструкции для пользователя при пустом списке чатов

### В `MaxAuthStatus.js`
- Логирование установки `maxAccount` в AppContext
- Подтверждение успешной установки

## Инструкции для пользователя

### Если MAX не отображается в планировщике:

1. **Проверьте авторизацию MAX бота**
   - Откройте настройки приложения
   - Убедитесь, что MAX бот авторизован
   - Если нет - введите токен бота

2. **Проверьте консоль разработчика**
   - Откройте DevTools (Ctrl+Shift+I или Cmd+Option+I)
   - Перейдите на вкладку Console
   - Ищите сообщения с префиксом `[MAX]`
   - Проверьте, есть ли ошибки при загрузке чатов

3. **Добавьте бота в чат**
   - Если в консоли видно сообщение "Список чатов пуст", значит бот не добавлен ни в один чат
   - Откройте чат в MAX
   - Добавьте бота по его ID или username
   - Предоставьте боту права на отправку сообщений

4. **Проверьте права бота**
   - Убедитесь, что бот имеет права на просмотр списка чатов
   - Убедитесь, что бот имеет права на отправку сообщений

5. **Перезагрузите приложение**
   - После добавления бота в чат перезагрузите приложение
   - Чаты должны появиться в планировщике

### Примеры сообщений в консоли

**Успешная загрузка:**
```
[AppContext] MAX авторизован, загружаем чаты...
[MAX] Загрузка чатов...
[MAX] Текущее состояние maxAccount: { connected: true, botId: "177376216", botName: "MAX Бот" }
[MAX AUTH SERVICE] Получение списка чатов MAX
[MAX AUTH SERVICE] Запрос к MAX API для получения чатов { url: 'https://platform-api.max.ru/chats', botId: '177376216' }
================ MAX getChats RAW RESPONSE ================
Status: 200 OK
Response data: {
  "chats": [
    {
      "chat_id": "1234567890",
      "name": "Тестовый чат",
      "type": "private",
      "active": true
    }
  ]
}
======================================================
[MAX AUTH SERVICE] Получено 1 чатов MAX
[MAX AUTH SERVICE] Чат #1: { chat_id: '1234567890', name: 'Тестовый чат', type: 'private', active: true }
[MAX] Chats fetched: 1
[MAX] Создан target: { id: 'max_max_chat_1234567890', provider: 'max', type: 'max_chat', chatId: '1234567890', name: 'Тестовый чат', avatar: null, active: true }
[MAX] Создано targets: [{...}]
[MAX] Количество targets: 1
[MAX] Targets saved
```

**Пустой список чатов:**
```
[AppContext] MAX авторизован, загружаем чаты...
[MAX] Загрузка чатов...
[MAX] Текущее состояние maxAccount: { connected: true, botId: "177376216", botName: "MAX Бот" }
[MAX AUTH SERVICE] Получение списка чатов MAX
[MAX AUTH SERVICE] Запрос к MAX API для получения чатов { url: 'https://platform-api.max.ru/chats', botId: '177376216' }
================ MAX getChats RAW RESPONSE ================
Status: 200 OK
Response data: {
  "chats": []
}
======================================================
[MAX AUTH SERVICE] Получено 0 чатов MAX
[MAX] Chats fetched: 0
[MAX] Список чатов пуст. MAX бот может не быть добавлен ни в один чат.
[MAX] Для добавления бота в чат:
[MAX] 1. Откройте чат в MAX
[MAX] 2. Добавьте бота по его ID или username
[MAX] 3. Предоставьте боту права на отправку сообщений
```

**Ошибка API:**
```
[AppContext] MAX авторизован, загружаем чаты...
[MAX] Загрузка чатов...
[MAX] Текущее состояние maxAccount: { connected: true, botId: "177376216", botName: "MAX Бот" }
[MAX AUTH SERVICE] Получение списка чатов MAX
[MAX AUTH SERVICE] Запрос к MAX API для получения чатов { url: 'https://platform-api.max.ru/chats', botId: '177376216' }
================ MAX getChats RAW RESPONSE ================
Status: 401 Unauthorized
Response data: {
  "error": "Invalid token"
}
======================================================
[MAX AUTH SERVICE] Ошибка при получении списка чатов { status: 401, statusText: 'Unauthorized', error: { error: 'Invalid token' } }
[MAX] Ошибка загрузки чатов: Invalid token
```

## Дополнительная информация

### MAX API Documentation
- [MAX Bot API Documentation](https://dev.max.ru/docs/chatbots/bots-coding/prepare)
- [MAX Bot API Library (JS)](https://dev.max.ru/docs/chatbots/bots-coding/library/js)

### Связанные файлы
- [`renderer/src/context/AppContext.js`](../renderer/src/context/AppContext.js) - Контекст приложения и загрузка чатов
- [`renderer/src/components/MaxAuthStatus.js`](../renderer/src/components/MaxAuthStatus.js) - Компонент авторизации MAX бота
- [`renderer/src/components/posts/PostForm.jsx`](../renderer/src/components/posts/PostForm.jsx) - Форма создания поста с выбором targets
- [`main/max-auth-service.js`](../main/max-auth-service.js) - Сервис авторизации MAX бота
- [`main/index.js`](../main/index.js) - IPC обработчики для MAX

## Заключение

Проблема отсутствия MAX в планировщике постов обычно связана с тем, что:
1. Бот не авторизован
2. Бот не добавлен ни в один чат
3. Ошибка при запросе к MAX API

Добавленное расширенное логирование поможет быстро диагностировать проблему и найти решение.
