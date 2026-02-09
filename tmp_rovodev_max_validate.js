const { Bot } = require('@maxhub/max-bot-api');

(async () => {
  try {
    const token = process.env.MAX_BOT_TOKEN;
    if (!token) {
      console.error('MAX_BOT_TOKEN is required');
      process.exit(1);
    }
    const bot = new Bot(token);
    console.log('[MAX] Calling getMyInfo()...');
    const me = await bot.api.getMyInfo();
    console.log('================ MAX getMyInfo RAW ================');
    console.log(me);
    console.log(JSON.stringify(me, null, 2));
    console.log('===================================================');

    const botId = me.user_id || me.id || null;
    const botName = me.username || me.name || null;
    if (botId && botName) {
      console.log('VALIDATION: SUCCESS', { botId: String(botId), botName });
      process.exit(0);
    } else {
      console.log('VALIDATION: FAILED', { hasUserId: !!me.user_id, hasId: !!me.id, hasName: !!(me.username || me.name) });
      process.exit(2);
    }
  } catch (e) {
    console.error('ERROR:', e && e.message ? e.message : e);
    process.exit(3);
  }
})();