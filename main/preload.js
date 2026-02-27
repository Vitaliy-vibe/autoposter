const { contextBridge, ipcRenderer } = require('electron');

// Безопасное API для renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Информация о приложении
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  
  // Проверка соединения
  ping: () => ipcRenderer.invoke('app:ping'),
  
  // Конвертер файлов
  converter: {
    /**
     * Подготовка файлов для публикации
     * @param {string} postId - ID поста
     * @param {Array} attachments - Массив attachments для конвертации
     * @returns {Promise<Object>} - Результат конвертации
     */
    prepare: (postId, attachments) => 
      ipcRenderer.invoke('converter:prepare', postId, attachments),
    
    /**
     * Сброс статусов конвертации
     * @param {Array} attachments - Массив attachments для сброса
     * @returns {Promise<Object>} - Результат сброса
     */
    reset: (attachments) => 
      ipcRenderer.invoke('converter:reset', attachments)
  },
  
  // Posts API
  posts: {
    /**
     * Получение всех постов
     * @returns {Promise<Object>} - Результат с массивом постов
     */
    getAll: () =>
      ipcRenderer.invoke('posts:get-all'),
    
    /**
     * Получение поста по ID
     * @param {string} id - ID поста
     * @returns {Promise<Object>} - Результат с постом
     */
    get: (id) =>
      ipcRenderer.invoke('posts:get', id),
    
    /**
     * Сохранение поста
     * @param {Object} post - Объект поста
     * @returns {Promise<Object>} - Результат сохранения
     */
    save: (post) =>
      ipcRenderer.invoke('posts:save', post),
    
    /**
     * Удаление поста
     * @param {string} id - ID поста
     * @returns {Promise<Object>} - Результат удаления
     */
    delete: (id) =>
      ipcRenderer.invoke('posts:delete', id)
  },
  
  // Settings API
  settings: {
    /**
     * Получение настройки
     * @param {string} key - Ключ настройки
     * @returns {Promise<Object>} - Результат с значением настройки
     */
    get: (key) =>
      ipcRenderer.invoke('settings:get', key),
    
    /**
     * Сохранение настройки
     * @param {string} key - Ключ настройки
     * @param {any} value - Значение настройки
     * @returns {Promise<Object>} - Результат сохранения
     */
    save: (key, value) =>
      ipcRenderer.invoke('settings:save', key, value)
  },
  
  // Tokens API
  tokens: {
    /**
     * Получение токена для платформы
     * @param {string} platform - Название платформы (например, 'vk')
     * @returns {Promise<Object>} - Результат с токеном
     */
    get: (platform) =>
      ipcRenderer.invoke('tokens:get', platform),
    
    /**
     * Сохранение токена для платформы
     * @param {string} platform - Название платформы (например, 'vk')
     * @param {Object} tokenData - Данные токена
     * @returns {Promise<Object>} - Результат сохранения
     */
    save: (platform, tokenData) =>
      ipcRenderer.invoke('tokens:save', platform, tokenData),
    
    /**
     * Удаление токена для платформы
     * @param {string} platform - Название платформы (например, 'vk')
     * @returns {Promise<Object>} - Результат удаления
     */
    delete: (platform) =>
      ipcRenderer.invoke('tokens:delete', platform)
  },
  
  // Accounts API
  accounts: {
    /**
     * Получение всех publishable аккаунтов
     * Возвращает аккаунты с can_publish = true и is_active = true
     * @returns {Promise<Object>} - Результат с массивом аккаунтов
     */
    getPublishable: () =>
      ipcRenderer.invoke('accounts:getPublishable')
  },
  
  // Scheduler API
  scheduler: {
    /**
     * Запуск планировщика
     * @param {number} interval - Интервал проверки в миллисекундах (по умолчанию 30000)
     * @returns {Promise<Object>} - Результат запуска
     */
    start: (interval = 30000) => 
      ipcRenderer.invoke('scheduler:start', interval),
    
    /**
     * Остановка планировщика
     * @returns {Promise<Object>} - Результат остановки
     */
    stop: () => 
      ipcRenderer.invoke('scheduler:stop'),
    
    /**
     * Обновление списка постов в планировщике
     * @param {Array} posts - Массив постов
     * @returns {Promise<Object>} - Результат обновления
     */
    updatePosts: (posts) => 
      ipcRenderer.invoke('scheduler:update-posts', posts),
    
    /**
     * Получение статуса планировщика
     * @returns {Promise<Object>} - Статус планировщика
     */
    getStatus: () => 
      ipcRenderer.invoke('scheduler:status'),
    
    /**
     * Удаление запланированного поста
     * @param {string} postId - ID поста для удаления
     * @returns {Promise<Object>} - Результат удаления { success, error }
     */
    deletePost: (postId) => 
      ipcRenderer.invoke('scheduler:delete-post', postId),
    
    /**
     * Подписка на событие готовности поста
     * @param {Function} callback - Функция обратного вызова
     * @returns {Function} - Функция для отписки
     */
    onPostReady: (callback) => {
      const listener = (event, data) => callback(data);
      ipcRenderer.on('scheduler:post-ready', listener);
      return () => ipcRenderer.removeListener('scheduler:post-ready', listener);
    }
  },
  
  // Логирование (для отладки и ошибок)
  log: (level, message) => {
    // Отправляем лог в main process для централизованного логирования
    ipcRenderer.invoke('renderer:log', level, message);
  },

  // Ошибки (отправка в main process)
  reportError: (error) => {
    ipcRenderer.send('renderer:error', error);
  },
  
  // VK OAuth API
  vk: {
    /**
     * Запуск авторизации VK через OAuth 2.0 Implicit Flow (для Electron Desktop)
     * Открывает модальное окно для OAuth авторизации
     * @returns {Promise<Object>} - Результат авторизации { success, userId }
     */
    authStart: () =>
      ipcRenderer.invoke('vk:auth:start'),

    /**
     * Авторизация через токен VK Bridge (для VK Mini App)
     * @param {string} accessToken - Токен доступа от VK Bridge
     * @param {number} userId - ID пользователя от VK Bridge
     * @returns {Promise<Object>} - Результат авторизации { success, userId, firstName, lastName }
     */
    authWithToken: (accessToken, userId) =>
      ipcRenderer.invoke('vk:auth:withToken', accessToken, userId),

    /**
     * Получение статуса авторизации VK
     * Проверяет наличие и валидность токена
     * @returns {Promise<Object>} - Статус авторизации { authorized, userId, firstName, lastName, error }
     */
    getStatus: () =>
      ipcRenderer.invoke('vk:auth:status'),

    /**
     * Выход из VK (удаление токена)
     * @returns {Promise<Object>} - Результат выхода { success }
     */
    logout: () =>
      ipcRenderer.invoke('vk:auth:logout'),

    /**
     * Получение групп пользователя VK
     * Возвращает группы, где пользователь является админом, редактором или модератором
     * @returns {Promise<Object>} - Результат с группами { success, groups, error }
     */
    getGroups: () =>
      ipcRenderer.invoke('vk:groups:get'),

    /**
     * Публикация поста в VK
     * Публикует пост во все указанные targets (личная страница и/или группы)
     * @param {string} postId - ID поста для публикации
     * @param {Object} postData - Данные поста для публикации
     * @returns {Promise<Object>} - Результат публикации { success, results, error }
     */
    publish: (postId, postData) =>
      ipcRenderer.invoke('vk:publish', postId, postData)
  },

  // Telegram Bot API
  telegram: {
    /**
     * Установка токена бота Telegram
     * @param {string} token - Токен бота от @BotFather
     * @returns {Promise<Object>} - Результат установки { success, botId, botName }
     */
    setToken: (token) =>
      ipcRenderer.invoke('telegram:auth:set-token', token),
    
    /**
     * Получение статуса авторизации Telegram
     * Проверяет наличие и валидность токена бота
     * @returns {Promise<Object>} - Статус авторизации { authorized, botId, botName, error }
     */
    getStatus: () =>
      ipcRenderer.invoke('telegram:auth:status'),
    
    /**
     * Выход из Telegram (удаление токена)
     * @returns {Promise<Object>} - Результат выхода { success }
     */
    logout: () =>
      ipcRenderer.invoke('telegram:auth:logout'),

    /**
     * Получение чатов (каналов и групп) где бот является администратором
     * @returns {Promise<Object>} - Результат с чатами { success, chats, error }
     */
    getChats: () =>
      ipcRenderer.invoke('telegram:chats:get'),

    /**
     * Получение информации о чате по ID
     * @param {number|string} chatId - ID чата
     * @returns {Promise<Object>} - Результат с информацией о чате { success, chat, error }
     */
    getChatById: (chatId) =>
      ipcRenderer.invoke('telegram:chats:getById', chatId),

    /**
     * Публикация поста в Telegram
     * Публикует пост во все указанные targets (каналы и/или группы)
     * @param {string} postId - ID поста для публикации
     * @param {Object} postData - Данные поста для публикации
     * @returns {Promise<Object>} - Результат публикации { success, results, error }
     */
    publish: (postId, postData) =>
      ipcRenderer.invoke('telegram:publish', postId, postData)
  },

  // OK OAuth API (через VK ID)
  ok: {
    /**
     * Запуск авторизации OK через VK ID
     * Открывает модальное окно для OAuth авторизации
     * @returns {Promise<Object>} - Результат авторизации { success, userId }
     */
    authStart: () =>
      ipcRenderer.invoke('ok:auth:start'),
    
    /**
     * Получение статуса авторизации OK
     * Проверяет наличие и валидность токена
     * @returns {Promise<Object>} - Статус авторизации { authorized, userId, firstName, lastName, error }
     */
    getStatus: () =>
      ipcRenderer.invoke('ok:auth:status'),
    
    /**
     * Выход из OK (удаление токена)
     * @returns {Promise<Object>} - Результат выхода { success }
     */
    logout: () =>
      ipcRenderer.invoke('ok:auth:logout'),
    
    /**
     * Получение групп пользователя OK
     * Возвращает группы, где пользователь имеет права публикации
     * @returns {Promise<Object>} - Результат с группами { success, groups, error }
     */
    getGroups: () =>
      ipcRenderer.invoke('ok:groups:get'),
    
    /**
     * Публикация поста в OK
     * Публикует пост во все указанные targets (личная страница и/или группы)
     * @param {string} postId - ID поста для публикации
     * @param {Object} postData - Данные поста для публикации
     * @returns {Promise<Object>} - Результат публикации { success, results, error }
     */
    publish: (postId, postData) =>
      ipcRenderer.invoke('ok:publish', postId, postData),
    
    /**
     * Подписка на событие успешной авторизации OK
     * @param {Function} callback - Функция обратного вызова
     * @returns {Function} - Функция для отписки
     */
    onAuthSuccess: (callback) => {
      const listener = (event, data) => callback(data);
      ipcRenderer.on('ok-auth-success', listener);
      return () => ipcRenderer.removeListener('ok-auth-success', listener);
    },
    
    /**
     * Подписка на событие ошибки авторизации OK
     * @param {Function} callback - Функция обратного вызова
     * @returns {Function} - Функция для отписки
     */
    onAuthError: (callback) => {
      const listener = (event, data) => callback(data);
      ipcRenderer.on('ok-auth-error', listener);
      return () => ipcRenderer.removeListener('ok-auth-error', listener);
    }
  },

  // OK Widget OAuth API (через VK ID Widget - новый подход)
  okWidget: {
    /**
     * Запуск авторизации OK через VK ID Widget
     * Открывает модальное окно с встроенным виджетом VK ID
     * @returns {Promise<Object>} - Результат авторизации { success, userId, firstName, lastName }
     */
    authStart: () =>
      ipcRenderer.invoke('ok-widget-auth-start'),

    /**
     * Получение статуса авторизации OK через VK ID Widget
     * Проверяет наличие и валидность токена
     * @returns {Promise<Object>} - Статус авторизации { authorized, userId, firstName, lastName, error }
     */
    getStatus: () =>
      ipcRenderer.invoke('ok-widget-auth-status'),

    /**
     * Выход из OK через VK ID Widget (удаление токена)
     * @returns {Promise<Object>} - Результат выхода { success }
     */
    logout: () =>
      ipcRenderer.invoke('ok-widget-auth-logout'),

    /**
     * Подписка на событие успешной авторизации OK через VK ID Widget
     * @param {Function} callback - Функция обратного вызова
     * @returns {Function} - Функция для отписки
     */
    onAuthSuccess: (callback) => {
      const listener = (event, data) => callback(data);
      ipcRenderer.on('ok-auth-success', listener);
      return () => ipcRenderer.removeListener('ok-auth-success', listener);
    },

    /**
     * Подписка на событие ошибки авторизации OK через VK ID Widget
     * @param {Function} callback - Функция обратного вызова
     * @returns {Function} - Функция для отписки
     */
    onAuthError: (callback) => {
      const listener = (event, data) => callback(data);
      ipcRenderer.on('ok-auth-error', listener);
      return () => ipcRenderer.removeListener('ok-auth-error', listener);
    }
  },

  // MAX Bot API
  max: {
    /**
     * Сохранение токена бота MAX
     * @param {string} token - Токен бота из платформы MAX для партнёров
     * @param {string} botName - Имя бота (опционально)
     * @returns {Promise<Object>} - Результат сохранения { success, botId, botName }
     */
    saveToken: (token, botName) =>
      ipcRenderer.invoke('max:saveToken', token, botName),
    
    /**
     * Получение статуса авторизации MAX бота
     * Проверяет наличие и валидность токена бота
     * @returns {Promise<Object>} - Статус авторизации { authorized, botId, botName, error }
     */
    getStatus: () =>
      ipcRenderer.invoke('max:getStatus'),

    /**
     * Получение списка чатов MAX
     * Возвращает список чатов, доступных боту
     * @returns {Promise<Object>} - Список чатов { success, chats, error }
     */
    getChats: () =>
      ipcRenderer.invoke('max:getChats'),

    /**
     * Выход из MAX бота (удаление токена)
     * @returns {Promise<Object>} - Результат выхода { success }
     */
    logout: () =>
      ipcRenderer.invoke('max:logout'),
    
    /**
     * Публикация поста через MAX бота
     * Публикует пост во все указанные targets (чаты и/или группы)
     * @param {string} postId - ID поста для публикации
     * @param {Object} postData - Данные поста для публикации
     * @returns {Promise<Object>} - Результат публикации { success, results, error }
     */
    publish: (postId, postData) =>
      ipcRenderer.invoke('max:publish', postId, postData),

    /**
     * Получение информации о чате
     * Возвращает детальную информацию о конкретном чате
     * @param {string} chatId - ID чата
     * @returns {Promise<Object>} - Результат с информацией о чате { success, chatInfo, error }
     */
    getChatInfo: (chatId) =>
      ipcRenderer.invoke('max:getChatInfo', chatId),
    
    /**
     * Получение списка сервисов
     * Возвращает сервисы и связанные чаты
     * @returns {Promise<Object>} - Результат с сервисами { success, services, error }
     */
    getServices: () =>
      ipcRenderer.invoke('max:getServices'),
    
    /**
     * Валидация chat ID
     * Проверяет, доступен ли чат для публикации
     * @param {string} chatId - ID чата для проверки
     * @returns {Promise<Object>} - Результат валидации { success, valid, error }
     */
    validateChatId: (chatId) =>
      ipcRenderer.invoke('max:validateChatId', chatId),

    /**
     * Подключение MAX Provider
     * Запускает Long Polling для получения входящих сообщений
     * @returns {Promise<Object>} - Результат подключения { success, botId, botName }
     */
    providerConnect: () =>
      ipcRenderer.invoke('max:provider:connect'),

    /**
     * Отключение MAX Provider
     * Останавливает Long Polling
     * @returns {Promise<Object>} - Результат отключения { success }
     */
    providerDisconnect: () =>
      ipcRenderer.invoke('max:provider:disconnect'),

    /**
     * Отправка сообщения через MAX Provider
     * @param {string} chatId - ID чата
     * @param {Object} payload - Payload сообщения
     * @returns {Promise<Object>} - Результат отправки { success, messageId }
     */
    providerSendMessage: (chatId, payload) =>
      ipcRenderer.invoke('max:provider:sendMessage', chatId, payload),

    /**
     * Получение статуса MAX Provider
     * @returns {Promise<Object>} - Статус провайдера { success, status }
     */
    providerGetStatus: () =>
      ipcRenderer.invoke('max:provider:getStatus'),

    /**
     * Подписка на входящие сообщения MAX Provider
     * @param {Function} callback - Функция обратного вызова
     * @returns {Function} - Функция для отписки
     */
    providerOnMessage: (callback) => {
      const listener = (event, message) => callback(message);
      ipcRenderer.on('max:provider:message', listener);
      return () => ipcRenderer.removeListener('max:provider:message', listener);
    }
  },
  
  // Media Inspector API + Media Picker API (объединено)
  media: {
    /**
     * Инспекция медиафайла (автоматическое определение типа)
     * @param {string} filePath - Путь к файлу
     * @returns {Promise<Object>} - Результат с метаданными { success, meta }
     */
    inspect: (filePath) =>
      ipcRenderer.invoke('media:inspect', filePath),

    /**
     * Инспекция нескольких медиафайлов
     * @param {string[]} filePaths - Массив путей к файлам
     * @returns {Promise<Object>} - Результат с массивом метаданных { success, metas }
     */
    inspectMultiple: (filePaths) =>
      ipcRenderer.invoke('media:inspect-multiple', filePaths),

    /**
     * Инспекция изображения
     * @param {string} filePath - Путь к файлу
     * @returns {Promise<Object>} - Результат с метаданными { success, meta }
     */
    inspectImage: (filePath) =>
      ipcRenderer.invoke('media:inspect-image', filePath),

    /**
     * Инспекция видео
     * @param {string} filePath - Путь к файлу
     * @returns {Promise<Object>} - Результат с метаданными { success, meta }
     */
    inspectVideo: (filePath) =>
      ipcRenderer.invoke('media:inspect-video', filePath),

    /**
     * Выбор медиафайла (изображение или видео)
     * @returns {Promise<string|null>} - Путь к выбранному файлу или null
     */
    pick: () =>
      ipcRenderer.invoke('media:pick'),

    /**
     * Выбор нескольких медиафайлов (изображения и видео)
     * @returns {Promise<Object>} - Результат выбора { canceled, filePaths }
     */
    pickMultiple: () =>
      ipcRenderer.invoke('media:pickMultiple')
  },

  // Dialog API для выбора файлов
  dialog: {
    /**
     * Выбор файлов через диалог
     * @param {Object} options - Опции диалога
     * @returns {Promise<Object>} - Результат выбора { canceled, filePaths }
     */
    selectFiles: (options) =>
      ipcRenderer.invoke('dialog:select-files', options)
  },

  // Media Store API
  mediaStore: {
    /**
     * Добавить медиафайл в store
     * @param {string} sourcePath - Путь к исходному файлу
     * @returns {Promise<Object>} - Результат с медиафайлом { success, media }
     */
    add: (sourcePath) =>
      ipcRenderer.invoke('media-store:add', sourcePath),
    
    /**
     * Добавить несколько медиафайлов в store
     * @param {string[]} sourcePaths - Массив путей к исходным файлам
     * @returns {Promise<Object>} - Результат с массивом медиафайлов { success, media }
     */
    addMultiple: (sourcePaths) =>
      ipcRenderer.invoke('media-store:add-multiple', sourcePaths),
    
    /**
     * Получить медиафайл по ID
     * @param {string} id - ID медиафайла
     * @returns {Promise<Object>} - Результат с медиафайлом { success, media }
     */
    get: (id) =>
      ipcRenderer.invoke('media-store:get', id),
    
    /**
     * Получить все медиафайлы
     * @returns {Promise<Object>} - Результат с массивом медиафайлов { success, media }
     */
    getAll: () =>
      ipcRenderer.invoke('media-store:get-all'),
    
    /**
     * Удалить медиафайл из store
     * @param {string} id - ID медиафайла
     * @returns {Promise<Object>} - Результат удаления { success }
     */
    delete: (id) =>
      ipcRenderer.invoke('media-store:delete', id),
    
    /**
     * Очистить неиспользуемые медиафайлы
     * @param {string[]} usedIds - Массив ID используемых медиафайлов
     * @returns {Promise<Object>} - Результат очистки { success, deletedCount }
     */
    cleanup: (usedIds) =>
      ipcRenderer.invoke('media-store:cleanup', usedIds),
    
    /**
     * Получить статистику media store
     * @returns {Promise<Object>} - Результат со статистикой { success, stats }
     */
    getStats: () =>
      ipcRenderer.invoke('media-store:stats')
  }
});

console.log('[Preload] Preload script loaded');
