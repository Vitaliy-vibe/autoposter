const Joi = require('joi');

/**
 * Схема валидации attachment
 */
const attachmentSchema = Joi.object({
  id: Joi.string().required(),
  type: Joi.string().valid('image', 'video', 'document', 'audio').required(),
  // ✅ Поддержка HTTP/HTTPS URLs И file:// paths И Unix paths
  url: Joi.alternatives().try(
    Joi.string().uri({ scheme: ['http', 'https', 'file'] }), // URLs с схемой
    Joi.string().pattern(/^\//) // Unix file paths (начинаются с /)
  ).allow(''),
  path: Joi.string().allow(''),
  name: Joi.string().required(),
  size: Joi.number().integer().min(0).allow(null),
  mimeType: Joi.string().allow('')
}).min(1);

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
    'max_chat',
    'max_group'
  ).required(),
  
  id: Joi.alternatives().try(
    Joi.string(),
    Joi.number()
  ).required(),
  
  title: Joi.string().required(),
  canPost: Joi.boolean().optional(),
  username: Joi.string().optional(),
  description: Joi.string().optional(),
  avatar: Joi.string().uri().optional()
});

/**
 * Схема валидации поста
 */
const postSchema = Joi.object({
  id: Joi.string().required(),
  title: Joi.string().max(200).required(),
  content: Joi.string().max(10000).required(),
  status: Joi.string().valid('draft', 'scheduled', 'ready', 'published').required(),
  scheduledAt: Joi.date().iso().allow(null),
  createdAt: Joi.date().iso().required(),
  updatedAt: Joi.date().iso().required(),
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
 */
function validate(schema, data, context = '') {
  const { error, value } = schema.validate(data, {
    abortEarly: false, // Возвращать все ошибки
    stripUnknown: true // Удалять неизвестные поля
  });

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
