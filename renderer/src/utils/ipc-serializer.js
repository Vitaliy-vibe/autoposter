/**
 * IPC Serializer - Утилита для сериализации постов для передачи через IPC
 * 
 * КРИТИЧЕСКИ ВАЖНО:
 * - Электрон IPC не может передавать: Date, Error, File, Blob, Map, Set, классы, функции, undefined
 * - ВСЕ значения должны быть примитивными типами: string, number, boolean, null
 * - НИКАКИХ spread операторов (...post) - только ручное описание структуры
 * - Main process работает ТОЛЬКО через attachment.path
 * 
 * @module ipc-serializer
 */

/**
 * Сериализация поста для передачи через IPC
 * Создает полностью клонируемый объект с только примитивными типами данных
 * 
 * @param {Object} post - Объект поста для сериализации
 * @returns {Object} - Сериализованный объект, готовый для передачи через IPC
 * @throws {Error} - Если объект не может быть сериализован
 */
function serializePostForIPC(post) {
  if (!post) {
    throw new Error('Post object is required');
  }

  // ДЕБАГ: Логируем входящие targets ДО сериализации
  console.log('[IPC Serializer] Входящие targets ДО сериализации:', {
    count: post.targets?.length || 0,
    platforms: post.targets?.map(t => `"${t.platform}"`).join(', ') || 'нет targets'
  });
  if (post.targets && post.targets.length > 0) {
    console.log('[IPC Serializer] Первый target ДО сериализации:', JSON.stringify(post.targets[0]));
  }

  // Создаем объект ТОЛЬКО с примитивными типами
  // ❌ НЕТ spread операторов (...post)
  // ✅ ТОЛЬКО ручное описание структуры
  
  const serialized = {
    // Основные поля поста
    id: String(post.id || ''),
    title: String(post.title || ''),
    content: String(post.content || ''),
    scheduledAt: post.scheduledAt ? Number(new Date(post.scheduledAt)) : null,
    status: String(post.status || 'draft'),
    createdAt: post.createdAt ? String(post.createdAt) : new Date().toISOString(),
    updatedAt: post.updatedAt ? String(post.updatedAt) : new Date().toISOString(),

    // Targets - массив объектов
    targets: Array.isArray(post.targets) ? post.targets.map(t => {
      const platform = String(t.platform || '');
      
      // Базовые поля
      const serializedTarget = {
        id: String(t.id || ''),
        provider: String(t.provider || ''),
        type: String(t.type || ''),
        title: String(t.title || t.name || ''),
        canPost: Boolean(t.canPost !== undefined ? t.canPost : (t.active !== undefined ? t.active : true)),
        platform: platform
      };

      if (platform === 'telegram') {
        // Telegram: chatId и targetId должны быть строками по контракту
        const chatIdValue = t.chatId !== undefined && t.chatId !== null ? t.chatId : (t.targetId !== undefined && t.targetId !== null ? t.targetId : null);
        const targetIdValue = t.targetId !== undefined && t.targetId !== null ? t.targetId : null;
        serializedTarget.chatId = chatIdValue !== null ? String(chatIdValue) : null;
        serializedTarget.targetId = targetIdValue !== null ? String(targetIdValue) : null;
        serializedTarget.externalId = t.externalId !== undefined && t.externalId !== null ? String(t.externalId) : null;
        serializedTarget.ownerId = t.ownerId !== undefined && t.ownerId !== null ? Number(t.ownerId) : null;
      } else if (platform === 'max') {
        // MAX использует chatId (string) для чатов/групп
        // Для max_bot используется externalId
        const isMaxBot = t.type === 'max_bot';
        const chatIdValue = t.chatId !== undefined && t.chatId !== null ? t.chatId : null;
        const externalIdValue = t.externalId !== undefined && t.externalId !== null ? t.externalId : null;
        
        if (isMaxBot) {
          // Для max_bot используем externalId
          serializedTarget.chatId = externalIdValue !== null ? String(externalIdValue) : null;
          serializedTarget.externalId = externalIdValue !== null ? String(externalIdValue) : null;
        } else {
          // Для max_chat и max_group используем chatId (строка)
          serializedTarget.chatId = chatIdValue !== null ? String(chatIdValue) : null;
          serializedTarget.externalId = null;
        }
        serializedTarget.targetId = t.targetId !== undefined && t.targetId !== null ? String(t.targetId) : null;
        serializedTarget.ownerId = t.ownerId !== undefined && t.ownerId !== null ? Number(t.ownerId) : null;
      }
      else if (platform === 'vk') {
        // VK использует ownerId (number, отрицательный для групп)
        const ownerIdValue = t.ownerId !== undefined && t.ownerId !== null ? t.ownerId : null;
        serializedTarget.ownerId = ownerIdValue !== null ? Number(ownerIdValue) : null;
        serializedTarget.targetId = null;
        serializedTarget.chatId = null;
        serializedTarget.externalId = null;
      }
      else if (platform === 'ok') {
        // OK использует targetId (string)
        const targetIdValue = t.targetId !== undefined && t.targetId !== null ? t.targetId : null;
        serializedTarget.targetId = targetIdValue !== null ? String(targetIdValue) : null;
        serializedTarget.ownerId = null;
        serializedTarget.chatId = null;
        serializedTarget.externalId = null;
      }
      else {
        // Для неизвестных платформ сохраняем все поля
        serializedTarget.ownerId = t.ownerId !== undefined && t.ownerId !== null ? Number(t.ownerId) : null;
        serializedTarget.targetId = t.targetId !== undefined && t.targetId !== null ? Number(t.targetId) : null;
        serializedTarget.chatId = t.chatId !== undefined && t.chatId !== null ? String(t.chatId) : null;
        serializedTarget.externalId = t.externalId !== undefined && t.externalId !== null ? String(t.externalId) : null;
      }

      return serializedTarget;
    }) : [],

    // Attachments - массив объектов
    attachments: Array.isArray(post.attachments) ? post.attachments.map(a => ({
      id: String(a.id || ''),
      type: String(a.type || ''),
      name: String(a.name || ''),
      path: String(a.path || ''),
      url: a.url ? String(a.url) : '',
      size: Number(a.size) || 0,
      width: a.width !== undefined && a.width !== null ? Number(a.width) : null,
      height: a.height !== undefined && a.height !== null ? Number(a.height) : null,
      duration: a.duration !== undefined && a.duration !== null ? Number(a.duration) : null,
      mimeType: String(a.mimeType || a.mime_type || ''),
      warnings: Array.isArray(a.warnings) ? a.warnings : [],
      prepared: Boolean(a.prepared),
      preparedAt: a.preparedAt ? String(a.preparedAt) : null,
      prepareStatus: String(a.prepareStatus || 'idle')
    })) : []
  };

  // ДЕБАГ: Логируем отходящие targets ПОСЛЕ сериализации
  console.log('[IPC Serializer] Отходящие targets ПОСЛЕ сериализации:', {
    count: serialized.targets?.length || 0,
    platforms: serialized.targets?.map(t => `"${t.platform}"`).join(', ') || 'нет targets'
  });
  if (serialized.targets && serialized.targets.length > 0) {
    console.log('[IPC Serializer] Первый target ПОСЛЕ сериализации:', JSON.stringify(serialized.targets[0]));
  }

  // Защитный assert: проверяем, что объект можно сериализовать через JSON
  // (JSON.stringify/parse - самый безопасный способ)
  try {
    const jsonStr = JSON.stringify(serialized);
    JSON.parse(jsonStr);
  } catch (e) {
    console.error('[IPC Serializer] Ошибка при JSON сериализации:', e.message);
    console.error('[IPC Serializer] Проверяем на неклонируемые данные...');
    const issues = findNonCloneableData(serialized);
    if (issues.length > 0) {
      console.error('[IPC Serializer] Найдены неклонируемые данные:', issues);
    }
    throw new Error(`IPC payload is NOT serializable: ${e.message}`);
  }

  return serialized;
}

