#!/usr/bin/env node
/*
  Utility script to trigger publish for a specific post using main services.
  Usage: node scripts/trigger-publish.js <postId> <platform>
*/
const path = require('path');
const postId = process.argv[2];
const platform = process.argv[3] || 'telegram';

if (!postId) {
  console.error('Usage: node scripts/trigger-publish.js <postId> [platform]');
  process.exit(2);
}

// Load services from main
const dbService = require(path.join(__dirname, '..', 'main', 'database-service'));
const telegramService = require(path.join(__dirname, '..', 'main', 'telegram-publish-service'));

(async () => {
  try {
    const post = await dbService.getPost(postId);
    if (!post) {
      console.error('Post not found:', postId);
      process.exit(3);
    }

    console.log('Loaded post:', { id: post.id, targetsCount: post.targets?.length || 0 });

    if (platform === 'telegram') {
      const result = await telegramService.publishPost(post);
      console.log('Publish result:', JSON.stringify(result, null, 2));
      process.exit(result.success ? 0 : 1);
    } else {
      console.error('Unsupported platform for script:', platform);
      process.exit(4);
    }
  } catch (e) {
    console.error('Error triggering publish:', e && e.message || e);
    process.exit(5);
  }
})();
