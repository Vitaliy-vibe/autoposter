/**
 * Token Encryption Service - Сервис для шифрования/дешифрования токенов
 * 
 * Использует встроенный Node.js модуль crypto для AES-256-GCM шифрования
 * ВАЖНО: encryption_key должен быть в .env файле
 */

const crypto = require('crypto');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[Token Encryption] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[Token Encryption ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[Token Encryption WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'encryptionKey', 'key'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

class TokenEncryptionService {
  constructor() {
    // Используем 256-битный ключ из переменных окружения
    // Если ключ не установлен, используем дефолтный (ДЛЯ РАЗРАБОТКИ ТОЛЬКО!)
    const encryptionKey = process.env.ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef';
    
    if (process.env.NODE_ENV === 'production' && process.env.ENCRYPTION_KEY === undefined) {
      log.warn('ВНИМАНИЕ: ENCRYPTION_KEY не установлен в production! Используется дефолтный ключ.');
      log.warn('Это СЕРЬЁЗНАЯ уязвимость безопасности!');
      log.warn('Установите ENCRYPTION_KEY в .env файл для production');
    }

    // Ключ должен быть ровно 32 байта для AES-256
    if (encryptionKey.length !== 32) {
      log.error('Ошибка: ENCRYPTION_KEY должен быть 32 символа (256 бит)', { length: encryptionKey.length });
      throw new Error('Invalid encryption key length. Must be 32 characters (256 bits)');
    }

    this.key = Buffer.from(encryptionKey, 'utf8');
    this.algorithm = 'aes-256-gcm';
    this.encoding = 'hex';
    this.authTagLength = 16; // 128-bit auth tag
  }

  /**
   * Шифрование строки
   * @param {string} text - Текст для шифрования
   * @returns {string} Зашифрованная строка (iv:encryptedData:authTag)
   */
  encrypt(text) {
    try {
      if (!text) {
        return null;
      }

      // Генерируем случайный IV (initialization vector)
      const iv = crypto.randomBytes(16);
      
      // Создаём cipher
      const cipher = crypto.createCipheriv(this.algorithm, this.key, iv);
      
      // Шифруем текст
      let encrypted = cipher.update(text, 'utf8', this.encoding);
      encrypted += cipher.final(this.encoding);
      
      // Получаем auth tag для проверки целостности
      const authTag = cipher.getAuthTag();
      
      // Возвращаем IV:зашифрованные_данные:authTag (все в hex)
      return iv.toString(this.encoding) + ':' + encrypted + ':' + authTag.toString(this.encoding);
    } catch (error) {
      log.error('Ошибка при шифровании', { error: error.message });
      throw error;
    }
  }

  /**
   * Дешифрование строки
   * @param {string} encryptedText - Зашифрованная строка (iv:encryptedData:authTag)
   * @returns {string} Расшифрованная строка
   */
  decrypt(encryptedText) {
    try {
      if (!encryptedText) {
        return null;
      }

      // Парсим IV:зашифрованные_данные:authTag
      const parts = encryptedText.split(':');
      if (parts.length !== 3) {
        log.error('Неверный формат зашифрованного текста (ожидается iv:encryptedData:authTag)');
        throw new Error('Invalid encrypted text format');
      }

      const iv = Buffer.from(parts[0], this.encoding);
      const encrypted = parts[1];
      const authTag = Buffer.from(parts[2], this.encoding);

      // Проверяем размер IV
      if (iv.length !== 16) {
        log.error('Неверный размер IV');
        throw new Error('Invalid IV size');
      }

      // Создаём decipher
      const decipher = crypto.createDecipheriv(this.algorithm, this.key, iv);
      
      // Устанавливаем auth tag для проверки целостности
      decipher.setAuthTag(authTag);
      
      // Дешифруем
      let decrypted = decipher.update(encrypted, this.encoding, 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    } catch (error) {
      log.error('Ошибка при дешифровании', { error: error.message });
      throw error;
    }
  }

  /**
   * Шифрование объекта токена
   * @param {Object} tokenData - Объект с токеном
   * @returns {Object} Объект с зашифрованными полями
   */
  encryptToken(tokenData) {
    if (!tokenData) {
      return null;
    }

    const encrypted = { ...tokenData };

    // Шифруем чувствительные поля
    const sensitiveFields = ['accessToken', 'refreshToken', 'sessionSecret'];
    
    for (const field of sensitiveFields) {
      if (encrypted[field]) {
        encrypted[field] = this.encrypt(encrypted[field]);
      }
    }

    return encrypted;
  }

  /**
   * Дешифрование объекта токена
   * @param {Object} encryptedTokenData - Объект с зашифрованным токеном
   * @returns {Object} Объект с расшифрованными полями
   */
  decryptToken(encryptedTokenData) {
    if (!encryptedTokenData) {
      return null;
    }

    const decrypted = { ...encryptedTokenData };

    // Дешифруем чувствительные поля
    const sensitiveFields = ['accessToken', 'refreshToken', 'sessionSecret'];
    
    for (const field of sensitiveFields) {
      if (decrypted[field]) {
        try {
          decrypted[field] = this.decrypt(decrypted[field]);
        } catch (error) {
          log.error(`Ошибка при дешифровании поля ${field}`, { error: error.message });
          // Если дешифрование не удалось, возвращаем исходное значение
          // (может быть, это токен, сохраненный до включения шифрования)
          decrypted[field] = encryptedTokenData[field];
        }
      }
    }

    return decrypted;
  }
}

module.exports = new TokenEncryptionService();
