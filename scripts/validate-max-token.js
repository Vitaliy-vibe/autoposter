#!/usr/bin/env node

/**
 * Node-скрипт для валидации токена MAX Bot API
 * Используется для быстрой диагностики вне Electron
 * 
 * Использование:
 *   MAX_BOT_TOKEN=ваш_токен node scripts/validate-max-token.js
 * 
 * Или через .env файл:
 *   node scripts/validate-max-token.js
 */

const { Bot } = require('@maxhub/max-bot-api');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[MAX TOKEN VALIDATOR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[MAX TOKEN VALIDATOR] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Получение токена из переменной окружения
 */
function getToken() {
  const token = process.env.MAX_BOT_TOKEN;
  
  if (!token) {
    log.error('Токен не указан');
    console.error('\nИспользование:');
    console.error('  MAX_BOT_TOKEN=ваш_токен node scripts/validate-max-token.js');
    console.error('\nИли создайте .env файл с переменной MAX_BOT_TOKEN');
    process.exit(1);
  }

  return token.trim();
}

/**
 * Валидация токена
 */
async function validateToken(token) {
  log.info('Начало валидации токена...');

  try {
    // Создаём экземпляр бота
    const bot = new Bot(token);
    
    console.log('[MAX] validateToken: calling getMyInfo()');
    
    // Используем Promise с таймаутом
    const getMyInfoPromise = bot.api.getMyInfo();
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Timeout при запросе к MAX API')), 30000);
    });

    const me = await Promise.race([getMyInfoPromise, timeoutPromise]);

    console.log('[MAX] validateToken: success', me);

    // Проверяем результат
    if (!me || !me.user_id) {
      log.error('Не удалось получить информацию о боте');
      return {
        success: false,
        error: 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.'
      };
    }

    log.info('✅ Токен валиден!', {
      botId: me.user_id,
      botName: me.name,
      username: me.username,
      isBot: me.is_bot
    });

    return {
      success: true,
      bot: {
        id: me.user_id,
        name: me.name,
        username: me.username,
        isBot: me.is_bot,
        description: me.description,
        avatarUrl: me.avatar_url
      }
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    // Определяем тип ошибки
    if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
      log.error('❌ Токен недействителен', { error: errorMessage });
      return { success: false, error: 'Неверный токен авторизации' };
    }
    
    if (errorMessage.includes('Timeout')) {
      log.error('❌ Таймаут при запросе к MAX API', { error: errorMessage });
      return { success: false, error: 'Превышено время ожидания ответа от MAX API' };
    }
    
    if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ENOTFOUND')) {
      log.error('❌ Ошибка соединения с MAX API', { error: errorMessage });
      return { success: false, error: 'Не удалось соединиться с MAX API. Проверьте подключение к интернету.' };
    }

    log.error('❌ Неизвестная ошибка', { error: errorMessage });
    return { success: false, error: `Ошибка валидации токена: ${errorMessage}` };
  }
}

/**
 * Главная функция
 */
async function main() {
  console.log('\n========================================');
  console.log('  MAX Bot Token Validator');
  console.log('========================================\n');

  const token = getToken();
  
  // Маскируем токен для логов
  const maskedToken = token.length > 8 
    ? `${token.substring(0, 4)}...${token.substring(token.length - 4)}`
    : '***';
  
  log.info('Проверка токена', { token: maskedToken });

  const result = await validateToken(token);

  console.log('\n========================================');
  console.log('  Результат валидации');
  console.log('========================================\n');

  if (result.success) {
    console.log('✅ Статус: УСПЕХ\n');
    console.log('Информация о боте:');
    console.log(`  ID:          ${result.bot.id}`);
    console.log(`  Имя:         ${result.bot.name}`);
    console.log(`  Username:     ${result.bot.username || '—'}`);
    console.log(`  Тип:         ${result.bot.isBot ? 'Бот' : 'Пользователь'}`);
    if (result.bot.description) {
      console.log(`  Описание:    ${result.bot.description}`);
    }
    if (result.bot.avatarUrl) {
      console.log(`  Аватар:       ${result.bot.avatarUrl}`);
    }
    console.log('\nТокен корректен и готов к использованию.');
    process.exit(0);
  } else {
    console.log('❌ Статус: ОШИБКА\n');
    console.log(`Ошибка: ${result.error}`);
    console.log('\nВозможные причины:');
    console.log('  1. Неверный токен');
    console.log('  2. Токен был отозван');
    console.log('  3. Проблемы с подключением к интернету');
    console.log('  4. MAX API недоступен');
    console.log('\nПолучите новый токен через PrimeBot: https://max.ru/primebot');
    process.exit(1);
  }
}

// Запуск
if (require.main === module) {
  main().catch((error) => {
    console.error('\n❌ Критическая ошибка:', error);
    process.exit(1);
  });
}

module.exports = { validateToken };
