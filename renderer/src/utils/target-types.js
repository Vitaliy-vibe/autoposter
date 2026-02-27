/**
 * Единые константы типов целей публикации для renderer.
 * Источник истины: /shared/constants/target-types.js
 *
 * Правило: тип, создаваемый здесь, должен совпадать с тем,
 * что ожидает publish-сервис в main process — никакой нормализации на лету.
 */

export const TARGET_TYPES = {
  // VK
  VK_USER:          'vk_user',
  VK_GROUP:         'vk_group',

  // Telegram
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

/** Все допустимые строки типов */
export const ALL_TARGET_TYPES = Object.values(TARGET_TYPES);

/** Типы, принадлежащие каждой платформе */
export const PLATFORM_TARGET_TYPES = {
  vk:       [TARGET_TYPES.VK_USER, TARGET_TYPES.VK_GROUP],
  telegram: [TARGET_TYPES.TELEGRAM_CHANNEL, TARGET_TYPES.TELEGRAM_CHAT],
  ok:       [TARGET_TYPES.OK_USER, TARGET_TYPES.OK_GROUP],
  max:      [TARGET_TYPES.MAX_BOT, TARGET_TYPES.MAX_CHAT, TARGET_TYPES.MAX_GROUP],
};
