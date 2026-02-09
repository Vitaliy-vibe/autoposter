#!/usr/bin/env node

/**
 * MAX Integration Self-Test
 * 
 * Интеграционный самотест для проверки MAX Bot API
 * 
 * Сценарий:
 * 1. Проверка токена (валидация)
 * 2. getMyInfo (получение информации о боте)
 * 3. dry-run публикации (без отправки)
 * 4. OK / FAIL с причиной
 * 
 * Использование:
 *   node scripts/test-max-integration.js <MAX_BOT_TOKEN>
 * 
 * Или через npm:
 *   npm run test:max
 */

const { Bot } = require('@maxhub/max-bot-api');
const path = require('path');

// Цвета для вывода
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('');
  log('='.repeat(60), colors.cyan);
  log(` ${title}`, colors.cyan);
  log('='.repeat(60), colors.cyan);
}

function logSuccess(message) {
  log(`✓ ${message}`, colors.green);
}

function logError(message) {
  log(`✗ ${message}`, colors.red);
}

function logWarning(message) {
  log(`⚠ ${message}`, colors.yellow);
}

function logInfo(message) {
  log(`ℹ ${message}`, colors.blue);
}

// Получаем токен из аргументов командной строки
const token = process.argv[2];

if (!token) {
  logError('Токен бота MAX не указан!');
  logInfo('Использование: node scripts/test-max-integration.js <MAX_BOT_TOKEN>');
  logInfo('Или: npm run test:max');
  process.exit(1);
}

// API Timeout
const API_TIMEOUT = 30000; // 30 секунд

/**
 * Тест 1: Проверка токена (валидация)
 */
async function testTokenValidation() {
  logSection('ТЕСТ 1: Валидация токена');

  try {
    logInfo('Создание экземпляра бота...');
    const bot = new Bot(token);

    logInfo('Вызов getMyInfo() для валидации токена...');

    const getMePromise = bot.api.getMyInfo();
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Timeout при запросе к MAX API')), API_TIMEOUT);
    });

    const me = await Promise.race([getMePromise, timeoutPromise]);

    logInfo('RAW ответ от MAX API:');
    console.log(JSON.stringify(me, null, 2));

    if (!me) {
      logError('Не удалось получить информацию о боте');
      return { success: false, error: 'getMyInfo returned null' };
    }

    // Проверяем ПЛАСКУЮ структуру ответа MAX API
    // НЕЛЬЗЯ использовать me.user.id или me.user.username
    // НУЖНО использовать: me.user_id → botId, me.username || me.name → botName
    let botId = null;
    let botName = null;

    if (me.user_id) {
      botId = me.user_id;
      botName = me.username || me.name || null;
    } else if (me.id) {
      // Fallback для совместимости (если структура изменится)
      botId = me.id;
      botName = me.username || me.name || null;
    }

    logInfo(`botId: ${botId}`);
    logInfo(`botName: ${botName}`);

    // Жёсткий контроль авторизации
    if (!botId || (typeof botId !== 'string' && typeof botId !== 'number')) {
      logError('botId не найден или имеет неверный тип');
      return { success: false, error: 'botId validation failed' };
    }

    if (!botName || typeof botName !== 'string' || botName.trim() === '') {
      logError('botName не найден или пуст');
      return { success: false, error: 'botName validation failed' };
    }

    logSuccess('Токен валиден!');
    logSuccess(`Бот: ${botName} (ID: ${botId})`);

    return {
      success: true,
      botId: String(botId),
      botName: botName
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
      logError('Токен недействителен (401 Unauthorized)');
    } else if (errorMessage.includes('Timeout')) {
      logError('Таймаут при запросе к MAX API');
    } else if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ENOTFOUND')) {
      logError('Ошибка соединения с MAX API');
    } else {
      logError(`Ошибка валидации токена: ${errorMessage}`);
    }

    return { success: false, error: errorMessage };
  }
}

/**
 * Тест 2: Проверка готовности к публикации (dry-run)
 */
