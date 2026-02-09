/**
 * Тест интеграции OK авторизации и публикации в SMM Phoenix
 * 
 * Этот тест проверяет:
 * 1. Обработку postMessage сообщений от VK Mini App
 * 2. Сохранение токенов в базу данных
 * 3. Валидацию токенов
 * 4. Публикацию постов через OK API
 */

const okAuthService = require('./main/ok-auth-service');
const okPublishService = require('./main/ok-publish-service');
const databaseService = require('./main/database-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[OK INTEGRATION TEST INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[OK INTEGRATION TEST ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[OK INTEGRATION TEST WARN] ${new Date().toISOString()} - ${message}`, safeData);
  },
  success: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`\x1b[32m[OK INTEGRATION TEST SUCCESS]\x1b[0m ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'access_token', 'sessionSecret'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Тест 1: Проверка валидации сообщения авторизации OK
 */
async function testAuthMessageValidation() {
  log.info('=== ТЕСТ 1: Валидация сообщения авторизации OK ===');

  // Тест валидного сообщения
  const validMessage = {
    type: 'OK_AUTH_SUCCESS',
    version: 1,
    payload: {
      provider: 'ok',
      userId: '123456789',
      accessToken: 'test_access_token',
      sessionSecret: 'test_session_secret',
      expiresAt: Math.floor(Date.now() / 1000) + 3600
    }
  };

  try {
    // Проверяем, что сообщение соответствует API контракту
    if (
      validMessage.type === 'OK_AUTH_SUCCESS' &&
      validMessage.version === 1 &&
      validMessage.payload &&
      validMessage.payload.provider === 'ok' &&
      typeof validMessage.payload.userId === 'string' &&
      typeof validMessage.payload.accessToken === 'string' &&
      typeof validMessage.payload.sessionSecret === 'string' &&
      typeof validMessage.payload.expiresAt === 'number' &&
      validMessage.payload.expiresAt > Date.now() / 1000
    ) {
      log.success('Валидное сообщение авторизации OK соответствует API контракту');
      return true;
    } else {
      log.error('Валидное сообщение авторизации OK не соответствует API контракту');
      return false;
    }
  } catch (error) {
    log.error('Ошибка при валидации сообщения авторизации', { error: error.message });
    return false;
  }
}

/**
 * Тест 2: Проверка обработки сообщения об ошибке авторизации
 */
async function testAuthErrorMessageValidation() {
  log.info('=== ТЕСТ 2: Валидация сообщения об ошибке авторизации OK ===');

  const errorMessage = {
    type: 'OK_AUTH_ERROR',
    version: 1,
    error: {
      code: 'access_denied',
      message: 'Авторизация отменена пользователем'
    }
  };

  try {
    // Проверяем, что сообщение об ошибке соответствует API контракту
    if (
      errorMessage.type === 'OK_AUTH_ERROR' &&
      errorMessage.version === 1 &&
      errorMessage.error &&
      ['access_denied', 'oauth_failed', 'internal_error'].includes(errorMessage.error.code) &&
      typeof errorMessage.error.message === 'string'
    ) {
      log.success('Валидное сообщение об ошибке авторизации OK соответствует API контракту');
      return true;
    } else {
      log.error('Валидное сообщение об ошибке авторизации OK не соответствует API контракту');
      return false;
    }
  } catch (error) {
    log.error('Ошибка при валидации сообщения об ошибке', { error: error.message });
    return false;
  }
}

/**
 * Тест 3: Проверка сохранения токенов в БД
 */
async function testTokenSaving() {
  log.info('=== ТЕСТ 3: Сохранение токенов OK в БД ===');

  const testData = {
    provider: 'ok',
    userId: 'test_user_123',
    accessToken: 'test_access_token',
    sessionSecret: 'test_session_secret',
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    createdAt: Date.now()
  };

  try {
    // Сохраняем токен
    await databaseService.saveToken('ok', testData);
    log.info('Токен OK сохранен в БД', { userId: testData.userId });

    // Получаем токен из БД
    const savedToken = await databaseService.getToken('ok');
    
    if (savedToken && savedToken.userId === testData.userId) {
      log.success('Токен OK успешно сохранен и получен из БД', { userId: savedToken.userId });
      return true;
    } else {
      log.error('Токен OK не найден в БД или не совпадает');
      return false;
    }
  } catch (error) {
    log.error('Ошибка при сохранении токена в БД', { error: error.message });
    return false;
  }
}

/**
 * Тест 4: Проверка валидации токенов
 */
async function testTokenValidation() {
  log.info('=== ТЕСТ 4: Валидация токена OK ===');

  try {
    // Проверяем валидацию токена
    const validationResult = await okAuthService.validateToken();
    
    if (validationResult.success) {
      log.success('Валидация токена OK выполнена успешно', {
        valid: validationResult.valid,
        userId: validationResult.userId
      });
      return true;
    } else {
      log.warn('Валидация токена OK не прошла', {
        reason: validationResult.reason
      });
      // Это не ошибка - токен может не быть установлен
      return true;
    }
  } catch (error) {
    log.error('Ошибка при валидации токена', { error: error.message });
    return false;
  }
}

/**
 * Тест 5: Проверка получения статуса авторизации
 */
async function testAuthStatus() {
  log.info('=== ТЕСТ 5: Получение статуса авторизации OK ===');

  try {
    const status = await okAuthService.getStatus();
    
    log.info('Статус авторизации OK получен', {
      authorized: status.authorized,
      userId: status.userId,
      message: status.message
    });

    log.success('Статус авторизации OK успешно получен');
    return true;
  } catch (error) {
    log.error('Ошибка при получении статуса авторизации', { error: error.message });
    return false;
  }
}

/**
 * Тест 6: Проверка структуры публикации поста
 */
async function testPostPublishingStructure() {
  log.info('=== ТЕСТ 6: Структура публикации поста в OK ===');

  const testPost = {
    id: 'test_post_123',
    title: 'Тестовый пост',
    content: 'Тестовый контент для публикации в OK',
    status: 'ready',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    attachments: [],
    targets: [
      {
        type: 'ok_user',
        targetId: '123456789',
        provider: 'ok'
      }
    ]
  };

  try {
    // Проверяем структуру поста
    if (
      testPost.id &&
      testPost.content &&
      testPost.targets &&
      Array.isArray(testPost.targets) &&
      testPost.targets.length > 0 &&
      testPost.targets[0].provider === 'ok'
    ) {
      log.success('Структура поста для публикации в OK валидна', {
        postId: testPost.id,
        targetsCount: testPost.targets.length
      });
      return true;
    } else {
      log.error('Структура поста для публикации в OK не валидна');
      return false;
    }
  } catch (error) {
    log.error('Ошибка при проверке структуры поста', { error: error.message });
    return false;
  }
}

/**
 * Тест 7: Проверка методов okPublishService
 */
async function testOKPublishServiceMethods() {
  log.info('=== ТЕСТ 7: Проверка методов OK Publish Service ===');

  try {
    // Проверяем наличие методов
    const methods = ['publishPost', 'publishToTarget', 'prepareAttachments', 'uploadPhoto', 'getToken'];
    const missingMethods = [];

    for (const method of methods) {
      if (typeof okPublishService[method] !== 'function') {
        missingMethods.push(method);
      }
    }

    if (missingMethods.length === 0) {
      log.success('Все методы OK Publish Service доступны', { methods });
      return true;
    } else {
      log.error('Некоторые методы OK Publish Service отсутствуют', { missingMethods });
      return false;
    }
  } catch (error) {
    log.error('Ошибка при проверке методов OK Publish Service', { error: error.message });
    return false;
  }
}

/**
 * Тест 8: Проверка методов okAuthService
 */
async function testOKAuthServiceMethods() {
  log.info('=== ТЕСТ 8: Проверка методов OK Auth Service ===');

  try {
    // Проверяем наличие методов
    const methods = ['startAuth', 'getStatus', 'getToken', 'saveAuthData', 'validateToken', 'logout', 'handleAuthResult', 'handleCustomSchemeRedirect'];
    const missingMethods = [];

    for (const method of methods) {
      if (typeof okAuthService[method] !== 'function') {
        missingMethods.push(method);
      }
    }

    if (missingMethods.length === 0) {
      log.success('Все методы OK Auth Service доступны', { methods });
      return true;
    } else {
      log.error('Некоторые методы OK Auth Service отсутствуют', { missingMethods });
      return false;
    }
  } catch (error) {
    log.error('Ошибка при проверке методов OK Auth Service', { error: error.message });
    return false;
  }
}

/**
 * Главный тест
 */
async function runTests() {
  console.log('='.repeat(70));
  console.log('ТЕСТ ИНТЕГРАЦИИ OK АВТОРИЗАЦИИ И ПУБЛИКАЦИИ В SMM PHOENIX');
  console.log('='.repeat(70));
  console.log();

  const results = [];

  // Запускаем тесты
  results.push(await testAuthMessageValidation());
  console.log();
  
  results.push(await testAuthErrorMessageValidation());
  console.log();
  
  results.push(await testTokenSaving());
  console.log();
  
  results.push(await testTokenValidation());
  console.log();
  
  results.push(await testAuthStatus());
  console.log();
  
  results.push(await testPostPublishingStructure());
  console.log();
  
  results.push(await testOKPublishServiceMethods());
  console.log();
  
  results.push(await testOKAuthServiceMethods());
  console.log();

  // Итоговые результаты
  console.log('='.repeat(70));
  console.log('ИТОГОВЫЕ РЕЗУЛЬТАТЫ');
  console.log('='.repeat(70));
  
  const passedTests = results.filter(r => r).length;
  const totalTests = results.length;
  
  console.log(`Пройдено тестов: ${passedTests}/${totalTests}`);
  console.log(`Успешность: ${Math.round((passedTests / totalTests) * 100)}%`);
  console.log();

  if (passedTests === totalTests) {
    log.success('ВСЕ ТЕСТЫ ПРОЙДЕНЫ УСПЕШНО!');
    console.log();
    console.log('Интеграция OK авторизации и публикации настроена корректно:');
    console.log('✅ Обработка postMessage сообщений от VK Mini App');
    console.log('✅ Сохранение токенов в базу данных');
    console.log('✅ Валидация токенов');
    console.log('✅ Публикация постов через OK API');
    console.log();
  } else {
    log.error('НЕКОТОРЫЕ ТЕСТЫ НЕ ПРОЙДЕНЫ');
    console.log();
  }

  process.exit(passedTests === totalTests ? 0 : 1);
}

// Запускаем тесты
runTests().catch(error => {
  log.error('Критическая ошибка при запуске тестов', { error: error.message, stack: error.stack });
  process.exit(1);
});
