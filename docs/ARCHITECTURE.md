# SMM Phoenix - Архитектура приложения

## Обзор

SMM Phoenix - это десктопное приложение на базе Electron для автопостинга в социальные сети (VK, Telegram, OK, MAX). Приложение состоит из двух основных процессов: Main Process (Node.js) и Renderer Process (React).

```
┌─────────────────────────────────────────────────────────────────────┐
│                         SMM Phoenix Architecture                     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────────┐              ┌─────────────────┐              │
│  │  Main Process   │◄────────────►│ Renderer Proc.  │              │
│  │   (Node.js)     │     IPC      │   (React)       │              │
│  └────────┬────────┘              └────────┬────────┘              │
│           │                                │                        │
│           │                                │                        │
│  ┌────────▼────────────────────────────────▼────────┐              │
│  │              Сервисы и провайдеры                │              │
│  ├────────────────────────────────────────────────────┤              │
│  │  • Database Service    • Auth Services            │              │
│  │  • Scheduler Service  • Publish Services         │              │
│  │  • Media Processor    • Tray Service             │              │
│  │  • Logger             • Rate Limiter             │              │
│  └────────────────────────────────────────────────────┘              │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Структура проекта

```
smm-phoenix/
├── main/                          # Main Process (Node.js)
│   ├── index.js                   # Точка входа приложения
│   ├── preload.js                 # Preload скрипт для IPC
│   │
│   ├── database-service.js        # SQLite база данных
│   ├── logger.js                  # Централизованный логгер
│   ├── rate-limiter.js            # Rate limiter для IPC
│   ├── tray-service.js            # Системный трей
│   │
│   ├── Auth Services              # Сервисы авторизации
│   │   ├── vk-auth-service.js     # VK OAuth (Implicit Flow)
│   │   ├── telegram-auth-service.js # Telegram Bot
│   │   ├── ok-auth-service.js    # OK через VK Mini App
│   │   ├── ok-widget-auth-service.js # OK Widget
│   │   ├── max-auth-service.js   # MAX Bot API
│   │   └── token-encryption-service.js # Шифрование токенов
│   │
│   ├── Publish Services           # Сервисы публикации
│   │   ├── vk-publish-service.js  # Публикация в VK
│   │   ├── telegram-publish-service.js # Публикация в Telegram
│   │   ├── ok-publish-service.js  # Публикация в OK
│   │   └── max-publish-service.js # Публикация в MAX
│   │
│   ├── Scheduler Services         # Планировщики
│   │   ├── scheduler-service.js   # Базовый планировщик
│   │   ├── vk-scheduler-service.js
│   │   ├── telegram-scheduler-service.js
│   │   ├── ok-scheduler-service.js
│   │   ├── max-scheduler-service.js
│   │   └── unified-scheduler-service.js # Объединённый планировщик
│   │
│   ├── Media Services             # Обработка медиа
│   │   ├── media-processor-service.js
│   │   ├── enhanced-media-processor-service.js
│   │   ├── media-inspector-service.js
│   │   ├── media-store-service.js
│   │   └── converter-service.js   # Конвертация медиа
│   │
│   ├── Providers                  # Абстракции API
│   │   ├── messenger-provider.js # Базовый класс для мессенджеров
│   │   ├── max-provider.js       # MAX API провайдер
│   │   └── unified-max-provider.js
│   │
│   ├── vk-config.js               # Конфигурация VK
│   ├── vkid-backend-server.js    # VK ID Backend сервер
│   ├── validation-schemas.js      # Joi схемы валидации
│   └── ok-widget-preload.js      # Preload для OK Widget
│
├── renderer/                      # Renderer Process (React)
│   ├── src/
│   │   ├── App.js                # Главный компонент
│   │   ├── index.js              # Точка входа React
│   │   │
│   │   ├── components/           # React компоненты
│   │   │   ├── Header.js        # Шапка приложения
│   │   │   ├── Sidebar.js       # Боковая навигация
│   │   │   ├── Dashboard.js     # Дашборд
│   │   │   ├── Posts.js         # Управление постами
│   │   │   ├── Planner.js       # Планировщик постов
│   │   │   ├── Settings.js      # Настройки
│   │   │   ├── Socials.js       # Управление соцсетями
│   │   │   │
│   │   │   ├── VKAuthStatus.js  # Статус авторизации VK
│   │   │   ├── OKAuthStatus.js  # Статус авторизации OK
│   │   │   └── MaxAuthStatus.js # Статус авторизации MAX
│   │   │
│   │   │   └── posts/           # Компоненты для постов
│   │   │       ├── PostForm.jsx
│   │   │       ├── PostAttachments.jsx
│   │   │       ├── PostScheduler.jsx
│   │   │       ├── TaskPanel.jsx
│   │   │       └── TaskLog.jsx
│   │   │
│   │   ├── context/              # React Context
│   │   │   ├── AppContext.js    # Глобальный контекст
│   │   │   └── MediaStoreContext.js
│   │   │
│   │   └── utils/                # Утилиты
│   │       ├── platform.js       # Определение платформы
│   │       ├── electron-api-utils.js # Безопасный доступ к API
│   │       ├── storage.js        # Хранилище данных
│   │       ├── logger.js         # Логгер
│   │       ├── ipc-serializer.js # Сериализация для IPC
│   │       └── vkBridge.js      # VK Bridge
│   │
│   ├── public/                   # Статические файлы
│   │   ├── index.html
│   │   ├── ok-auth-widget.html
│   │   └── js/vkid-sdk.js
│   │
│   └── package.json              # Зависимости renderer
│
├── config/
│   └── electron-builder.json     # Конфигурация сборки
│
├── docs/                         # Документация
│
├── .env                          # Переменные окружения
├── package.json                  # Зависимости проекта
└── README.md
```

---

## Основные компоненты архитектуры

### 1. Main Process (Node.js)

Main Process - это основной процесс Electron, который управляет жизненным циклом приложения и взаимодействует с операционной системой.

#### 1.1 Точка входа ([`main/index.js`](main/index.js))

Основные функции:
- Создание главного окна приложения
- Регистрация кастомного протокола `smmphoenix://` для OAuth
- Инициализация базы данных
- Запуск планировщика задач
- Обработка IPC сообщений от renderer process
- Graceful shutdown при закрытии приложения

