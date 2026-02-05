/**
 * Тестовый скрипт для проверки MAX бот как publishable аккаунта
 */

const databaseService = require('./main/database-service');
const maxAuthService = require('./main/max-auth-service');

async function testMaxBotPublishable() {
  console.log('=== Тест MAX бот как publishable аккаунт ===\n');

  try {
    // Инициализируем базу данных
    await databaseService.initialize();
    console.log('✓ База данных инициализирована\n');

    // Получаем publishable аккаунты
    const publishableAccounts = await databaseService.getPublishableAccounts();
    console.log('Publishable аккаунты:', JSON.stringify(publishableAccounts, null, 2));

    // Проверяем MAX токен
    const maxToken = await databaseService.getToken('max');
    console.log('\nMAX токен из БД:', JSON.stringify(maxToken, null, 2));

    // Проверяем статус MAX бота
    const maxStatus = await maxAuthService.getStatus();
    console.log('\nСтатус MAX бота:', JSON.stringify(maxStatus, null, 2));

    // Проверяем, что MAX бот является publishable
    const maxAccount = publishableAccounts.find(acc => acc.platform === 'max');
    if (maxAccount) {
      console.log('\n✓ MAX бот найден в publishable аккаунтах');
      console.log('  - provider:', maxAccount.provider);
      console.log('  - type:', maxAccount.type);
      console.log('  - can_publish:', maxAccount.can_publish);
      console.log('  - is_active:', maxAccount.is_active);
      console.log('  - external_id:', maxAccount.external_id);
      console.log('  - userId:', maxAccount.userId);
      console.log('  - firstName:', maxAccount.firstName);

      if (maxAccount.type === 'bot' && maxAccount.can_publish && maxAccount.is_active) {
        console.log('\n✓ MAX бот настроен как publishable канал публикации');
      } else {
        console.log('\n✗ MAX бот не настроен как publishable канал публикации');
      }
    } else {
      console.log('\n✗ MAX бот не найден в publishable аккаунтах');
    }

    // Закрываем соединение с БД
    await databaseService.close();
    console.log('\n✓ Тест завершён');
  } catch (error) {
    console.error('\n✗ Ошибка при тестировании:', error.message);
    console.error(error.stack);
  }
}

testMaxBotPublishable();
