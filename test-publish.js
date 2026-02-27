/**
 * Тестовый скрипт для проверки публикации в MAX и Telegram
 * 
 * Использование:
 *   node test-publish.js [postId]
 * 
 * Если postId не указан, будет создан тестовый пост
 */

const path = require('path');

// Имитируем global.app для database-service
const { app } = require('electron');

const databaseService = require('./main/database-service');
const maxPublishService = require('./main/max-publish-service');
const telegramPublishService = require('./main/telegram-publish-service');
const maxAuthService = require('./main/max-auth-service');
const telegramAuthService = require('./main/telegram-auth-service');

async function testMaxPublish(post) {
  console.log('\n=== ТЕСТИРОВАНИЕ MAX.PUBLISH ===\n');
  
  try {
    // Проверяем авторизацию
    const authStatus = await maxAuthService.getStatus();
    console.log('MAX Auth Status:', authStatus);
    
    if (!authStatus.authorized || !authStatus.botId) {
      console.log('❌ MAX не авторизован');
      return { success: false, error: 'MAX not authorized' };
    }
    
    console.log('✅ MAX авторизован, botId:', authStatus.botId);
    
    // Получаем токен
    const token = await maxAuthService.getToken();
    console.log('MAX Token:', { 
      hasAccessToken: !!token?.accessToken, 
      userId: token?.userId 
    });
    
    if (!token || !token.accessToken) {
      console.log('❌ MAX токен не найден');
      return { success: false, error: 'MAX token not found' };
    }
    
    // Публикуем
    console.log('\n▶ Публикация в MAX...');
    const result = await maxPublishService.publishPost(post);
    
    console.log('\nРезультат:', result);
    
    if (result.success) {
      console.log('✅ MAX публикация успешна');
    } else {
      console.log('❌ MAX публикация не удалась:', result.error);
    }
    
    return result;
  } catch (error) {
    console.error('❌ Ошибка при публикации в MAX:', error.message);
    console.error(error.stack);
    return { success: false, error: error.message };
  }
}

async function testTelegramPublish(post) {
  console.log('\n=== ТЕСТИРОВАНИЕ TELEGRAM.PUBLISH ===\n');
  
  try {
    // Проверяем авторизацию
    const authStatus = await telegramAuthService.getStatus();
    console.log('Telegram Auth Status:', authStatus);
    
    if (!authStatus.authorized) {
      console.log('❌ Telegram не авторизован');
      return { success: false, error: 'Telegram not authorized' };
    }
    
    console.log('✅ Telegram авторизован, botId:', authStatus.botId);
    
    // Получаем токен
    const token = await telegramAuthService.getToken();
    console.log('Telegram Token:', { 
      hasAccessToken: !!token?.accessToken, 
      userId: token?.userId 
    });
    
    if (!token || !token.accessToken) {
      console.log('❌ Telegram токен не найден');
      return { success: false, error: 'Telegram token not found' };
    }
    
    // Публикуем
    console.log('\n▶ Публикация в Telegram...');
    const result = await telegramPublishService.publishPost(post);
    
    console.log('\nРезультат:', result);
    
    if (result.success) {
      console.log('✅ Telegram публикация успешна');
    } else {
      console.log('❌ Telegram публикация не удалась:', result.error);
    }
    
    return result;
  } catch (error) {
    console.error('❌ Ошибка при публикации в Telegram:', error.message);
    console.error(error.stack);
    return { success: false, error: error.message };
  }
}

async function createTestPost() {
  const postId = `test_post_${Date.now()}`;
  
  const post = {
    id: postId,
    title: 'Тестовый пост для проверки публикации',
    content: `Это тестовый пост, созданный автоматически.\nВремя: ${new Date().toISOString()}`,
    status: 'ready',
    attachments: [],
    targets: [
      {
        id: `max_bot_test`,
        provider: 'max',
        platform: 'max',
        type: 'max_bot',
        chatId: '177376216',
        externalId: '177376216',
        canPost: true
      }
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  await databaseService.savePost(post);
  console.log('✅ Создан тестовый пост:', postId);
  
  return post;
}

async function main() {
  console.log('=== ЗАПУСК ТЕСТОВОЙ ПУБЛИКАЦИИ ===\n');
  
  try {
    // Инициализация БД
    console.log('1. Инициализация БД...');
    await databaseService.initialize();
    console.log('✅ БД инициализирована\n');
    
    // Получаем postId из аргументов или создаем тестовый
    const postId = process.argv[2];
    let post;
    
    if (postId) {
      console.log(`2. Загрузка поста ${postId}...`);
      post = await databaseService.getPost(postId);
      
      if (!post) {
        console.log(`❌ Пост ${postId} не найден`);
        process.exit(1);
      }
      
      console.log('✅ Пост загружен\n');
    } else {
      console.log('2. Создание тестового поста...');
      post = await createTestPost();
    }
    
    console.log('Пост:', {
      id: post.id,
      title: post.title,
      status: post.status,
      targetsCount: post.targets?.length || 0,
      attachmentsCount: post.attachments?.length || 0
    });
    
    // Проверяем targets
    const maxTargets = (post.targets || []).filter(t => t.platform === 'max' || t.provider === 'max');
    const telegramTargets = (post.targets || []).filter(t => t.platform === 'telegram' || t.provider === 'telegram');
    
    console.log('\nTargets:', {
      max: maxTargets.length,
      telegram: telegramTargets.length
    });
    
    // Тестируем MAX
    if (maxTargets.length > 0) {
      await testMaxPublish(post);
    } else {
      console.log('\n⚠️ Нет MAX targets, пропускаем');
    }
    
    // Тестируем Telegram
    if (telegramTargets.length > 0) {
      await testTelegramPublish(post);
    } else {
      console.log('\n⚠️ Нет Telegram targets, пропускаем');
    }
    
    console.log('\n=== ТЕСТОВАЯ ПУБЛИКАЦИЯ ЗАВЕРШЕНА ===\n');
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ КРИТИЧЕСКАЯ ОШИБКА:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

main();
