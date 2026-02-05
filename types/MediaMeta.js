/**
 * MediaMeta Types
 * 
 * Модель метаданных медиафайла для SMM Phoenix
 * 
 * Используется для безопасного получения информации о файлах без
 * использования native-библиотек и без модификации файлов.
 */

/**
 * @typedef {Object} MediaMeta
 * @property {string} id - Уникальный идентификатор медиафайла
 * @property {string} name - Имя файла
 * @property {string} path - Полный путь к файлу
 * @property {'image' | 'video'} type - Тип медиа
 * @property {number} size - Размер файла в байтах
 * @property {number} [width] - Ширина изображения/видео (опционально)
 * @property {number} [height] - Высота изображения/видео (опционально)
 * @property {number} [duration] - Длительность видео в секундах (опционально)
 * @property {string} [mimeType] - MIME тип файла
 * @property {MediaWarning[]} [warnings] - Массив предупреждений
 */

/**
 * @typedef {Object} MediaWarning
 * @property {'size' | 'format' | 'other'} type - Тип предупреждения
 * @property {string} message - Текст предупреждения
 * @property {'warning' | 'info'} severity - Серьёзность предупреждения
 */

/**
 * @typedef {Object} InspectResult
 * @property {boolean} success - Успешность операции
 * @property {MediaMeta | MediaMeta[]} [meta | metas] - Метаданные файла или массив метаданных
 * @property {string} [error] - Текст ошибки
 */

/**
 * Пример использования MediaMeta:
 * 
 * ```javascript
 * const meta = {
 *   id: 'media_1234567890_abc123',
 *   name: 'photo.jpg',
 *   path: '/path/to/photo.jpg',
 *   type: 'image',
 *   size: 1024000,
 *   width: 1920,
 *   height: 1080,
 *   duration: undefined,
 *   mimeType: 'image/jpeg',
 *   warnings: []
 * };
 * ```
 */

module.exports = {
  // Экспорт типов для использования в JSDoc
  MediaMeta: 'MediaMeta',
  MediaWarning: 'MediaWarning',
  InspectResult: 'InspectResult'
};
