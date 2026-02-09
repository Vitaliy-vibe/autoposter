#!/usr/bin/env node
const path = require('path');

// Simple helpers to inject mock modules into require cache
function mockModule(modulePath, exportsObj) {
  const resolved = require.resolve(modulePath);
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports: exportsObj
  };
}

// Mock database-service to provide a token without DB
mockModule(path.join(__dirname, '..', 'main', 'database-service'), {
  getToken: async (platform) => {
    if (platform === 'telegram') {
      return { accessToken: process.env.TEST_TG_TOKEN || 'FAKE_BOT_TOKEN' };
    }
    return null;
  }
  ,
  savePost: async (post) => {
    console.log('[MOCK DB] savePost called for', post.id);
    return { changes: 1 };
  }
});

// Mock media-processor-service to pass attachments through
mockModule(path.join(__dirname, '..', 'main', 'media-processor-service'), {
  prepareAttachments: async (attachments) => {
    return attachments || [];
  },
  cleanup: async () => {}
});

// Now require telegram publish service
const tgService = require(path.join(__dirname, '..', 'main', 'telegram-publish-service'));

// Override network methods to avoid external calls
tgService.sendMessage = async function(botToken, chatId, text) {
  console.log('[MOCK sendMessage]', { botToken: '***', chatId, text: text?.slice(0,50) });
  return { success: true, messageId: 12345 };
};
tgService.sendPhoto = async function(botToken, chatId, path) {
  console.log('[MOCK sendPhoto]', { botToken: '***', chatId, path });
  return { success: true, messageId: 12346 };
};
tgService.sendVideo = async function(botToken, chatId, path) {
  console.log('[MOCK sendVideo]', { botToken: '***', chatId, path });
  return { success: true, messageId: 12347 };
};
tgService.sendMediaGroup = async function(botToken, chatId, attachments, caption) {
  console.log('[MOCK sendMediaGroup]', { botToken: '***', chatId, attachmentsCount: attachments.length });
  return { success: true, messageIds: [1,2,3] };
};

(async () => {
  const postId = process.argv[2] || 'post_1770622101078';

  // Construct a post similar to what renderer sends
  const post = {
    id: postId,
    title: 'Test publish',
    content: 'Тестовое сообщение из mock-скрипта',
    status: 'ready',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    attachments: [
      {
        id: 'attach_123',
        type: 'image',  // THIS IS THE KEY - what is the actual type from renderer?
        name: 'test-image.jpg',
        path: '/tmp/test-image.jpg',
        url: 'file:///tmp/test-image.jpg',
        size: 1024000,
        mimeType: 'image/jpeg',
        warnings: [],
        prepared: false,
        preparedAt: null,
        prepareStatus: 'idle'
      }
    ],
    targets: [
      {
        id: 'tg_tg_channel_-1001255306251',
        type: 'telegram_channel',
        title: 'ТО "ЕДИНЫЙ ЦЕНТР ТУРИЗМА"',
        canPost: true,
        provider: 'telegram',
        platform: 'telegram',
        targetId: '-1001255306251',
        chatId: '-1001255306251',
        externalId: null
      }
    ]
  };

  try {
    console.log('Calling tgService.publishPost for', post.id);
    const res = await tgService.publishPost(post);
    console.log('Publish result:', res);
  } catch (e) {
    console.error('Error during mock publish:', e && e.message || e);
    process.exit(1);
  }
})();
