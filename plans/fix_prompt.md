# Промт для исправления архитектурных проблем SMM Phoenix

## КОНТЕКСТ

Ты Senior Electron Developer. Проект SMM Phoenix - десктопное приложение для автопостинга в социальные сети (Electron + React). Проведён архитектурный аудит, выявлены критические проблемы, которые необходимо исправить ДО реализации VK OAuth и публикации.

## ТЕКУЩЕЕ СОСТОЯНИЕ

- **Main Process**: [`main/index.js`](main/index.js) - управление lifecycle, IPC, tray, scheduler
- **Preload Script**: [`main/preload.js`](main/preload.js) - безопасный мост через contextBridge
- **Scheduler Service**: [`main/scheduler-service.js`](main/scheduler-service.js) - планирование постов
- **Converter Service**: [`main/converter-service.js`](main/converter-service.js) - конвертация файлов (mock)
- **Renderer Context**: [`renderer/src/context/AppContext.js`](renderer/src/context/AppContext.js) - state management с localStorage

## ЗАДАЧИ

### ЗАДАЧА 1: Реализовать персистентное хранение данных (SQLite)

**Создать файл**: `main/database-service.js`

**Требования**:
1. Использовать `better-sqlite3` для SQLite
2. Создать таблицы:
   - `posts` (id, title, content, status, scheduledAt, createdAt, updatedAt, attachments JSON)
   - `settings` (key, value)
   - `tokens` (platform, accessToken, refreshToken, expiresAt)
3. Реализовать методы:
   - `initialize()` - инициализация БД, создание таблиц
   - `savePost(post)` - сохранение/обновление поста
   - `getPost(id)` - получение поста по ID
   - `getAllPosts()` - получение всех постов
   - `deletePost(id)` - удаление поста
   - `getScheduledPosts()` - получение запланированных постов
   - `saveSetting(key, value)` - сохранение настройки
   - `getSetting(key)` - получение настройки
   - `saveToken(platform, tokenData)` - сохранение токена
   - `getToken(platform)` - получение токена
   - `deleteToken(platform)` - удаление токена
4. Добавить обработку ошибок с логированием
5. Создать индексы для оптимизации запросов

**Интеграция**:
- Импортировать в [`main/index.js`](main/index.js)
- Инициализировать при старте приложения
- Заменить localStorage в [`AppContext.js`](renderer/src/context/AppContext.js) на IPC вызовы к БД

---

### ЗАДАЧА 2: Добавить персистентность для scheduler

**Модифицировать файл**: `main/scheduler-service.js`

**Требования**:
1. Добавить зависимость от `database-service`
2. При инициализации загружать посты из БД:
   ```javascript
   async initialize(mainWindow, databaseService) {
     this.mainWindow = mainWindow;
     this.databaseService = databaseService;
     await this.loadPostsFromDatabase();
   }
   ```
3. Добавить метод `loadPostsFromDatabase()`:
   - Загружать все запланированные посты из БД
   - Проверять пропущенные публикации (scheduledAt < now)
   - Помечать пропущенные как 'ready' или 'published'
   - Отправлять уведомления для пропущенных постов
4. При обновлении постов сохранять в БД:
   ```javascript
   async updatePosts(posts) {
     this.posts = posts;
     for (const post of posts) {
       await this.databaseService.savePost(post);
     }
   }
   ```
5. При изменении статуса поста обновлять в БД
6. Добавить обработку ошибок при работе с БД

---

### ЗАДАЧА 3: Добавить валидацию данных на IPC уровне

**Создать файл**: `main/validation-schemas.js`

**Требования**:
1. Использовать библиотеку `joi` или `zod` (выбери одну)
2. Создать схемы валидации:
   - `postSchema` - валидация объекта поста
   - `attachmentSchema` - валидация attachment
   - `schedulerUpdateSchema` - валидация массива постов для scheduler
   - `converterPrepareSchema` - валидация параметров конвертации
