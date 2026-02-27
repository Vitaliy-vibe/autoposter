/**
 * Logger Configuration for Main Process
 * ✅ ОПТИМИЗАЦИЯ: Централизованное управление логированием для уменьшения нагрузки
 */

// Уровни логирования
const LOG_LEVELS = {
  ERROR: 'error',
  WARN: 'warn',
  INFO: 'info',
  DEBUG: 'debug'
};

// Текущий уровень логирования
// В продакшене использовать только ERROR и WARN
const CURRENT_LOG_LEVEL = process.env.NODE_ENV === 'production' ? LOG_LEVELS.WARN : LOG_LEVELS.DEBUG;

// Приоритеты уровней (меньшее число = более высокий приоритет)
const LOG_LEVEL_PRIORITY = {
  [LOG_LEVELS.ERROR]: 0,
  [LOG_LEVELS.WARN]: 1,
  [LOG_LEVELS.INFO]: 2,
  [LOG_LEVELS.DEBUG]: 3
};

/**
 * Проверяет, нужно ли логировать сообщение
 */
function shouldLog(level) {
  return LOG_LEVEL_PRIORITY[level] <= LOG_LEVEL_PRIORITY[CURRENT_LOG_LEVEL];
}

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  if (!data || typeof data !== 'object') {
    return data;
  }

  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'sessionSecret', 'access_token', 'code'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    if (shouldLog(LOG_LEVELS.INFO)) {
      const safeData = sanitizeData(data);
      console.log(`[SMM Phoenix INFO] ${new Date().toISOString()} - ${message}`, safeData);
    }
  },
  error: (message, data = {}) => {
    if (shouldLog(LOG_LEVELS.ERROR)) {
      const safeData = sanitizeData(data);
      console.error(`[SMM Phoenix ERROR] ${new Date().toISOString()} - ${message}`, safeData);
    }
  },
  warn: (message, data = {}) => {
    if (shouldLog(LOG_LEVELS.WARN)) {
      const safeData = sanitizeData(data);
      console.warn(`[SMM Phoenix WARN] ${new Date().toISOString()} - ${message}`, safeData);
    }
  },
  debug: (message, data = {}) => {
    if (shouldLog(LOG_LEVELS.DEBUG)) {
      const safeData = sanitizeData(data);
      console.log(`[SMM Phoenix DEBUG] ${new Date().toISOString()} - ${message}`, safeData);
    }
  }
};

// Создаем специальные логгеры для разных модулей
function createModuleLogger(moduleName) {
  return {
    info: (message, data) => log.info(`[${moduleName}] ${message}`, data),
    error: (message, data) => log.error(`[${moduleName}] ${message}`, data),
    warn: (message, data) => log.warn(`[${moduleName}] ${message}`, data),
    debug: (message, data) => log.debug(`[${moduleName}] ${message}`, data)
  };
}

module.exports = {
  log,
  createModuleLogger,
  LOG_LEVELS,
  CURRENT_LOG_LEVEL
};