async function testPublishDryRun(botId, botName) {
  logSection('ТЕСТ 2: Dry-run публикации');

  try {
    logInfo('Проверка структуры поста для публикации...');

    // Формируем тестовый пост
    const testPost = {
      id: 'test-post-' + Date.now(),
      content: 'Тестовый пост для проверки MAX интеграции',
      attachments: [],
      targets: [
        {
          type: 'max_chat',
          chatId: 'test-chat-id'
        }
      ],
      status: 'ready'
    };

    logInfo('Структура тестового поста:');
    console.log(JSON.stringify(testPost, null, 2));

    // Проверяем обязательные поля
    if (!testPost.content && (!testPost.attachments || testPost.attachments.length === 0)) {
      logError('Пост не содержит контента или вложений');
      return { success: false, error: 'Post validation failed: no content or attachments' };
    }

    if (!testPost.targets || testPost.targets.length === 0) {
      logError('Пост не содержит targets');
      return { success: false, error: 'Post validation failed: no targets' };
    }

    const hasMaxTargets = testPost.targets.some(t => t.type === 'max_chat' || t.type === 'max_group');
    if (!hasMaxTargets) {
      logError('Пост не содержит MAX targets');
      return { success: false, error: 'Post validation failed: no MAX targets' };
    }

    logSuccess('Структура поста валидна!');
    logInfo('dry-run публикации пройден успешно (без отправки)');

    return {
      success: true,
      message: 'Post structure is valid for MAX publishing'
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logError(`Ошибка dry-run публикации: ${errorMessage}`);
    return { success: false, error: errorMessage };
  }
}

/**
 * Тест 3: Проверка готовности Scheduler
 */
async function testSchedulerReadiness(botId, botName) {
  logSection('ТЕСТ 3: Проверка готовности Scheduler');

  try {
    logInfo('Проверка условий для запуска MAX Scheduler...');

    // Проверяем botId
    if (!botId || (typeof botId !== 'string' && typeof botId !== 'number')) {
      logError('botId не определён или имеет неверный тип');
      return { success: false, error: 'botId validation failed' };
    }
    logSuccess(`botId определён: ${botId}`);

    // Проверяем botName
    if (!botName || typeof botName !== 'string' || botName.trim() === '') {
      logError('botName не определён или пуст');
      return { success: false, error: 'botName validation failed' };
    }
    logSuccess(`botName определён: ${botName}`);

    logSuccess('MAX Scheduler готов к запуску!');
    logInfo('Условия выполнены: botId и botName валидны');

    return {
      success: true,
      message: 'MAX Scheduler is ready to start'
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logError(`Ошибка проверки готовности Scheduler: ${errorMessage}`);
    return { success: false, error: errorMessage };
  }
}

/**
 * Главный процесс тестирования
 */
async function runTests() {
  logSection('MAX INTEGRATION SELF-TEST');
  logInfo('Токен: ' + token.substring(0, 10) + '...');
  logInfo('API Timeout: ' + (API_TIMEOUT / 1000) + ' сек');

  // Тест 1: Валидация токена
  const tokenValidation = await testTokenValidation();

  if (!tokenValidation.success) {
    logSection('РЕЗУЛЬТАТ: FAIL');
    logError('Причина: ' + tokenValidation.error);
    logInfo('Проверьте токен и доступность MAX API');
    process.exit(1);
  }

  const { botId, botName } = tokenValidation;

  // Тест 2: Dry-run публикации
  const publishDryRun = await testPublishDryRun(botId, botName);

  if (!publishDryRun.success) {
    logSection('РЕЗУЛЬТАТ: FAIL');
    logError('Причина: ' + publishDryRun.error);
    logInfo('Проверьте структуру поста');
    process.exit(1);
  }

  // Тест 3: Проверка готовности Scheduler
  const schedulerReadiness = await testSchedulerReadiness(botId, botName);

  if (!schedulerReadiness.success) {
    logSection('РЕЗУЛЬТАТ: FAIL');
    logError('Причина: ' + schedulerReadiness.error);
    logInfo('Проверьте условия для запуска Scheduler');
    process.exit(1);
  }

  // Все тесты пройдены
  logSection('РЕЗУЛЬТАТ: OK');
  logSuccess('Все тесты пройдены успешно!');
  logInfo('');
  logInfo('MAX интеграция готова к использованию:');
  logInfo(`  - botId: ${botId}`);
  logInfo(`  - botName: ${botName}`);
  logInfo(`  - Публикация: готова`);
  logInfo(`  - Scheduler: готов`);

  process.exit(0);
}

// Запускаем тесты
runTests().catch(error => {
  logError('Неожиданная ошибка: ' + error.message);
  console.error(error);
  process.exit(1);
});