3. Пример схемы (Joi):
   ```javascript
   const postSchema = Joi.object({
     id: Joi.string().required(),
     title: Joi.string().max(200).required(),
     content: Joi.string().max(10000).required(),
     status: Joi.string().valid('draft', 'scheduled', 'ready', 'published').required(),
     scheduledAt: Joi.date().iso().allow(null),
     attachments: Joi.array().items(attachmentSchema).default([]),
     createdAt: Joi.date().iso().required(),
     updatedAt: Joi.date().iso().required()
   });
   ```

**Модифицировать файл**: `main/index.js`

**Требования**:
1. Импортировать схемы валидации
2. Добавить валидацию во все IPC handlers:
   ```javascript
   ipcMain.handle('scheduler:update-posts', async (event, posts) => {
     const { error, value } = schedulerUpdateSchema.validate(posts);
     if (error) {
       log.error(`Validation error: ${error.message}`);
       return { success: false, error: error.message };
     }
     schedulerService.updatePosts(value);
     return { success: true, postsCount: value.length };
   });
   ```
3. Валидировать все входные параметры
4. Логировать ошибки валидации
5. Отклонять невалидные запросы с информативными сообщениями

---

### ЗАДАЧА 4: Добавить обработку ошибок в scheduler

**Модифицировать файл**: `main/scheduler-service.js`

**Требования**:
1. Обернуть проверку каждого поста в try-catch:
   ```javascript
   checkPosts() {
     const now = new Date();
     const readyPosts = [];

     log.info('Checking posts...');

     for (const post of this.posts) {
       try {
         // Проверяем только запланированные посты
         if (post.status !== 'scheduled') {
           continue;
         }

         // Проверяем время публикации
         if (!post.scheduledAt) {
           continue;
         }

         const scheduledTime = new Date(post.scheduledAt);

         // Если время пришло, помечаем пост как готовый
         if (scheduledTime <= now) {
           readyPosts.push(post);
           log.info(`Post ready: ${post.id}`);
         }
       } catch (error) {
         log.error(`Error checking post ${post.id}: ${error.message}`);
         // Продолжаем проверку других постов
       }
     }

     // Отправляем события для готовых постов
     for (const post of readyPosts) {
       try {
         this.notifyPostReady(post);
       } catch (error) {
         log.error(`Error notifying post ${post.id}: ${error.message}`);
       }
     }

     if (readyPosts.length === 0) {
       log.info('No posts ready');
     }
   }
   ```
2. Добавить логирование ошибок без остановки процесса
3. Добавить счётчик ошибок для мониторинга
4. Добавить метод для получения статистики ошибок

---

### ЗАДАЧА 5: Реализовать graceful shutdown

**Модифицировать файл**: `main/index.js`

**Требования**:
1. Добавить флаг shutdown:
   ```javascript
   let isShuttingDown = false;
   ```
2. Добавить метод `gracefulShutdown()`:
   ```javascript
   async gracefulShutdown() {
     if (isShuttingDown) {
       log.warn('Already shutting down');
       return;
     }

     isShuttingDown = true;
     log.info('Starting graceful shutdown...');

     try {
       // Останавливаем scheduler
       log.info('Stopping scheduler...');
       schedulerService.stop();

       // Ждём завершения активных операций (если есть)
       await new Promise(resolve => setTimeout(resolve, 1000));

       // Сохраняем состояние приложения
       if (mainWindow) {
         const bounds = mainWindow.getBounds();
         await databaseService.saveSetting('windowBounds', JSON.stringify(bounds));
         log.info('Window state saved');
       }

       // Закрываем соединение с БД
       if (databaseService) {
         await databaseService.close();
         log.info('Database connection closed');
       }

       // Удаляем tray
       if (tray) {
         tray.destroy();
         tray = null;
         log.info('Tray destroyed');
       }

       log.info('Graceful shutdown completed');
     } catch (error) {
       log.error(`Error during graceful shutdown: ${error.message}`);
     }
   }
   ```
