// Joi validation schemas
const Joi = require('joi');
const { ALL_TARGET_TYPES } = require('../shared/constants/target-types');

// Schema для target (title опциональный)
const targetSchema = Joi.object({
  id: Joi.alternatives().try(Joi.string(), Joi.number()).required(),
  type: Joi.string().valid(...ALL_TARGET_TYPES).required(),
  title: Joi.string().allow('').optional(), // ✅ ОПЦИОНАЛЬНЫЙ!
  canPost: Joi.boolean().default(true),
  platform: Joi.string().valid('vk', 'telegram', 'ok', 'max').required(),
  provider: Joi.string().valid('vk', 'telegram', 'ok', 'max').optional(),
  ownerId: Joi.alternatives().try(Joi.number(), Joi.string(), null).optional(),
  targetId: Joi.alternatives().try(Joi.number(), Joi.string(), null).optional(),
  chatId: Joi.alternatives().try(Joi.string(), Joi.number(), null).optional(),
  externalId: Joi.alternatives().try(Joi.string(), Joi.number(), null).optional(),
  // Дополнительные поля для совместимости
  username: Joi.string().allow('').optional(),
  description: Joi.string().allow('').optional(),
  avatar: Joi.string().allow(null).optional(),
  name: Joi.string().allow('').optional(),
  active: Joi.boolean().optional()
});

// Schema для attachment
const attachmentSchema = Joi.object({
  id: Joi.string().required(),
  type: Joi.string().valid('image', 'video', 'file').required(),
  name: Joi.string().allow('').optional(),
  path: Joi.string().optional(),
  url: Joi.string().allow(null).optional(),
  size: Joi.number().integer().min(0).optional(),
  width: Joi.number().integer().min(0).allow(null).optional(),
  height: Joi.number().integer().min(0).allow(null).optional(),
  mimeType: Joi.string().allow('').optional(),
  warnings: Joi.array().items(Joi.string()).optional(),
  prepared: Joi.boolean().optional(),
  preparedAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string(), null).optional(),
  prepareStatus: Joi.string().optional()
});

// ✅ МАКСИМАЛЬНО ПРОСТАЯ ВЕРСИЯ
const postSchema = Joi.object({
  id: Joi.string().required(),
  title: Joi.string().allow('').max(200).optional(),
  content: Joi.string().allow('').max(10000).optional(),
  status: Joi.string().valid('draft', 'scheduled', 'pending', 'ready', 'published', 'failed').default('draft'),
  scheduledAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string(), null).optional(),
  publishedAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string(), null).optional(),
  attachments: Joi.array().items(attachmentSchema).default([]),
  targets: Joi.array().items(targetSchema).default([]),
  createdAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string()).optional(),
  updatedAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string()).optional(),
  error: Joi.string().allow(null).optional()
});

// ✅ ВАЛИДАЦИЯ ВРУЧНУЮ В КОДЕ (а не через Joi)
// Проверка content или attachments будет в сервисах публикации

/**
 * Функция валидации данных по схеме
 * @param {Joi.Schema} schema - Joi схема
 * @param {any} data - Данные для валидации
 * @param {string} context - Контекст для логирования (опционально)
 * @returns {{ success: boolean, value?: any, error?: any, details?: any }}
 */
function validate(schema, data, context = '') {
  // ✅ stripUnknown: true - удаляем неизвестные поля для безопасности
  const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });

  if (error) {
    const details = error.details.map(d => ({
      field: d.path.join('.'),
      message: d.message,
      type: d.type
    }));

    return {
      success: false,
      error: error.message,
      details,
      value: null  // ✅ Возвращаем null при ошибке
    };
  }

  return {
    success: true,
    value,
    error: null,
    details: null
  };
}

module.exports = {
  postSchema,
  targetSchema,
  attachmentSchema,
  // ✅ ИСПРАВЛЕНИЕ: принимаем как массив, так и объект с posts
  schedulerUpdateSchema: Joi.alternatives().try(
    Joi.array().items(Joi.object({
      id: Joi.string().required(),
      status: Joi.string().valid('draft', 'scheduled', 'pending', 'ready', 'published', 'failed').required(),
      scheduledAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string(), null).optional(),
      publishedAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string(), null).optional()
    })),
    Joi.object({
      posts: Joi.array().items(Joi.object({
        id: Joi.string().required(),
        status: Joi.string().valid('draft', 'scheduled', 'pending', 'ready', 'published', 'failed').required(),
        scheduledAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string(), null).optional(),
        publishedAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string(), null).optional()
      })).required()
    })
  ),
  converterPrepareSchema: Joi.object({
    filePath: Joi.string().required(),
    outputPath: Joi.string().allow('').required(),
    options: Joi.object({
      quality: Joi.number().integer().min(1).max(100).default(85),
      format: Joi.string().valid('jpg', 'jpeg', 'png', 'webp', 'gif').default('jpg'),
      width: Joi.number().integer().min(1).default(800),
      height: Joi.number().integer().min(1).default(600)
    }).default()
  }),
  settingSchema: Joi.object({
    key: Joi.string().max(100).required(),
    value: Joi.alternatives().try(Joi.string(), Joi.number(), Joi.boolean(), Joi.object(), Joi.array()).required()
  }),
  tokenSchema: Joi.object({
    platform: Joi.string().valid('vk', 'telegram', 'ok', 'max').required(),
    accessToken: Joi.string().required(),
    refreshToken: Joi.string().allow(null, '').optional(),
    sessionSecret: Joi.string().allow(null, '').optional(),
    expiresAt: Joi.alternatives().try(Joi.number(), Joi.string(), null).optional(),
    userId: Joi.string().allow(null).optional(),
    createdAt: Joi.alternatives().try(Joi.number(), Joi.string(), null).optional(),
    firstName: Joi.string().allow(null, '').optional(),
    lastName: Joi.string().allow(null, '').optional(),
    provider: Joi.string().valid('vk', 'telegram', 'ok', 'max').optional()
  }),
  postStatusUpdateSchema: Joi.object({
    id: Joi.string().optional(),
    postId: Joi.string().optional(), // Алиас для id (для совместимости)
    status: Joi.string().valid('draft', 'scheduled', 'pending', 'ready', 'published', 'failed').required(),
    publishedAt: Joi.alternatives().try(Joi.date(), Joi.number(), Joi.string(), null).optional(),
    error: Joi.string().allow(null).optional()
  }).or('id', 'postId'), // Требуется хотя бы одно из полей
  validate
};
