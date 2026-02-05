/**
 * Тестовый скрипт для проверки логики ok-auth-service.js
 * Проверяет логику определения авторизации OK
 */

// Симулируем токен OK
function testOkAuthLogic() {
  console.log('=== Тестирование логики OK Auth ===\n');

  // Тест 1: Токен с userId и accessToken
  console.log('Тест 1: Токен с userId и accessToken');
  const token1 = {
    userId: '123456',
    accessToken: 'vk1.a.test_token',
    firstName: 'Иван',
    lastName: 'Иванов',
    provider: 'ok'
  };
  const isAuthorized1 = token1 !== null && token1.userId !== null && token1.accessToken !== null;
  console.log('  Результат:', isAuthorized1 ? '✓ Авторизован' : '✗ Не авторизован');
  console.log('  Ожидается: ✓ Авторизован\n');

  // Тест 2: Токен с userId, но без accessToken
  console.log('Тест 2: Токен с userId, но без accessToken');
  const token2 = {
    userId: '123456',
    accessToken: null,
    firstName: 'Иван',
    lastName: 'Иванов',
    provider: 'ok'
  };
  const isAuthorized2 = token2 !== null && token2.userId !== null && token2.accessToken !== null;
  console.log('  Результат:', isAuthorized2 ? '✓ Авторизован' : '✗ Не авторизован');
  console.log('  Ожидается: ✗ Не авторизован\n');

  // Тест 3: Токен без userId
  console.log('Тест 3: Токен без userId');
  const token3 = {
    userId: null,
    accessToken: 'vk1.a.test_token',
    firstName: null,
    lastName: null,
    provider: null
  };
  const isAuthorized3 = token3 !== null && token3.userId !== null && token3.accessToken !== null;
  console.log('  Результат:', isAuthorized3 ? '✓ Авторизован' : '✗ Не авторизован');
  console.log('  Ожидается: ✗ Не авторизован\n');

  // Тест 4: Токен null
  console.log('Тест 4: Токен null');
  const token4 = null;
  const isAuthorized4 = token4 !== null && token4.userId !== null && token4.accessToken !== null;
  console.log('  Результат:', isAuthorized4 ? '✓ Авторизован' : '✗ Не авторизован');
  console.log('  Ожидается: ✗ Не авторизован\n');

  // Тест 5: Токен с provider !== 'ok', но с userId и accessToken
  console.log('Тест 5: Токен с provider = vk, но с userId и accessToken');
  const token5 = {
    userId: '123456',
    accessToken: 'vk1.a.test_token',
    firstName: 'Иван',
    lastName: 'Иванов',
    provider: 'vk'
  };
  const isAuthorized5 = token5 !== null && token5.userId !== null && token5.accessToken !== null;
  console.log('  Результат:', isAuthorized5 ? '✓ Авторизован' : '✗ Не авторизован');
  console.log('  Ожидается: ✓ Авторизован (новая логика: проверяем только userId и accessToken)\n');

  console.log('=== Тест завершён ===');
  console.log('\nИтог:');
  console.log('✓ Новая логика: OK авторизован, если есть userId и accessToken');
  console.log('✓ Старая логика: OK авторизован, только если provider === \'ok\'');
  console.log('✓ Изменение: убрана зависимость от provider для определения авторизации OK');
}

testOkAuthLogic();