3. Обработать событие `before-quit`:
   ```javascript
   app.on('before-quit', async (event) => {
     if (!isShuttingDown) {
       event.preventDefault();
       await gracefulShutdown();
       app.quit();
     }
   });
   ```
4. Добавить обработку SIGTERM и SIGINT:
   ```javascript
   process.on('SIGTERM', async () => {
     log.info('Received SIGTERM signal');
     await gracefulShutdown();
     process.exit(0);
   });

   process.on('SIGINT', async () => {
     log.info('Received SIGINT signal');
     await gracefulShutdown();
     process.exit(0);
   });
   ```

---

### ЗАДАЧА 6: Добавить сохранение состояния окна

**Модифицировать файл**: `main/index.js`

**Требования**:
1. При создании окна загружать сохранённое состояние:
   ```javascript
   function createWindow() {
     log.info('Создание главного окна...');

     // Загружаем сохранённые настройки окна
     const savedBounds = await databaseService.getSetting('windowBounds');
     const bounds = savedBounds ? JSON.parse(savedBounds) : { width: 1200, height: 800 };

     mainWindow = new BrowserWindow({
       width: bounds.width || 1200,
       height: bounds.height || 800,
       x: bounds.x,
       y: bounds.y,
       minWidth: 800,
       minHeight: 600,
       webPreferences: {
         nodeIntegration: false,
         contextIsolation: true,
         preload: path.join(__dirname, 'preload.js')
       }
     });

     // ... остальной код
   }
   ```
2. Сохранять состояние при изменении размера/позиции:
   ```javascript
   mainWindow.on('resize', async () => {
     const bounds = mainWindow.getBounds();
     await databaseService.saveSetting('windowBounds', JSON.stringify(bounds));
   });

   mainWindow.on('move', async () => {
     const bounds = mainWindow.getBounds();
     await databaseService.saveSetting('windowBounds', JSON.stringify(bounds));
   });
   ```
3. Добавить сохранение текущего экрана UI:
   - Создать IPC handler для сохранения текущего экрана
   - Загружать сохранённый экран при запуске

---

### ЗАДАЧА 7: Добавить rate limiting для IPC

**Создать файл**: `main/rate-limiter.js`

**Требования**:
1. Реализовать token bucket алгоритм:
   ```javascript
   class RateLimiter {
     constructor(maxRequests, windowMs) {
       this.maxRequests = maxRequests;
       this.windowMs = windowMs;
       this.requests = new Map();
     }

     check(identifier) {
       const now = Date.now();
       const windowStart = now - this.windowMs;

       // Получаем или создаём запись для идентификатора
       let entry = this.requests.get(identifier);
       if (!entry) {
         entry = { count: 0, resetTime: now + this.windowMs };
         this.requests.set(identifier, entry);
       }

       // Очищаем старые запросы
       if (now > entry.resetTime) {
         entry.count = 0;
         entry.resetTime = now + this.windowMs;
       }

       // Проверяем лимит
       if (entry.count >= this.maxRequests) {
         return { allowed: false, resetTime: entry.resetTime };
       }

       entry.count++;
       return { allowed: true, remaining: this.maxRequests - entry.count };
     }
   }
   ```

**Модифицировать файл**: `main/index.js`

**Требования**:
1. Создать экземпляр rate limiter:
   ```javascript
   const rateLimiter = new RateLimiter(100, 60000); // 100 запросов в минуту
   ```
2. Добавить проверку в IPC handlers:
   ```javascript
   ipcMain.handle('scheduler:update-posts', async (event, posts) => {
     const check = rateLimiter.check('scheduler:update-posts');
     if (!check.allowed) {
       log.warn(`Rate limit exceeded for scheduler:update-posts`);
       return { success: false, error: 'Rate limit exceeded' };
     }

     // ... остальной код
   });
   ```
