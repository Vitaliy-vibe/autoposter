#!/usr/bin/env node

/**
 * Standalone скрипт для проверки MAX Bot API токена вне Electron
 *
 * MAX getMyInfo() ПЛАСКАЯ структура ответа:
 * {
 *   "user_id": 177376216,
 *   "username": "crazyautoposts",
 *   "name": "MAX Бот",
 *   "is_bot": true
 * }
 *
 * НЕЛЬЗЯ использовать me.user.id или me.user.username
 * НУЖНО использовать: me.user_id → botId, me.username || me.name → botName
 *
 * Использование:
 *   node scripts/debug-max-token.js
 *
 * Переменные окружения:
 *   MAX_BOT_TOKEN - токен бота MAX
 */

const { Bot } = require('@maxhub/max-bot-api');

async function main() {
  const token = process.env.MAX_BOT_TOKEN;

  if (!token) {
    console.error('❌ ОШИБКА: Переменная окружения MAX_BOT_TOKEN не задана');
    console.error('');
    console.error('Использование:');
    console.error('  MAX_BOT_TOKEN="your_token_here" node scripts/debug-max-token.js');
    console.error('');
    console.error('Или установите переменную окружения:');
    console.error('  export MAX_BOT_TOKEN="your_token_here"');
    console.error('  node scripts/debug-max-token.js');
    process.exit(1);
  }

  console.log('='.repeat(60));
  console.log('🔍 DEBUG: Проверка MAX Bot API токена');
  console.log('='.repeat(60));
  console.log('');
  console.log(`Токен: ${token.substring(0, 10)}...${token.substring(Math.max(0, token.length - 5))}`);
  console.log('');

  try {
    console.log('📡 Создание экземпляра Bot...');
    const bot = new Bot(token);
    console.log('✅ Экземпляр Bot создан');
    console.log('');

    console.log('📡 Вызов bot.api.getMyInfo()...');
    const me = await bot.api.getMyInfo();
    console.log('✅ Ответ получен');
    console.log('');

    console.log('='.repeat(60));
    console.log('📋 RAW ОТВЕТ getMyInfo():');
    console.log('='.repeat(60));
    console.log('');
    console.log(me);
    console.log('');
    console.log('='.repeat(60));
    console.log('📋 JSON ФОРМАТ:');
    console.log('='.repeat(60));
    console.log('');
    console.log(JSON.stringify(me, null, 2));
    console.log('');

    // Анализ структуры ответа
    console.log('='.repeat(60));
    console.log('🔍 АНАЛИЗ СТРУКТУРЫ:');
    console.log('='.repeat(60));
    console.log('');
    console.log(`Тип ответа: ${typeof me}`);
    console.log(`Массив ли это: ${Array.isArray(me)}`);
    console.log('');
    console.log('Доступные ключи:');
    console.log(Object.keys(me));
    console.log('');

    // Проверка возможных путей к ID
    console.log('='.repeat(60));
    console.log('🔍 ПОИСК ID:');
    console.log('='.repeat(60));
    console.log('');
    
    const possibleIdPaths = [
      'me.user_id',
      'me.id',
      'me.bot_id',
      'me.botId',
      'me.data.user.id',
      'me.result.user.id',
      'me.result.bot.id',
      'me.result.id',
      'me.user.id',
      'me.bot.id'
    ];

    for (const path of possibleIdPaths) {
      try {
        const value = eval(path);
        if (value) {
          console.log(`✅ ${path} = ${value}`);
        } else {
          console.log(`❌ ${path} = undefined/null`);
        }
      } catch (e) {
        console.log(`❌ ${path} = ОШИБКА: ${e.message}`);
      }
    }

    // Проверка возможных путей к имени
    console.log('');
    console.log('='.repeat(60));
    console.log('🔍 ПОИСК ИМЕНИ:');
    console.log('='.repeat(60));
    console.log('');
    
    const possibleNamePaths = [
      'me.name',
      'me.username',
      'me.title',
      'me.first_name',
      'me.last_name',
      'me.data.user.name',
      'me.result.user.name',
      'me.result.bot.name'
    ];

    for (const path of possibleNamePaths) {
      try {
        const value = eval(path);
        if (value) {
          console.log(`✅ ${path} = ${value}`);
        } else {
          console.log(`❌ ${path} = undefined/null`);
        }
      } catch (e) {
        console.log(`❌ ${path} = ОШИБКА: ${e.message}`);
      }
    }

    console.log('');
    console.log('='.repeat(60));
    console.log('✅ ПРОВЕРКА ЗАВЕРШЕНА УСПЕШНО');
    console.log('='.repeat(60));

  } catch (error) {
    console.log('');
    console.log('='.repeat(60));
    console.log('❌ ОШИБКА:');
    console.log('='.repeat(60));
    console.log('');
    console.error(error);
    console.log('');
    console.log('Тип ошибки:', error.constructor.name);
    console.log('Сообщение:', error.message);
    console.log('');
    
    if (error.response) {
      console.log('Ответ API:');
      console.log(JSON.stringify(error.response, null, 2));
    }
    
    process.exit(1);
  }
}

main();