```javascript
// Основные IPC обработчики
ipcMain.handle('app:info', ...)
ipcMain.handle('converter:prepare', ...)
ipcMain.handle('scheduler:start', ...)
ipcMain.handle('vk:auth', ...)
ipcMain.handle('vk:publish', ...)
// и т.д.
```

#### 1.2 Preload Script ([`main/preload.js`](main/preload.js))

Preload скрипт обеспечивает безопасный мост между main и renderer процессами через Context Bridge.

```javascript
contextBridge.exposeInMainWorld('electronAPI', {
  // API для VK
  vk: {
    getStatus: () => ipcRenderer.invoke('vk:getStatus'),
    auth: () => ipcRenderer.invoke('vk:auth'),
    publish: (post) => ipcRenderer.invoke('vk:publish', post),
    // ...
  },
  // API для Telegram
  telegram: { /* ... */ },
  // API для OK
  ok: { /* ... */ },
  // API для MAX
  max: { /* ... */ },
  // Общие API
  app: { /* ... */ },
  scheduler: { /* ... */ },
  converter: { /* ... */ }
});
```

---

### 2. Renderer Process (React)

Renderer Process - это UI приложения, написанный на React.

#### 2.1 Главный компонент ([`renderer/src/App.js`](renderer/src/App.js))

```jsx
function App() {
  return (
    <AppProvider>
      <MediaStoreProvider>
        <AppContent />
      </MediaStoreProvider>
    </AppProvider>
  );
}
```

#### 2.2 AppContext ([`renderer/src/context/AppContext.js`](renderer/src/context/AppContext.js))

Глобальный контекст для управления состоянием приложения:

```javascript
// Состояние приложения
{
  currentScreen: 'dashboard' | 'posts' | 'planner' | 'settings' | 'social',
  appInfo: { name, version, platform },
  
  // Посты
  posts: [],
  currentPostId: null,
  currentPost: null,
  savedPostId: null,
  isPublishing: false,
  
  // Аккаунты соцсетей
  vkAccount: { connected, user, token },
  vkTargets: [],
  
  telegramAccount: { connected, bot, token },
  telegramTargets: [],
  
  okAccount: { connected, user, token },
  okTargets: [],
  
  maxAccount: { connected, bot, token },
  maxTargets: []
}
```

#### 2.3 Компоненты UI