3. Логировать превышение лимитов
4. Добавить заголовки с информацией о лимите в ответ

---

### ЗАДАЧА 8: Улучшить логирование

**Модифицировать файл**: `main/index.js`

**Требования**:
1. Создать безопасный логгер:
   ```javascript
   const log = {
     info: (message, data = {}) => {
       const safeData = sanitizeData(data);
       console.log(`[SMM Phoenix INFO] ${new Date().toISOString()} - ${message}`, safeData);
     },
     error: (message, data = {}) => {
       const safeData = sanitizeData(data);
       console.error(`[SMM Phoenix ERROR] ${new Date().toISOString()} - ${message}`, safeData);
     },
     warn: (message, data = {}) => {
       const safeData = sanitizeData(data);
       console.warn(`[SMM Phoenix WARN] ${new Date().toISOString()} - ${message}`, safeData);
     }
   };

   function sanitizeData(data) {
     const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken'];
     const sanitized = { ...data };

     for (const key of Object.keys(sanitized)) {
       if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
         sanitized[key] = '***REDACTED***';
       }
     }

     return sanitized;
   }
   ```
2. Применить ко всем вызовам логирования
3. Не логировать чувствительные данные (токены, пароли)
4. Маскировать токены в логах

---

## ТРЕБОВАНИЯ К КОДУ

1. **Качество кода**:
   - Чистый, читаемый код с комментариями
   - Следование принципам SOLID
   - DRY (Don't Repeat Yourself)

2. **Обработка ошибок**:
   - Все асинхронные операции в try-catch
   - Информативные сообщения об ошибках
   - Логирование ошибок

3. **Безопасность**:
   - Валидация всех входных данных
   - Не логировать чувствительные данные
   - Защита от инъекций

4. **Производительность**:
   - Оптимизация запросов к БД
   - Использование индексов
   - Минимизация блокирующих операций

5. **Тестирование**:
   - Написать unit тесты для новых функций
   - Интеграционные тесты для IPC handlers
   - Тесты для валидации

## ПОРЯДОК ВЫПОЛНЕНИЯ

1. **Шаг 1**: Создать `main/database-service.js`
2. **Шаг 2**: Модифицировать `main/scheduler-service.js` для работы с БД
3. **Шаг 3**: Создать `main/validation-schemas.js`
4. **Шаг 4**: Добавить валидацию в `main/index.js`
5. **Шаг 5**: Добавить обработку ошибок в `main/scheduler-service.js`
6. **Шаг 6**: Реализовать graceful shutdown в `main/index.js`
7. **Шаг 7**: Добавить сохранение состояния окна в `main/index.js`
8. **Шаг 8**: Создать `main/rate-limiter.js`
9. **Шаг 9**: Добавить rate limiting в `main/index.js`
10. **Шаг 10**: Улучшить логирование во всех файлах

## ПРОВЕРКА

После выполнения всех задач убедись, что:

1. ✅ БД создаётся и инициализируется корректно
2. ✅ Посты сохраняются и загружаются из БД
3. ✅ Scheduler загружает посты из БД при старте
4. ✅ Валидация работает корректно
5. ✅ Ошибки обрабатываются без остановки приложения
6. ✅ Graceful shutdown работает корректно
7. ✅ Состояние окна сохраняется и восстанавливается
8. ✅ Rate limiting работает
9. ✅ Логирование не содержит чувствительных данных
10. ✅ Приложение работает стабильно

## ЗАВИСИМОСТИ

Добавить в `package.json`:
```json
{
  "dependencies": {
    "better-sqlite3": "^9.0.0",
    "joi": "^17.11.0"
  }
}
```

## ЗАМЕЧАНИЯ

- После выполнения задач обязательно протестируй приложение
- Убедись, что все функции работают корректно
- Проверь, что нет утечек памяти
- Убедись, что приложение корректно завершается
- Проверь, что данные сохраняются между запусками
