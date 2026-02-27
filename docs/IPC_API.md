# IPC API Reference

Все вызовы из renderer process выполняются через `window.electronAPI`.
Каждый метод возвращает `Promise`.

Общий формат ответа при успехе: `{ success: true, ...данные }`
Общий формат ответа при ошибке: `{ success: false, error: string }`

---

## Приложение

### `getAppInfo()`
Возвращает информацию о приложении.
```js
{ version, name, platform, arch }
```

### `ping()`
Проверяет соединение с main process.
```js
{ pong: true }
```

---

## Posts

### `posts.getAll()`
Возвращает все посты из БД.
```js
{ success: true, posts: Post[] }
```

### `posts.get(id: string)`
Возвращает один пост по ID.
```js
{ success: true, post: Post }
```

### `posts.save(post: Post)`
Создаёт или обновляет пост (upsert по `id`).
```js
{ success: true, post: Post }
```

### `posts.delete(id: string)`
Удаляет пост по ID.
```js
{ success: true }
```

---

## Scheduler

### `scheduler.start(interval?: number)`
Запускает планировщик. `interval` — интервал в мс (по умолчанию 30000).
```js
{ success: true }
```

### `scheduler.stop()`
Останавливает планировщик.
```js
{ success: true }
```

### `scheduler.updatePosts(posts: Post[])`
Обновляет список постов в планировщике.
```js
{ success: true }
```

### `scheduler.getStatus()`
Возвращает статус планировщика.
```js
{ running: boolean, queueSize: number, interval: number }
```

### `scheduler.deletePost(postId: string)`
Отменяет и удаляет запланированный пост.
```js
{ success: true }
```

### `scheduler.onPostReady(callback)` — событие
Подписка на событие публикации поста.
Возвращает функцию отписки.
```js
callback({ postId, status, result })
```

---

## Settings

### `settings.get(key: string)`
Читает настройку по ключу.
```js
{ success: true, value: any }
```

### `settings.save(key: string, value: any)`
Сохраняет настройку.
```js
{ success: true }
```

---

## Tokens

### `tokens.get(platform: 'vk'|'telegram'|'ok'|'max')`
Возвращает зашифрованный токен платформы.
```js
{ success: true, token: TokenData }
```

### `tokens.save(platform, tokenData: TokenData)`
Сохраняет токен (шифруется AES-256-GCM).
```js
{ success: true }
```

### `tokens.delete(platform)`
Удаляет токен платформы.
```js
{ success: true }
```

---

## Accounts

### `accounts.getPublishable()`
Возвращает аккаунты с `can_publish = true` и `is_active = true`.
```js
{ success: true, accounts: Account[] }
```

---

## VK

### `vk.authStart()`
Открывает OAuth окно VK ID.
```js
{ success: true, userId: string }
```

### `vk.getStatus()`
Статус авторизации VK.
```js
{ authorized: boolean, userId, firstName, lastName, error? }
```

### `vk.logout()`
Удаляет токен VK.
```js
{ success: true }
```

### `vk.getGroups()`
Группы пользователя (роль: admin/editor/moderator).
```js
{ success: true, groups: VkGroup[] }
```

### `vk.publish(postId: string, postData: Post)`
Публикует пост во все VK targets.
```js
{ success: true, summary: PublishSummary, results: TargetResult[] }
```

---

## Telegram

### `telegram.setToken(token: string)`
Устанавливает Bot Token, валидирует через `getMe`.
```js
{ success: true, botId: number, botName: string }
```

### `telegram.getStatus()`
Статус авторизации Telegram бота.
```js
{ authorized: boolean, botId, botName, error? }
```

### `telegram.logout()`
Удаляет токен бота.
```js
{ success: true }
```

### `telegram.getChats()`
Чаты/каналы, где бот является администратором.
```js
{ success: true, chats: TgChat[] }
```

Типы чатов: `telegram_channel`, `telegram_chat`

### `telegram.getChatById(chatId: number|string)`
Информация о конкретном чате по ID.
```js
{ success: true, chat: TgChat }
```

### `telegram.publish(postId: string, postData: Post)`
Публикует пост во все Telegram targets.
```js
{ success: true, summary: PublishSummary, results: TargetResult[] }
```

---

## OK (Odnoklassniki)

### `okWidget.authStart()`
Открывает окно авторизации через VK ID Widget.
```js
{ success: true, userId, firstName, lastName }
```

### `okWidget.getStatus()`
Статус авторизации OK.
```js
{ authorized: boolean, userId, firstName, lastName, error? }
```

### `okWidget.logout()`
Удаляет токен OK.
```js
{ success: true }
```

### `ok.getGroups()`
Группы пользователя OK с правами публикации.
```js
{ success: true, groups: OkGroup[] }
```

### `ok.publish(postId: string, postData: Post)`
Публикует пост в OK.
```js
{ success: true, summary: PublishSummary }
```

### `okWidget.onAuthSuccess(callback)` — событие
Подписка на успешную авторизацию OK. Возвращает функцию отписки.

### `okWidget.onAuthError(callback)` — событие
Подписка на ошибку авторизации OK. Возвращает функцию отписки.

---

## MAX

### `max.saveToken(token: string, botName?: string)`
Сохраняет токен MAX бота, валидирует через `getMyInfo`.
```js
{ success: true, botId: string, botName: string }
```