| Компонент | Описание |
|-----------|----------|
| [`Header.js`](renderer/src/components/Header.js) | Шапка приложения с информацией о приложении |
| [`Sidebar.js`](renderer/src/components/Sidebar.js) | Боковая навигация между экранами |
| [`Dashboard.js`](renderer/src/components/Dashboard.js) | Дашборд со статистикой |
| [`Posts.js`](renderer/src/components/Posts.js) | Управление постами |
| [`Planner.js`](renderer/src/components/Planner.js) | Календарь планирования постов |
| [`Settings.js`](renderer/src/components/Settings.js) | Настройки приложения |
| [`Socials.js`](renderer/src/components/Socials.js) | Управление подключенными соцсетями |
| [`VKAuthStatus.js`](renderer/src/components/VKAuthStatus.js) | Статус авторизации VK |
| [`OKAuthStatus.js`](renderer/src/components/OKAuthStatus.js) | Статус авторизации OK |
| [`MaxAuthStatus.js`](renderer/src/components/MaxAuthStatus.js) | Статус авторизации MAX |

---

### 3. Сервисы Main Process

#### 3.1 Database Service ([`main/database-service.js`](main/database-service.js))

Сервис для работы с SQLite базой данных.

**Таблицы:**
- `posts` - Посты для публикации
- `settings` - Настройки приложения
- `tokens` - Токены авторизации
- `media` - Медиафайлы

**Основные методы:**
```javascript
// Инициализация
databaseService.initialize()

// Посты
databaseService.savePost(post)
databaseService.getPost(id)
databaseService.getAllPosts()
databaseService.getScheduledPosts()
databaseService.deletePost(id)

// Токены
databaseService.saveToken(platform, tokenData)
databaseService.getToken(platform)
databaseService.deleteToken(platform)

// Настройки
databaseService.saveSetting(key, value)
databaseService.getSetting(key)

// Медиа
databaseService.saveMedia(media)
databaseService.getMedia(id)
databaseService.deleteMedia(id)
```

#### 3.2 Logger ([`main/logger.js`](main/logger.js))

Централизованный логгер с маскированием чувствительных данных.

```javascript
const { log, createModuleLogger } = require('./logger');

// Уровни логирования
LOG_LEVELS = { ERROR, WARN, INFO, DEBUG }

// Использование
log.info(message, data)
log.error(message, data)
log.warn(message, data)
log.debug(message, data)

// Создание логгера для модуля
const moduleLogger = createModuleLogger('ModuleName');
moduleLogger.info(message, data);
```

#### 3.3 Rate Limiter ([`main/rate-limiter.js`](main/rate-limiter.js))

Ограничитель частоты запросов для защиты от перегрузки.

```javascript
const RateLimiter = require('./rate-limiter');

// Создание лимитера (100 запросов в минуту)
const rateLimiter = new RateLimiter(100, 60000);

// Проверка
const check = rateLimiter.check('api:endpoint');
if (!check.allowed) {
  // Превышен лимит
}
```

#### 3.4 Tray Service ([`main/tray-service.js`](main/tray-service.js))

Сервис для управления системным треем.

```javascript
const trayService = require('./tray-service');

// Инициализация
trayService.initialize(mainWindow);

// Управление окном
trayService.showWindow()
trayService.hideWindow()
trayService.toggleWindow()

// Очистка
trayService.dispose()
```

---

### 4. Auth Services (Сервисы авторизации)

#### 4.1 VK Auth Service ([`main/vk-auth-service.js`](main/vk-auth-service.js))

Авторизация в VK через OAuth 2.0 Implicit Flow.

**Поток авторизации:**
1. Открывается модальное окно с VK OAuth
2. Пользователь авторизуется
3. VK перенаправляет на `smmphoenix://auth#access_token=...`
4. Токен сохраняется в БД
5. Получается информация о пользователе через VK API

```javascript
const vkAuthService = require('./vk-auth-service');

// Запуск авторизации
const result = await vkAuthService.startAuth();
// { success: true, userId: '...', firstName: '...', lastName: '...' }

// Проверка статуса
const isAuth = await vkAuthService.isAuthorized();

// Получение токена
const token = await vkAuthService.getToken();

// Валидация токена
const validation = await vkAuthService.validateToken();
```

#### 4.2 Telegram Auth Service ([`main/telegram-auth-service.js`](main/telegram-auth-service.js))

Авторизация в Telegram через Bot Token.

```javascript
const telegramAuthService = require('./telegram-auth-service');

// Сохранение токена бота
await telegramAuthService.saveBotToken(botToken);

// Проверка статуса
const status = await telegramAuthService.getStatus();

// Получение токена
const token = await telegramAuthService.getToken();
```

