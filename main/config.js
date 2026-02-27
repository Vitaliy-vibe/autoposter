/**
 * Единый конфигурационный модуль SMM Phoenix
 * 
 * Централизованное управление всеми настройками приложения
 * Переменные окружения загружаются из .env файла
 */

require('dotenv').config();

const path = require('path');

module.exports = {
  // ============================================
  // ОБЩИЕ НАСТРОЙКИ ПРИЛОЖЕНИЯ
  // ============================================
  
  app: {
    name: 'SMM Phoenix',
    version: '0.1.0',
    description: 'Десктопное приложение для автопостинга в социальные сети',
    author: 'SMM Phoenix Team',
    license: 'MIT'
  },

  // ============================================
  // СЕРВЕР И ОКРУЖЕНИЕ
  // ============================================
  
  server: {
    port: parseInt(process.env.PORT, 10) || 3001,
    nodeEnv: process.env.NODE_ENV || 'development',
    isDevelopment: process.env.NODE_ENV !== 'production'
  },

  // ============================================
  // CORS
  // ============================================
  
  cors: {
    allowedOrigins: process.env.ALLOWED_ORIGINS 
      ? process.env.ALLOWED_ORIGINS.split(',') 
      : ['https://vk.com', 'https://*.vk.com']
  },

  // ============================================
  // VK (ВКонтакте)
  // ============================================
  
  vk: {
    // OAuth параметры
    clientId: process.env.VK_CLIENT_ID || '',
    clientSecret: process.env.VK_CLIENT_SECRET || '',
    
    // Redirect URI для OAuth (кастомная схема)
    redirectUri: 'smmphoenix://auth',
    
    // URL авторизации VK ID
    authUrl: 'https://id.vk.com/authorize',
    
    // Запрашиваемые разрешения
    scope: 'email,offline',
    
    // Тип отображения страницы авторизации
    display: 'page',
    
    // Тип ответа (токен)
    responseType: 'token',
    
    // Версия VK API
    apiVersion: '5.131',
    
    // Access token (для серверных запросов)
    accessToken: process.env.VK_ACCESS_TOKEN || null,
    
    // User ID (из .env)
    userId: process.env.VK_USER_ID || null,
    
    // Group ID (из .env, с минусом для групп)
    groupId: process.env.VK_GROUP_ID || null,
    
    // VK ID приложение (для виджета)
    vkIdAppId: process.env.VK_ID_APP_ID || null,
    
    // VK ID Client Secret (для backend)
    vkIdClientSecret: process.env.VK_ID_CLIENT_SECRET || null,
    
    // VK ID Redirect URI
    vkIdRedirectUri: process.env.VK_ID_REDIRECT_URI || 'https://crazytravelagent.ru/api/auth/vkid/callback',
    
    // VK Mini App ID
    miniAppId: '512005050968',
    
    // API endpoints
    apiBaseUrl: 'https://api.vk.com/method',
    
    // Таймаут запросов (мс)
    timeout: 30000
  },

  // ============================================
  // OK (Одноклассники)
  // ============================================
  
  ok: {
    // OAuth параметры
    appId: process.env.OK_APP_ID || '512005050968',
    publicKey: process.env.OK_PUBLIC_KEY || 'CJFDBCOGDIHBABABA',
    secretKey: process.env.OK_SECRET_KEY || '',
    
    // Redirect URI
    redirectUri: process.env.OK_REDIRECT_URI || 'http://localhost:3001/api/auth/ok/callback',
    
    // API endpoints
    apiBaseUrl: 'https://apiok.ru',
    fapiBaseUrl: 'https://fapi.ok.ru',
    
    // Запрашиваемые разрешения
    scope: 'VALUABLE_ACCESS',
    
    // Таймаут запросов (мс)
    timeout: 30000
  },

  // ============================================
  // TELEGRAM
  // ============================================
  
  telegram: {
    // Bot API параметры
    apiBaseUrl: 'https://api.telegram.org/bot',
    
    // Таймаут запросов (мс)
    timeout: 30000,
    
    // Максимальное количество попыток
    maxRetries: 3,
    
    // Задержка между попытками (мс)
    retryDelay: 1000
  },

  // ============================================
  // MAX (MAX Messenger)
  // ============================================
  
  max: {
    // Bot API параметры
    apiBaseUrl: 'https://platform-api.max.ru',
    
    // Таймаут запросов (мс)
    timeout: 30000,
    
    // Максимальное количество попыток
    maxRetries: 3,
    
    // Задержка между попытками (мс)
    retryDelay: 1000,
    
    // Rate limiting (запросов в секунду)
    rateLimit: 30
  },

  // ============================================
  // БЕЗОПАСНОСТЬ
  // ============================================
  
  security: {
    // Ключ шифрования токенов (256-бит = 32 символа)
    encryptionKey: process.env.ENCRYPTION_KEY || '',
    
    // Алгоритм шифрования
    encryptionAlgorithm: 'aes-256-gcm',
    
    // Длина IV (вектора инициализации)
    encryptionIvLength: 16,
    
    // Длина salt
    encryptionSaltLength: 16,
    
    // Rate limiting (запросов в минуту)
    rateLimit: 100,
    rateLimitWindow: 60000 // 60 секунд
  },

  // ============================================
  // БАЗА ДАННЫХ (SQLite)
  // ============================================
  
  database: {
    // Имя файла БД
    filename: 'smm-phoenix.db',
    
    // Путь к БД (будет установлен при инициализации)
    path: null,
    
    // Опции подключения
    options: {
      verbose: console.log
    }
  },

  // ============================================
  // ЛОГИРОВАНИЕ
  // ============================================
  
  logging: {
    // Уровень логирования (error, warn, info, debug)
    level: process.env.LOG_LEVEL || 'info',
    
    // Формат логов (json, simple, detailed)
    format: 'detailed',
    
    // Путь к файлу логов (опционально)
    filePath: null,
    
    // Маскирование чувствительных данных
    maskSensitiveData: true,
    
    // Чувствительные ключи для маскирования
    sensitiveKeys: ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'access_token', 'client_secret']
  },

  // ============================================
  // ПЛАНИРОВЩИК (Scheduler)
  // ============================================
  
  scheduler: {
    // Интервал проверки по умолчанию (мс)
    defaultInterval: 60000, // 1 минута
    
    // Минимальный интервал (мс)
    minInterval: 30000, // 30 секунд
    
    // Максимальный интервал (мс)
    maxInterval: 3600000, // 1 час
    
    // Максимальное количество одновременных задач
    maxConcurrentTasks: 3,
    
    // Таймаут выполнения задачи (мс)
    taskTimeout: 300000, // 5 минут
    
    // Количество попыток при ошибке
    maxRetries: 3,
    
    // Задержка между попытками (мс)
    retryDelay: 5000
  },

  // ============================================
  // МЕДИА
  // ============================================
  
  media: {
    // Директория для хранения медиа (будет установлена при инициализации)
    storagePath: null,
    
    // Максимальный размер файла (байты)
    maxFileSize: 100 * 1024 * 1024, // 100 MB
    
    // Разрешённые типы файлов
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'video/quicktime'],
    
    // Расширения файлов
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.gif', '.mp4', '.mov'],
    
    // Настройки конвертации видео
    videoConversion: {
      // Максимальное разрешение
      maxWidth: 1920,
      maxHeight: 1080,
      
      // Битрейт (kbps)
      videoBitrate: 2500,
      audioBitrate: 128,
      
      // Формат
      format: 'mp4',
      
      // Кодек
      videoCodec: 'libx264',
      audioCodec: 'aac'
    },
    
    // Настройки конвертации изображений
    imageConversion: {
      // Максимальное разрешение
      maxWidth: 1920,
      maxHeight: 1080,
      
      // Качество (0-100)
      quality: 85,
      
      // Формат
      format: 'jpeg'
    }
  },

  // ============================================
  // UI (Интерфейс)
  // ============================================
  
  ui: {
    // Тема по умолчанию (light, dark, auto)
    theme: 'light',
    
    // Язык по умолчанию (ru, en)
    language: 'ru',
    
    // Автоматический запуск с системой
    autoStart: false,
    
    // Сворачивание в трей
    minimizeToTray: true,
    
    // Показывать уведомления
    showNotifications: true,
    
    // Размеры окна по умолчанию
    window: {
      width: 1200,
      height: 800,
      minWidth: 800,
      minHeight: 600
    }
  },

  // ============================================
  // ПУТИ (будут установлены при инициализации)
  // ============================================
  
  paths: {
    // Корневая директория приложения
    appRoot: null,
    
    // Директория данных пользователя
    userData: null,
    
    // Директория логов
    logs: null,
    
    // Директория медиа
    media: null,
    
    // Директория БД
    database: null
  },

  // ============================================
  // МЕТОДЫ
  // ============================================
  
  /**
   * Инициализация путей
   * @param {Object} app - Electron app объект
   */
  initializePaths(app) {
    const { app: electronApp } = require('electron');
    
    this.paths.appRoot = __dirname;
    this.paths.userData = electronApp.getPath('userData');
    this.paths.logs = path.join(this.paths.userData, 'logs');
    this.paths.media = path.join(this.paths.userData, 'media');
    this.paths.database = path.join(this.paths.userData, 'database');
    
    // Обновляем пути в соответствующих секциях
    this.database.path = path.join(this.paths.database, this.database.filename);
    this.media.storagePath = this.paths.media;
    
    return this.paths;
  },

  /**
   * Валидация конфигурации
   * @returns {Object} Результат валидации
   */
  validate() {
    const errors = [];
    const warnings = [];

    // Проверка обязательных полей
    if (!this.security.encryptionKey) {
      errors.push('ENCRYPTION_KEY не установлен в .env');
    }

    // Проверка длин ключей
    if (this.security.encryptionKey && this.security.encryptionKey.length < 32) {
      warnings.push('ENCRYPTION_KEY должен быть не менее 32 символов');
    }

    // Проверка VK
    if (!this.vk.clientId) {
      warnings.push('VK_CLIENT_ID не установлен');
    }

    // Проверка OK
    if (!this.ok.secretKey) {
      warnings.push('OK_SECRET_KEY не установлен');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  },

  /**
   * Получение конфигурации для платформы
   * @param {string} platform - Название платформы (vk, ok, telegram, max)
   * @returns {Object} Конфигурация платформы
   */
  getPlatformConfig(platform) {
    return this[platform] || null;
  },

  /**
   * Проверка, является ли окружение development
   * @returns {boolean}
   */
  isDevelopment() {
    return this.server.isDevelopment;
  },

  /**
   * Проверка, является ли окружение production
   * @returns {boolean}
   */
  isProduction() {
    return !this.server.isDevelopment;
  }
};
