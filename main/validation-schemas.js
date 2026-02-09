const Joi = require('joi');

/**
 * Схема валидации attachment
 * 
 * Attachment Contract:
 * - attachment ОБЯЗАН содержать path (реально существующий)
 * - Если path отсутствует → запретить планирование / публикацию с понятной ошибкой
 */
const attachmentSchema = Joi.object({
  id: Joi.string().required(),
  type: Joi.string().valid('image', 'video', 'document', 'audio').required(),
  // ✅ Поддержка HTTP/HTTPS URLs И file:// paths И Unix paths
  url: Joi.alternatives().try(
    Joi.string().uri({ scheme: ['http', 'https', 'file'] }), // URLs с схемой
    Joi.string().pattern(/^\//) // Unix file paths (начинаются с /)
  ).allow(''),
  // ✅ ОБЯЗАТЕЛЬНЫЙ path - должен быть непустой строкой
  path: Joi.string().required().min(1).messages({
    'string.empty': 'Attachment path не может быть пустым',
    'any.required': 'Attachment path обязателен'
  }),
  name: Joi.string().allow('').optional(),
  size: Joi.number().integer().min(0).allow(null),
  mimeType: Joi.string().allow('').optional(),
  // Опциональные поля для медиа
  width: Joi.number().integer().min(1).allow(null),
  height: Joi.number().integer().min(1).allow(null),
  duration: Joi.number().integer().min(0).allow(null),
  // Дополнительные поля для медиа
  warnings: Joi.array().allow(null),
  prepared: Joi.boolean().allow(null),
  preparedAt: Joi.string().allow(null),
  prepareStatus: Joi.string().allow(null)
}).unknown(true); // Допускаем неизвестные поля для совместимости

/**
 * Схема валидации target
 */
const targetSchema = Joi.object({
  type: Joi.string().valid(
    'vk_group',
    'vk_user',
    'telegram_channel',
    'telegram_chat',
    'ok_group',
    'ok_user',
    'max_chat',
    'max_group',
    'max_bot'
  ).required(),
  
  id: Joi.alternatives().try(
    Joi.string(),
    Joi.number()
  ).required(),
  
  title: Joi.string().required(),
  canPost: Joi.boolean().optional(),
  username: Joi.string().optional(),
  description: Joi.string().optional(),
  avatar: Joi.string().allow('').optional(), // Допускаем пустые строки и не требуем URI
  
  // ✅ ВАЖНО для фильтрации targets по платформе
  platform: Joi.string().valid('vk', 'telegram', 'ok', 'max').required(),
  provider: Joi.string().optional(),
  
  // ✅ Специфичные поля для каждой платформы
  ownerId: Joi.number().allow(null),
  targetId: Joi.alternatives().try(Joi.string(), Joi.number()).allow(null),
  chatId: Joi.string().allow(null),
  externalId: Joi.string().allow(null)
}).unknown(true); // Допускаем неизвестные поля для совместимости

/**
 * Схема валидации поста
 */
const postSchema = Joi.object({
  id: Joi.string().required(),
  title: Joi.string().allow('').max(200).optional(),
  content: Joi.string().max(10000).required(),
  status: Joi.string().valid('draft', 'scheduled', 'ready', 'published').required(),
  scheduledAt: Joi.alternatives().try(
    Joi.number(), // Unix timestamp в ms
    Joi.string(), // ISO строка
    Joi.date()
  ).allow(null),
  createdAt: Joi.alternatives().try(
    Joi.string(), // ISO строка (наиболее вероятно при IPC)
    Joi.date()
  ).allow(null).optional(),
  updatedAt: Joi.alternatives().try(
    Joi.string(), // ISO строка (наиболее вероятно при IPC)
    Joi.date()
  ).allow(null).optional(),
  attachments: Joi.array().items(attachmentSchema).default([]),
  targets: Joi.array().items(targetSchema).default([])
});

/**
 * Схема валидации массива постов для scheduler
 */
const schedulerUpdateSchema = Joi.array().items(postSchema).min(0);

/**
 * Схема валидации параметров конвертации
 */
const converterPrepareSchema = Joi.object({
  filePath: Joi.string().required(),
  outputPath: Joi.string().allow(''),
  options: Joi.object({
    quality: Joi.number().integer().min(1).max(100).default(85),
    format: Joi.string().valid('jpg', 'png', 'webp').default('jpg'),
    width: Joi.number().integer().min(1).allow(null),
    height: Joi.number().integer().min(1).allow(null)
  }).default({})
});

/**
 * Схема валидации настроек
 */
const settingSchema = Joi.object({
  key: Joi.string().max(100).required(),
  value: Joi.any().required()
});

/**
 * Схема валидации токена
 */
const tokenSchema = Joi.object({
  platform: Joi.string().max(50).required(),
  accessToken: Joi.string().required(),
  refreshToken: Joi.string().allow(''),
  expiresAt: Joi.date().iso().allow(null),
  userId: Joi.string().allow(null),
  createdAt: Joi.date().iso().allow(null)
});

/**
 * Схема валидации обновления статуса поста
 */
const postStatusUpdateSchema = Joi.object({
  postId: Joi.string().required(),
  status: Joi.string().valid('draft', 'scheduled', 'ready', 'published').required()
});

/**
 * Функция валидации с логированием ошибок
 * @param {Object} schema - Joi схема для валидации
 * @param {*} data - Данные для валидации
 * @param {string} context - Контекст (для логирования)
 * @param {Object} options - Опции валидации
 * @returns {Object} { success, error, details, value }
 */
function validate(schema, data, context = '', options = {}) {
  const validateOptions = {
    abortEarly: false, // Возвращать все ошибки
    stripUnknown: options.stripUnknown !== undefined ? options.stripUnknown : false, // По умолчанию НЕ удаляем поля
    ...options
  };

  const { error, value } = schema.validate(data, validateOptions);

  if (error) {
    const details = error.details.map(detail => ({
      field: detail.path.join('.'),
      message: detail.message
    }));

    return {
      success: false,
      error: error.message,
      details,
      value: null
    };
  }

  return {
    success: true,
    error: null,
    details: null,
    value
  };
}

module.exports = {
  attachmentSchema,
  targetSchema,
  postSchema,
  schedulerUpdateSchema,
  converterPrepareSchema,
  settingSchema,
  tokenSchema,
  postStatusUpdateSchema,
  validate
};