#### 4.3 OK Auth Service ([`main/ok-auth-service.js`](main/ok-auth-service.js))

Авторизация в OK через VK Mini App.

**Поток авторизации:**
1. Открывается модальное окно с VK Mini App (app512005050968)
2. Mini App отправляет результат через `postMessage`
3. Данные авторизации сохраняются в БД
4. Уведомление отправляется в renderer process

```javascript
const okAuthService = require('./ok-auth-service');

// Запуск авторизации
const result = await okAuthService.startAuth();
// { success: true, authorized: true, userId: '...', provider: 'ok' }

// Проверка статуса
const status = await okAuthService.getStatus();
// { authorized: true, userId: '...', firstName: '...', lastName: '...' }
```

#### 4.4 MAX Auth Service ([`main/max-auth-service.js`](main/max-auth-service.js))

Авторизация в MAX через Bot API.

```javascript
const maxAuthService = require('./max-auth-service');

// Сохранение токена бота
await maxAuthService.saveBotToken(botToken);

// Валидация токена через bot.api.getMyInfo()
const validation = await maxAuthService.validateToken();

// Получение токена
const token = await maxAuthService.getToken();
```

---

### 5. Publish Services (Сервисы публикации)

#### 5.1 VK Publish Service ([`main/vk-publish-service.js`](main/vk-publish-service.js))

Публикация постов в VK.

**Методы публикации:**
- `wall.post` - Текст + фото
- `photos.getWallUploadServer` - Загрузка фото на сервер VK
- `photos.saveWallPhoto` - Сохранение фото на стену

```javascript
const vkPublishService = require('./vk-publish-service');

// Публикация поста
const result = await vkPublishService.publishPost(post);
// { success: true, postId: '...', platform: 'vk' }
```

#### 5.2 Telegram Publish Service ([`main/telegram-publish-service.js`](main/telegram-publish-service.js))

Публикация постов в Telegram.

**Методы публикации:**
- `sendMessage` - Текстовые сообщения
- `sendPhoto` - Фото
- `sendVideo` - Видео
- `sendMediaGroup` - Группа медиа

```javascript
const telegramPublishService = require('./telegram-publish-service');

// Публикация поста
const result = await telegramPublishService.publishPost(post);
// { success: true, results: [...], summary: {...} }
```

#### 5.3 OK Publish Service ([`main/ok-publish-service.js`](main/ok-publish-service.js))

Публикация постов в OK.

**Методы публикации:**
- `mediatopic.post` - Публикация медиатопика

```javascript
const okPublishService = require('./ok-publish-service');

// Публикация поста
const result = await okPublishService.publishPost(post);
// { success: true, postId: '...', platform: 'ok' }
```

#### 5.4 MAX Publish Service ([`main/max-publish-service.js`](main/max-publish-service.js))

Публикация постов в MAX через MaxProvider.

```javascript
const maxPublishService = require('./max-publish-service');

// Публикация поста
const result = await maxPublishService.publishPost(post);
// { success: true, messageId: '...', platform: 'max' }
```

---

### 6. Scheduler Services (Планировщики)

#### 6.1 Unified Scheduler Service ([`main/unified-scheduler-service.js`](main/unified-scheduler-service.js))

Объединённый планировщик для всех социальных сетей.

**Функциональность:**
- Проверка запланированных постов каждые 60 секунд
- Очередь задач с ограничением одновременных задач (max 3)
- Кэширование проверок файлов
- Обработка ошибок и повторные попытки

```javascript
const unifiedSchedulerService = require('./unified-scheduler-service');

// Инициализация
await unifiedSchedulerService.initialize(mainWindow, databaseService);

// Запуск (интервал 60 секунд)
unifiedSchedulerService.start(60000);

// Остановка
unifiedSchedulerService.stop();

// Получение статуса
const status = unifiedSchedulerService.getStatus();
// { isRunning, checkInterval, queueSize, activeTasks, errorCount }
```

**Поток работы:**
1. Получить все запланированные посты из БД
2. Проверить время публикации
3. Проверить наличие файлов
4. Добавить посты в очередь
5. Обработать очередь задач (max 3 одновременно)
6. Опубликовать в целевые платформы
7. Обновить статус поста
8. Уведомить UI

---

### 7. Media Services (Обработка медиа)

#### 7.1 Media Processor Service ([`main/media-processor-service.js`](main/media-processor-service.js))

Сервис для обработки медиафайлов.

**Функциональность:**
- Инспекция файлов (тип, размер, метаданные)
- Валидация форматов
- Генерация предупреждений

