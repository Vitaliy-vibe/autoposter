/**
 * Тестовый скрипт для проверки логики ok-auth-service.js
 */

const okAuthService = require('./main/ok-auth-service');
const databaseService = require('./main/database-service');

async function testOkAuth() {
  console.log('=== Тестирование OK Auth Service ===\n');

  try {
    // Инициализируем базу данных
    console.log('1. Инициализация базы данных...');
    await databaseService.initialize();
    console.log('   ✓ База данных инициализирована\n');

    // Проверяем текущий статус
    console.log('2. Проверка текущего статуса OK...');
    const status = await okAuthService.getStatus();
    console.log('   Статус:', JSON.stringify(status, null, 2));
    console.log('');

    // Проверяем авторизацию
    console.log('3. Проверка авторизации OK...');
    const isAuthorized = await okAuthService.isAuthorized();
    console.log('   Авторизован:', isAuthorized);
    console.log('');

    // Проверяем токен
    console.log('4. Проверка токена OK...');
    const token = await okAuthService.getToken();
    if (token) {
      console.log('   Токен найден:');
      console.log('   - userId:', token.userId);
      console.log('   - firstName:', token.firstName);
      console.log('   - lastName:', token.lastName);
      console.log('   - provider:', token.provider);
      console.log('   - accessToken:', token.accessToken ? '***' : 'null');
    } else {
      console.log('   Токен не найден');
    }
    console.log('');

    // Проверяем startAuth
    console.log('5. Проверка startAuth...');
    const authResult = await okAuthService.startAuth();
    console.log('   Результат:', JSON.stringify(authResult, null, 2));
    console.log('');

    console.log('=== Тест завершён ===');
  } catch (error) {
    console.error('Ошибка при тестировании:', error);
  } finally {
    await databaseService.close();
  }
}

testOkAuth();
