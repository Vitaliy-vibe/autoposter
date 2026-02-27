/**
 * Единые константы типов целей публикации.
 * Используются в main process, renderer и валидационных схемах.
 *
 * Правило: тип, создаваемый в renderer, должен совпадать с тем,
 * что ожидает publish-сервис в main process — никакой нормализации на лету.
 */

const TARGET_TYPES = {
  // VK
  VK_USER:          'vk_user',
  VK_GROUP:         'vk_group',

  // Telegram (названия соответствуют main/telegram-publish-service.js)
  TELEGRAM_CHANNEL: 'telegram_channel',
  TELEGRAM_CHAT:    'telegram_chat',

  // OK.ru
  OK_USER:          'ok_user',
  OK_GROUP:         'ok_group',

  // MAX
  MAX_BOT:          'max_bot',
  MAX_CHAT:         'max_chat',
  MAX_GROUP:        'max_group',
};

/** Все допустимые строки типов (для Joi и runtime-проверок) */
const ALL_TARGET_TYPES = Object.values(TARGET_TYPES);

/** Типы, принадлежащие каждой платформе */
const PLATFORM_TARGET_TYPES = {
  vk:       [TARGET_TYPES.VK_USER, TARGET_TYPES.VK_GROUP],
  telegram: [TARGET_TYPES.TELEGRAM_CHANNEL, TARGET_TYPES.TELEGRAM_CHAT],
  ok:       [TARGET_TYPES.OK_USER, TARGET_TYPES.OK_GROUP],
  max:      [TARGET_TYPES.MAX_BOT, TARGET_TYPES.MAX_CHAT, TARGET_TYPES.MAX_GROUP],
};

// CommonJS для main process
if (typeof module !== 'undefined') {
  module.exports = { TARGET_TYPES, ALL_TARGET_TYPES, PLATFORM_TARGET_TYPES };
}

// ESM-совместимый экспорт для renderer (через window или import)
if (typeof window !== 'undefined') {
  window.__TARGET_TYPES__ = { TARGET_TYPES, ALL_TARGET_TYPES, PLATFORM_TARGET_TYPES };
}
