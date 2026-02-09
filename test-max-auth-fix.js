/**
 * Тестовый скрипт для проверки исправлений MAX авторизации
 *
 * Цель:
 * 1. Проверить логирование RAW ответа getMyInfo()
 * 2. Проверить корректность маппинга полей
 * 3. Проверить что botId обязателен
 * 4. Проверить что success невозможен без botId
 */

const maxAuthService = require('./main/max-auth-service');

async function testMaxAuth() {
  console.log('='.repeat(60));
  console.log('ТЕСТ: MAX Auth Fix Verification');
  console.log('='.repeat(60));

  // Токен для тестирования (замените на реальный)
  const testToken = process.env.MAX_BOT_TOKEN || 'YOUR_TOKEN_HERE';

  if (testToken === 'YOUR_TOKEN_HERE') {
    console.log('\n❌ ОШИБКА: Укажите токен через переменную окружения MAX_BOT_TOKEN');
    console.log('Пример: MAX_BOT_TOKEN=your_token node test-max-auth-fix.js');
    process.exit(1);
  }

  console.log('\n[1] Тест валидации токена...');
  console.log('Токен:', testToken.substring(0, 10) + '...');

  const validationResult = await maxAuthService.validateToken(testToken);

  console.log('\n[2] Результат валидации:');
  console.log('  success:', validationResult.success);
  console.log('  bot:', validationResult.bot);

  if (validationResult.success) {
    console.log('\n[3] ✅ УСПЕХ: Токен валиден');
    console.log('  botId:', validationResult.bot.id);
    console.log('  botName:', validationResult.bot.name);

    // Проверяем, что botId действительно получен
    if (!validationResult.bot.id) {
      console.log('\n❌ ОШИБКА: botId не определён, но success=true!');
      process.exit(1);
    }

    console.log('\n[4] Проверка getStatus...');
    const status = await maxAuthService.getStatus();
    console.log('  authorized:', status.authorized);
    console.log('  botId:', status.botId);
    console.log('  botName:', status.botName);

    if (status.authorized && !status.botId) {
      console.log('\n❌ ОШИБКА: authorized=true, но botId=null!');
      process.exit(1);
    }

    console.log('\n[5] Проверка getBotInfo...');
    const botInfo = await maxAuthService.getBotInfo();
    console.log('  botInfo:', botInfo);

    if (!botInfo || !botInfo.id) {
      console.log('\n❌ ОШИБКА: getBotInfo не вернул botId!');
      process.exit(1);
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ ВСЕ ТЕСТЫ ПРОЙДЕНЫ');
    console.log('='.repeat(60));
    console.log('\nОжидаемые логи:');
    console.log('  [MAX] getMyInfo RAW: {...}');
    console.log('  [MAX] validateToken: parsed { botId, botName, rawKeys }');
    console.log('  [MAX AUTH SERVICE] Токен MAX валиден');
  } else {
    console.log('\n❌ ОШИБКА валидации:', validationResult.error);
    process.exit(1);
  }
}

testMaxAuth().catch(error => {
  console.error('\n❌ КРИТИЧЕСКАЯ ОШИБКА:', error);
  process.exit(1);
});
