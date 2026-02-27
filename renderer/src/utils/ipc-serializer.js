/**
 * IPC Serializer — безопасная сериализация данных между renderer и main.
 *
 * Цели:
 * - НЕ ломать типы данных (особенно chatId, externalId, targetId)
 * - НЕ превращать числа в строки
 * - НЕ мутировать объекты
 * - НЕ ломать attachments (path, type, name)
 * - НЕ ломать targets (platform, type, chatId, externalId)
 * - Поддерживать Electron + React
 */

class IPCSerializer {
  /**
   * Сериализация данных перед отправкой в main-process
   * @param {any} data
   * @returns {any}
   */
  static serialize(data) {
    return IPCSerializer._deepClone(data);
  }

  /**
   * Десериализация данных из main-process
   * @param {any} data
   * @returns {any}
   */
  static deserialize(data) {
    return IPCSerializer._deepClone(data);
  }

  /**
   * Глубокое копирование без изменения типов
   * @param {any} value
   * @returns {any}
   */
  static _deepClone(value) {
    if (value === null || value === undefined) return value;

    // Примитивы — возвращаем как есть
    if (typeof value !== 'object') return value;

    // Дата
    if (value instanceof Date) return new Date(value.getTime());

    // Массив
    if (Array.isArray(value)) {
      return value.map(v => IPCSerializer._deepClone(v));
    }

    // File / Blob / Stream — НЕ трогаем
    if (value instanceof Buffer) return value;
    if (value instanceof ArrayBuffer) return value;
    if (value instanceof Uint8Array) return value;

    // Объект
    const result = {};
    for (const key of Object.keys(value)) {
      const v = value[key];

      // ВАЖНО: НЕ преобразовывать числа в строки
      if (key === 'chatId' || key === 'targetId' || key === 'externalId') {
        result[key] = IPCSerializer._restoreNumber(v);
        continue;
      }

      // attachments: path должен быть строкой, но не ломаем
      if (key === 'path' && typeof v === 'string') {
        result[key] = v;
        continue;
      }

      result[key] = IPCSerializer._deepClone(v);
    }

    return result;
  }

  /**
   * Восстановление числовых значений, если они были сериализованы как строки
   * @param {any} v
   * @returns {any}
   */
  static _restoreNumber(v) {
    if (typeof v === 'number') return v;

    if (typeof v === 'string') {
      const n = Number(v);
      if (!isNaN(n)) return n;
    }

    return v;
  }
}

/**
 * Сериализация поста для отправки через IPC
 * @param {Object} post - Объект поста
 * @returns {Object} Сериализованный пост
 */
function serializePostForIPC(post) {
  if (!post) {
    throw new Error('Post object is required');
  }

  return {
    id: post.id,
    title: post.title || '',
    content: post.content || '',
    status: post.status || 'draft',
    scheduledAt: post.scheduledAt || null,
    createdAt: post.createdAt || new Date().toISOString(),
    updatedAt: post.updatedAt || new Date().toISOString(),
    attachments: (post.attachments || []).map(att => ({
      id: att.id,
      type: att.type,
      path: att.path || '',
      name: att.name || '',
      size: att.size || 0,
      mime: att.mime || ''
    })),
    targets: (post.targets || []).map(target => ({
      id: target.id,
      platform: target.platform || target.provider,
      provider: target.provider || target.platform,
      type: target.type,
      chatId: target.chatId,
      externalId: target.externalId,
      targetId: target.targetId,
      canPost: target.canPost !== false
    })),
    isPublishing: post.isPublishing || false,
    publishedAt: post.publishedAt || null
  };
}

module.exports = {
  IPCSerializer,
  serializePostForIPC
};