/**
 * Проверка значения на наличие неклонируемых объектов
 * Используется для отладки и валидации перед отправкой через IPC
 * 
 * @param {*} value - Значение для проверки
 * @returns {boolean} - true если значение неклонируемое
 */
function isNonCloneable(value) {
  if (value === null || value === undefined) return false;
  
  // Проверка на File объекты
  if (typeof File !== 'undefined' && value instanceof File) {
    return true;
  }
  
  // Проверка на Blob объекты
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return true;
  }
  
  // Проверка на DOM элементы
  if (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement) {
    return true;
  }
  
  // Проверка на Date объекты
  if (value instanceof Date) {
    return true;
  }
  
  // Проверка на Map/Set объекты
  if (value instanceof Map || value instanceof Set) {
    return true;
  }
  
  // Проверка на Error объекты
  if (value instanceof Error) {
    return true;
  }
  
  // Проверка на class instances (кроме Array, Object)
  if (typeof value === 'object' && value !== null) {
    const constructorName = value.constructor?.name;
    if (
      constructorName &&
      constructorName !== 'Object' &&
      constructorName !== 'Array' &&
      constructorName !== 'String' &&
      constructorName !== 'Number' &&
      constructorName !== 'Boolean'
    ) {
      return true;
    }
  }
  
  return false;
}

/**
 * Рекурсивная проверка объекта на наличие неклонируемых данных
 * Используется для отладки и поиска проблемных полей
 * 
 * @param {*} obj - Объект для проверки
 * @param {string} path - Путь к текущему свойству (для логирования)
 * @returns {Array<string>} - Список путей к неклонируемым данным
 */
function findNonCloneableData(obj, path = '') {
  const issues = [];
  
  if (!obj || typeof obj !== 'object') {
    return issues;
  }
  
  if (Array.isArray(obj)) {
    obj.forEach((item, index) => {
      if (isNonCloneable(item)) {
        const itemPath = `${path}[${index}]`;
        const constructorName = item?.constructor?.name || typeof item;
        issues.push(`${itemPath} (type: ${constructorName})`);
      } else if (typeof item === 'object' && item !== null) {
        issues.push(...findNonCloneableData(item, `${path}[${index}]`));
      }
    });
  } else {
    Object.keys(obj).forEach(key => {
      const value = obj[key];
      const currentPath = path ? `${path}.${key}` : key;
      
      if (isNonCloneable(value)) {
        const constructorName = value?.constructor?.name || typeof value;
        issues.push(`${currentPath} (type: ${constructorName})`);
      } else if (typeof value === 'object' && value !== null) {
        issues.push(...findNonCloneableData(value, currentPath));
      }
    });
  }
  
  return issues;
}

module.exports = {
  serializePostForIPC,
  isNonCloneable,
  findNonCloneableData
};
