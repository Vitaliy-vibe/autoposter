/**
 * Rate Limiter - Реализация алгоритма Token Bucket
 * 
 * Ограничивает количество запросов за определённый период времени.
 */

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[RateLimiter INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[RateLimiter ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[RateLimiter WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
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

class RateLimiter {
  /**
   * Конструктор
   * @param {number} maxRequests - Максимальное количество запросов
   * @param {number} windowMs - Временное окно в миллисекундах
   */
  constructor(maxRequests = 100, windowMs = 60000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.requests = new Map();
    
    log.info('RateLimiter инициализирован', { maxRequests, windowMs });
  }

  /**
   * Проверка лимита запросов
   * @param {string} identifier - Идентификатор (например, имя IPC канала)
   * @returns {Object} Результат проверки { allowed, remaining, resetTime }
   */
  check(identifier) {
    const now = Date.now();
    const windowStart = now - this.windowMs;

    // Получаем или создаём запись для идентификатора
    let entry = this.requests.get(identifier);
    
    if (!entry) {
      entry = { 
        count: 0, 
        resetTime: now + this.windowMs,
        timestamps: []
      };
      this.requests.set(identifier, entry);
    }

    // Очищаем старые запросы за пределами временного окна
    entry.timestamps = entry.timestamps.filter(timestamp => timestamp > windowStart);
    entry.count = entry.timestamps.length;

    // Если время истекло, сбрасываем счётчик
    if (now > entry.resetTime) {
      entry.count = 0;
      entry.timestamps = [];
      entry.resetTime = now + this.windowMs;
    }

    // Проверяем лимит
    if (entry.count >= this.maxRequests) {
      const resetIn = Math.ceil((entry.resetTime - now) / 1000);
      log.warn(`Превышен лимит запросов для: ${identifier}`, { 
        count: entry.count, 
        maxRequests: this.maxRequests,
        resetIn: `${resetIn}s`
      });
      
      return { 
        allowed: false, 
        remaining: 0, 
        resetTime: entry.resetTime 
      };
    }

    // Добавляем текущий запрос
    entry.count++;
    entry.timestamps.push(now);

    return { 
      allowed: true, 
      remaining: this.maxRequests - entry.count,
      resetTime: entry.resetTime 
    };
  }

  /**
   * Сброс лимита для идентификатора
   * @param {string} identifier - Идентификатор
   */
  reset(identifier) {
    if (this.requests.has(identifier)) {
      this.requests.delete(identifier);
      log.info(`Лимит сброшен для: ${identifier}`);
    }
  }

  /**
   * Сброс всех лимитов
   */
  resetAll() {
    this.requests.clear();
    log.info('Все лимиты сброшены');
  }

  /**
   * Получение статистики для идентификатора
   * @param {string} identifier - Идентификатор
   * @returns {Object|null} Статистика или null если нет данных
   */
  getStats(identifier) {
    const entry = this.requests.get(identifier);
    
    if (!entry) {
      return null;
    }

    return {
      count: entry.count,
      remaining: Math.max(0, this.maxRequests - entry.count),
      resetTime: entry.resetTime,
      resetIn: Math.max(0, Math.ceil((entry.resetTime - Date.now()) / 1000))
    };
  }

  /**
   * Получение статистики для всех идентификаторов
   * @returns {Array} Массив статистики
   */
  getAllStats() {
    const stats = [];
    
    for (const [identifier, entry] of this.requests.entries()) {
      stats.push({
        identifier,
        count: entry.count,
        remaining: Math.max(0, this.maxRequests - entry.count),
        resetTime: entry.resetTime,
        resetIn: Math.max(0, Math.ceil((entry.resetTime - Date.now()) / 1000))
      });
    }
    
    return stats;
  }

  /**
   * Очистка устаревших записей
   */
  cleanup() {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    let cleaned = 0;

    for (const [identifier, entry] of this.requests.entries()) {
      // Очищаем старые запросы
      entry.timestamps = entry.timestamps.filter(timestamp => timestamp > windowStart);
      entry.count = entry.timestamps.length;

      // Если запись пуста и устарела, удаляем её
      if (entry.count === 0 && now > entry.resetTime) {
        this.requests.delete(identifier);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      log.info('Очистка устаревших записей', { cleaned });
    }
  }
}

module.exports = RateLimiter;