```javascript
const mediaProcessorService = require('./media-processor-service');

// Инспекция файла
const metadata = await mediaProcessorService.inspectFile(filePath);
// { type, mime, size, width, height, duration, warnings }

// Подготовка вложений для публикации
const prepared = await mediaProcessorService.prepareAttachments(attachments);
```

#### 7.2 Media Store Service ([`main/media-store-service.js`](main/media-store-service.js))

Сервис для хранения и управления медиафайлами.

```javascript
const mediaStoreService = require('./media-store-service');

// Сохранение медиа
await mediaStoreService.saveMedia(media);

// Получение медиа
const media = await mediaStoreService.getMedia(id);

// Удаление медиа
await mediaStoreService.deleteMedia(id);
```

#### 7.3 Converter Service ([`main/converter-service.js`](main/converter-service.js))

Сервис для конвертации медиафайлов.

```javascript
const converterService = require('./converter-service');

// Подготовка файлов к конвертации
const prepared = await converterService.prepareFiles(attachments);

// Сброс статусов конвертации
const reset = converterService.resetAttachments(attachments);
```

---

### 8. Providers (Провайдеры API)

#### 8.1 Messenger Provider ([`main/messenger-provider.js`](main/messenger-provider.js))

Базовый класс для провайдеров мессенджеров.

```javascript
class MessengerProvider {
  connect() { /* ... */ }
  sendMessage(chatId, payload) { /* ... */ }
  onMessage(callback) { /* ... */ }
  disconnect() { /* ... */ }
  getStatus() { /* ... */ }
}
```

#### 8.2 Max Provider ([`main/max-provider.js`](main/max-provider.js))

Провайдер для MAX API.

**Функциональность:**
- Подключение к MAX API
- Long Polling для получения событий
- Отправка сообщений
- Обработка переподключений

```javascript
const maxProvider = require('./max-provider');

// Подключение
await maxProvider.connect();

// Отправка сообщения
await maxProvider.sendMessage(chatId, payload);

// Подписка на сообщения
maxProvider.onMessage((message) => {
  console.log('Incoming message:', message);
});

// Отключение
await maxProvider.disconnect();
```

---

### 9. Утилиты Renderer Process

#### 9.1 Platform Utils ([`renderer/src/utils/platform.js`](renderer/src/utils/platform.js))

Определение платформы запуска.

```javascript
import { getPlatform, isElectron, isVkMiniApp, isOkMiniApp } from './utils/platform';

// Определение платформы
const platform = getPlatform();
// 'electron' | 'vk_mini_app' | 'ok_mini_app' | 'browser'

// Проверки
if (isElectron()) {
  // Код для Electron
}
```

#### 9.2 Electron API Utils ([`renderer/src/utils/electron-api-utils.js`](renderer/src/utils/electron-api-utils.js))

Безопасный доступ к Electron IPC API.

```javascript
import {
  isElectronAPIAvailable,
  safeElectronCall,
  getElectronAPIFunction
} from './utils/electron-api-utils';

// Проверка доступности API
if (isElectronAPIAvailable()) {
  // API доступен
}

// Безопасный вызов
const result = await safeElectronCall(
  () => window.electronAPI.vk.getStatus(),
  { connected: false }
);

// Получение функции по пути
const fn = getElectronAPIFunction('vk.getStatus');
```

#### 9.3 Storage Utils ([`renderer/src/utils/storage.js`](renderer/src/utils/storage.js))

Универсальное хранилище данных.

```javascript
import { getStorage, setStorage } from './utils/storage';

// Получение данных
const data = await getStorage('key', defaultValue);

// Сохранение данных
await setStorage('key', data);
```

---

## Потоки данных

### 1. Поток авторизации VK

```
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│   Renderer  │──────►│ Main Process│──────►│  VK OAuth   │
│             │ IPC  │              │ HTTP │             │
└─────────────┘      └──────┬───────┘      └──────┬──────┘
                            │                     │
                            │                     │
                            │              smmphoenix://auth
                            │◄────────────────────┘
                            │
                            ▼
                     ┌──────────────┐
                     │   SQLite DB  │
                     └──────────────┘
```

### 2. Поток публикации поста

```
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│   Renderer  │──────►│ Main Process│──────►│ Social API  │
│             │ IPC  │              │ HTTP │             │
└─────────────┘      └──────┬───────┘      └──────┬──────┘
                            │                     │
                            │                     │
                            │              Ответ API
                            │◄────────────────────┘
                            │
                            ▼
                     ┌──────────────┐
                     │   SQLite DB  │
                     └──────────────┘
```