### `max.getStatus()`
Статус авторизации MAX бота.
```js
{ authorized: boolean, botId, botName, error? }
```

### `max.logout()`
Удаляет токен MAX бота.
```js
{ success: true }
```

### `max.getChats()`
Список чатов, доступных боту.
```js
{ success: true, chats: MaxChat[] }
```

### `max.getChatInfo(chatId: string)`
Детальная информация о чате.
```js
{ success: true, chatInfo: MaxChatInfo }
```

### `max.validateChatId(chatId: string)`
Проверяет доступность чата для публикации.
```js
{ success: true, valid: boolean }
```

### `max.publish(postId: string, postData: Post)`
Публикует пост через MAX бота.
```js
{ success: true, summary: PublishSummary }
```

### `max.providerConnect()`
Запускает Long Polling для входящих сообщений.
```js
{ success: true, botId, botName }
```

### `max.providerDisconnect()`
Останавливает Long Polling.
```js
{ success: true }
```

### `max.providerGetStatus()`
Статус MAX Provider.
```js
{ success: true, status: 'connected'|'disconnected' }
```

### `max.providerOnMessage(callback)` — событие
Подписка на входящие сообщения MAX. Возвращает функцию отписки.

---

## Media

### `media.pick()`
Диалог выбора одного медиафайла.
```js
string | null  // путь к файлу
```

### `media.pickMultiple()`
Диалог выбора нескольких медиафайлов.
```js
{ canceled: boolean, filePaths: string[] }
```

### `media.inspect(filePath: string)`
Определяет тип и метаданные файла.
```js
{ success: true, meta: MediaMeta }
```

### `media.inspectMultiple(filePaths: string[])`
Метаданные нескольких файлов.
```js
{ success: true, metas: MediaMeta[] }
```

### `media.inspectImage(filePath: string)`
Метаданные изображения (ширина, высота, формат).
```js
{ success: true, meta: ImageMeta }
```

### `media.inspectVideo(filePath: string)`
Метаданные видео (длительность, разрешение, кодек).
```js
{ success: true, meta: VideoMeta }
```

---

## Media Store

### `mediaStore.add(sourcePath: string)`
Копирует файл в `userData/media/`, возвращает `MediaItem`.
```js
{ success: true, media: MediaItem }
```

### `mediaStore.addMultiple(sourcePaths: string[])`
Добавляет несколько файлов.
```js
{ success: true, media: MediaItem[] }
```

### `mediaStore.get(id: string)`
Возвращает `MediaItem` по ID.
```js
{ success: true, media: MediaItem }
```

### `mediaStore.getAll()`
Возвращает все медиафайлы из store.
```js
{ success: true, media: MediaItem[] }
```

### `mediaStore.delete(id: string)`
Удаляет файл из store и с диска.
```js
{ success: true }
```

### `mediaStore.cleanup(usedIds: string[])`
Удаляет файлы, не входящие в `usedIds`.
```js
{ success: true, deletedCount: number }
```

### `mediaStore.getStats()`
Статистика media store.
```js
{ success: true, stats: { count, totalSize, directory } }
```

---

## Converter

### `converter.prepare(postId: string, attachments: Attachment[])`
Конвертирует медиафайлы через FFmpeg/Sharp для публикации.
```js
{ success: true, attachments: Attachment[] }
```

### `converter.reset(attachments: Attachment[])`
Сбрасывает статус конвертации вложений.
```js
{ success: true }
```

---

## Dialog

### `dialog.selectFiles(options: OpenDialogOptions)`
Открывает системный диалог выбора файлов.
```js
{ canceled: boolean, filePaths: string[] }
```

---

## Типы данных

### `Post`
```ts
{
  id: string
  title: string
  content: string
  status: 'draft' | 'scheduled' | 'pending' | 'ready' | 'published' | 'failed'
  scheduledAt: string | null
  attachments: Attachment[]
  targets: Target[]
  createdAt: string
  updatedAt: string
}
```

### `Target`
```ts
{
  id: string
  type: TargetType       // см. target-types.js
  platform: 'vk' | 'telegram' | 'ok' | 'max'
  provider: string
  title: string
  canPost: boolean
  // платформо-специфичные поля:
  ownerId?: number       // VK
  targetId?: number|string  // Telegram (number), OK (string)
  chatId?: string        // MAX
  externalId?: string    // MAX bot
}
```

### `TargetType`
```
vk_user | vk_group |
telegram_channel | telegram_chat |
ok_user | ok_group |
max_bot | max_chat | max_group
```

### `Attachment`
```ts
{
  id: string
  type: 'image' | 'video' | 'file'
  name: string
  path: string
  url: string
  size: number
  width?: number
  height?: number
  duration?: number
  mimeType: string
  warnings: string[]
  prepared: boolean
  prepareStatus: 'idle' | 'processing' | 'done' | 'error'
}
```

### `MediaItem`
```ts
{
  id: string
  type: 'image' | 'video' | 'file'
  path: string
  name: string
  size: number
  mime: string
  width?: number
  height?: number
  duration?: number
  warnings: string[]
}
```

### `PublishSummary`
```ts
{
  total: number
  success: number
  failure: number
  status: 'all_success' | 'partial_success' | 'all_failed'
  details: TargetResult[]
}
```