### 3. Поток планировщика

```
┌──────────────┐      ┌──────────────┐      ┌─────────────┐
│ Unified      │──────►│   SQLite DB  │──────►│   Post      │
│ Scheduler    │      │              │      │   Ready?    │
└──────┬───────┘      └──────────────┘      └──────┬──────┘
       │                                            │
       │ Yes                                       │ No
       ▼                                            │
┌──────────────┐                                    │
│ Publish      │                                    │
│ Service      │                                    │
└──────┬───────┘                                    │
       │                                            │
       ▼                                            │
┌──────────────┐                                    │
│ Social API   │                                    │
└──────┬───────┘                                    │
       │                                            │
       ▼                                            │
┌──────────────┐                                    │
│ Update DB    │◄───────────────────────────────────┘
└──────────────┘
```

---

## Безопасность

### 1. Шифрование токенов

Токены шифруются перед сохранением в БД с помощью [`token-encryption-service.js`](main/token-encryption-service.js).

### 2. Context Isolation

Renderer процесс изолирован от main процесса через Context Bridge.

### 3. Rate Limiting

Все IPC запросы защищены rate limiter'ом (100 запросов в минуту).

### 4. Маскирование чувствительных данных

Логгер автоматически маскирует токены, пароли и секреты.

### 5. Валидация входных данных

Все входные данные валидируются через Joi схемы ([`validation-schemas.js`](main/validation-schemas.js)).

---

## Оптимизации

### 1. Debounce

Сохранение данных в storage использует debounce для уменьшения количества операций.

### 2. Кэширование

Планировщик использует кэширование проверок файлов.

### 3. Асинхронные операции

Все операции с файлами и БД выполняются асинхронно.

### 4. Batch операции

Проверка файлов выполняется параллельно через `Promise.all`.

---

## Сборка и запуск

### Разработка

```bash
# Установка зависимостей
npm install
cd renderer && npm install

# Запуск dev сервера
npm run dev

# Запуск только renderer
npm run dev:renderer
```

### Сборка

```bash
# Сборка renderer
npm run build

# Сборка приложения
npm run build:app
```

---

## Зависимости

### Main Process
- `electron` - Фреймворк для десктопных приложений
- `sqlite3` - База данных
- `axios` - HTTP клиент
- `form-data` - Мультипарт данные
- `fluent-ffmpeg` - Обработка видео
- `sharp` - Обработка изображений
- `joi` - Валидация данных
- `@maxhub/max-bot-api` - MAX Bot API

### Renderer Process
- `react` - UI фреймворк
- `react-dom` - React для браузера
- `@vkid/sdk` - VK ID SDK

---

## Документация API

### IPC API

Все IPC вызовы выполняются через `window.electronAPI`.

#### VK API
```javascript
// Получить статус авторизации
await window.electronAPI.vk.getStatus()

// Авторизоваться
await window.electronAPI.vk.auth()

// Публикация поста
await window.electronAPI.vk.publish(post)

// Получить группы пользователя
await window.electronAPI.vk.getGroups()
```

#### Telegram API
```javascript
// Получить статус авторизации
await window.electronAPI.telegram.getStatus()

// Сохранить токен бота
await window.electronAPI.telegram.saveBotToken(token)

// Публикация поста
await window.electronAPI.telegram.publish(post)
```

#### OK API
```javascript
// Получить статус авторизации
await window.electronAPI.ok.getStatus()

// Авторизоваться
await window.electronAPI.ok.auth()

// Публикация поста
await window.electronAPI.ok.publish(post)
```

#### MAX API
```javascript
// Получить статус авторизации
await window.electronAPI.max.getStatus()

// Сохранить токен бота
await window.electronAPI.max.saveBotToken(token)

// Публикация поста
await window.electronAPI.max.publish(post)
```

#### Scheduler API
```javascript
// Запустить планировщик
await window.electronAPI.scheduler.start(interval)

// Остановить планировщик
await window.electronAPI.scheduler.stop()

// Получить статус
await window.electronAPI.scheduler.getStatus()
```

#### Converter API
```javascript
// Подготовить файлы к конвертации
await window.electronAPI.converter.prepare(postId, attachments)

// Сбросить статусы конвертации
await window.electronAPI.converter.reset(attachments)
```

---

## Лицензия

MIT License
