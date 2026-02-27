import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { getStorage, setStorage } from '../utils/storage';
import { serializePostForIPC } from '../utils/ipc-serializer';
import { TARGET_TYPES } from '../utils/target-types';

/**
 * Реализация debounce с методом cancel для предотвращения частых вызовов
 */
function debounce(func, wait) {
  let timeout;
  
  const executedFunction = function(...args) {
    const later = () => {
      timeout = null;
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
  
  executedFunction.cancel = function() {
    clearTimeout(timeout);
    timeout = null;
  };
  
  return executedFunction;
}

// ✅ ОПТИМИЗАЦИЯ: Debounced функции для сохранения в storage
let savePostsToStorageDebounced = null;
let saveVkAccountToStorageDebounced = null;
let saveVkTargetsToStorageDebounced = null;
let saveTelegramAccountToStorageDebounced = null;
let saveTelegramTargetsToStorageDebounced = null;
let saveOkAccountToStorageDebounced = null;
let saveOkTargetsToStorageDebounced = null;
let saveMaxAccountToStorageDebounced = null;
let saveMaxTargetsToStorageDebounced = null;

// Создаем контекст приложения
const AppContext = createContext(null);

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp должен использоваться внутри AppProvider');
  }
  return context;
};

// Mock-данные для постов
const mockPosts = [
  {
    id: 'post_001',
    title: 'Первый пост',
    content: 'Это мой первый пост для публикации в социальной сети.',
    status: 'draft',
    scheduledAt: null,
    attachments: [
      {
        id: 'att_001',
        type: 'image',
        name: 'photo.jpg',
        path: '/path/to/photo.jpg',
        url: 'https://example.com/photo.jpg',
        size: 1024000,
        width: 1920,
        height: 1080,
        duration: undefined,
        mimeType: 'image/jpeg',
        warnings: [],
        prepared: false,
        preparedAt: null,
        prepareStatus: 'idle'
      }
    ],
    createdAt: '2026-01-24T10:00:00.000Z',
    updatedAt: '2026-01-24T10:00:00.000Z'
  },
  {
    id: 'post_002',
    title: 'Видео-пост',
    content: 'Пост с видео-вложением.',
    status: 'draft',
    scheduledAt: null,
    attachments: [
      {
        id: 'att_003',
        type: 'video',
        name: 'video.mp4',
        path: '/path/to/video.mp4',
        url: 'https://example.com/video.mp4',
        size: 10240000,
        width: undefined,
        height: undefined,
        duration: 120,
        mimeType: 'video/mp4',
        warnings: [],
        prepared: false,
        preparedAt: null,
        prepareStatus: 'idle'
      }
    ],
    createdAt: '2026-01-24T11:00:00.000Z',
    updatedAt: '2026-01-24T11:00:00.000Z'
  },
  {
    id: 'post_003',
    title: 'Запланированный пост',
    content: 'Этот пост запланирован на завтра.',
    status: 'scheduled',
    scheduledAt: '2026-01-25T10:00:00.000Z',
    attachments: [
      {
        id: 'att_004',
        type: 'image',
        name: 'scheduled-photo.jpg',
        path: '/path/to/scheduled-photo.jpg',
        url: 'https://example.com/scheduled-photo.jpg',
        size: 512000,
        width: 1280,
        height: 720,
        duration: undefined,
        mimeType: 'image/jpeg',
        warnings: [],
        prepared: false,
        preparedAt: null,
        prepareStatus: 'idle'
      }
    ],
    createdAt: '2026-01-24T12:00:00.000Z',
    updatedAt: '2026-01-24T12:00:00.000Z'
  }
];

// Ключи для storage
const POSTS_STORAGE_KEY = 'smm-phoenix-posts';
const VK_ACCOUNT_STORAGE_KEY = 'smm-phoenix-vk-account';
const VK_TARGETS_STORAGE_KEY = 'smm-phoenix-vk-targets';
const TELEGRAM_ACCOUNT_STORAGE_KEY = 'smm-phoenix-telegram-account';
const TELEGRAM_TARGETS_STORAGE_KEY = 'smm-phoenix-telegram-targets';
const OK_ACCOUNT_STORAGE_KEY = 'smm-phoenix-ok-account';
const OK_TARGETS_STORAGE_KEY = 'smm-phoenix-ok-targets';
const MAX_ACCOUNT_STORAGE_KEY = 'smm-phoenix-max-account';
const MAX_TARGETS_STORAGE_KEY = 'smm-phoenix-max-targets';

// ---------- ФУНКЦИИ ЗАГРУЗКИ ИЗ STORAGE ----------

// Миграция старых id targets к новому формату
const migratePostTargets = (posts) => {
  if (!Array.isArray(posts)) return posts;
  return posts.map(post => {
    if (!Array.isArray(post.targets) || post.targets.length === 0) return post;
    const migratedTargets = post.targets.map(t => {
      if (!t.id) return t;
      let id = t.id;
      // tg_tg_channel_X → telegram_channel_X
      id = id.replace(/^tg_tg_channel_/, 'telegram_channel_');
      // tg_tg_group_X → telegram_chat_X
      id = id.replace(/^tg_tg_group_/, 'telegram_chat_');
      // max_max_chat_X → max_chat_X
      id = id.replace(/^max_max_chat_/, 'max_chat_');
      return id !== t.id ? { ...t, id } : t;
    });
    return { ...post, targets: migratedTargets };
  });
};

const loadPostsFromStorage = async () => {
  try {
    const result = await getStorage(POSTS_STORAGE_KEY);
    if (result) {
      const migrated = migratePostTargets(result);
      console.log('[AppContext] Посты успешно загружены из storage:', migrated.length);
      return migrated;
    }
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки постов из storage:', error);
  }
  return null;
};

const savePostsToStorage = async (posts) => {
  try {
    await setStorage(POSTS_STORAGE_KEY, posts);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения постов в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения постов
const savePostsToStorageDebouncedFn = debounce(savePostsToStorage, 1000);

const loadVkAccountFromStorage = async () => {
  try {
    const result = await getStorage(VK_ACCOUNT_STORAGE_KEY, {
      connected: false,
      user: null,
      token: null
    });
    console.log('[AppContext] VK аккаунт загружен из storage:', { connected: result.connected });
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки VK аккаунта из storage:', error);
    return { connected: false, user: null, token: null };
  }
};

const saveVkAccountToStorage = async (vkAccount) => {
  try {
    await setStorage(VK_ACCOUNT_STORAGE_KEY, vkAccount);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения VK аккаунта в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения VK аккаунта
const saveVkAccountToStorageDebouncedFn = debounce(saveVkAccountToStorage, 1000);

const loadVkTargetsFromStorage = async () => {
  try {
    const result = await getStorage(VK_TARGETS_STORAGE_KEY, []);
    console.log('[AppContext] VK targets загружены из storage:', result.length);
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки VK targets из storage:', error);
    return [];
  }
};

const saveVkTargetsToStorage = async (targets) => {
  try {
    await setStorage(VK_TARGETS_STORAGE_KEY, targets);
    console.log('[VK] Targets saved');
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения VK targets в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения VK targets
const saveVkTargetsToStorageDebouncedFn = debounce(saveVkTargetsToStorage, 1000);

const loadTelegramAccountFromStorage = async () => {
  try {
    const result = await getStorage(TELEGRAM_ACCOUNT_STORAGE_KEY, {
      connected: false,
      bot: null,
      token: null
    });
    console.log('[AppContext] Telegram аккаунт загружен из storage:', { connected: result.connected });
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки Telegram аккаунта из storage:', error);
    return { connected: false, bot: null, token: null };
  }
};

const saveTelegramAccountToStorage = async (telegramAccount) => {
  try {
    await setStorage(TELEGRAM_ACCOUNT_STORAGE_KEY, telegramAccount);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения Telegram аккаунта в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения Telegram аккаунта
const saveTelegramAccountToStorageDebouncedFn = debounce(saveTelegramAccountToStorage, 1000);

const loadTelegramTargetsFromStorage = async () => {
  try {
    const result = await getStorage(TELEGRAM_TARGETS_STORAGE_KEY, []);
    console.log('[AppContext] Telegram targets загружены из storage:', result.length);
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки Telegram targets из storage:', error);
    return [];
  }
};

const saveTelegramTargetsToStorage = async (targets) => {
  try {
    await setStorage(TELEGRAM_TARGETS_STORAGE_KEY, targets);
    console.log('[Telegram] Targets saved');
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения Telegram targets в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения Telegram targets
const saveTelegramTargetsToStorageDebouncedFn = debounce(saveTelegramTargetsToStorage, 1000);

const loadOkAccountFromStorage = async () => {
  try {
    const result = await getStorage(OK_ACCOUNT_STORAGE_KEY, {
      connected: false,
      user: null,
      token: null
    });
    console.log('[AppContext] OK аккаунт загружен из storage:', { connected: result.connected });
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки OK аккаунта из storage:', error);
    return { connected: false, user: null, token: null };
  }
};

const saveOkAccountToStorage = async (okAccount) => {
  try {
    await setStorage(OK_ACCOUNT_STORAGE_KEY, okAccount);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения OK аккаунта в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения OK аккаунта
const saveOkAccountToStorageDebouncedFn = debounce(saveOkAccountToStorage, 1000);

const loadOkTargetsFromStorage = async () => {
  try {
    const result = await getStorage(OK_TARGETS_STORAGE_KEY, []);
    console.log('[AppContext] OK targets загружены из storage:', result.length);
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки OK targets из storage:', error);
    return [];
  }
};

const saveOkTargetsToStorage = async (targets) => {
  try {
    await setStorage(OK_TARGETS_STORAGE_KEY, targets);
    if (targets.length > 0) {
      console.log('[OK] Targets saved');
    } else {
      console.log('[OK] Targets cleared (OK не авторизован)');
    }
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения OK targets в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения OK targets
const saveOkTargetsToStorageDebouncedFn = debounce(saveOkTargetsToStorage, 1000);

const loadMaxAccountFromStorage = async () => {
  try {
    const result = await getStorage(MAX_ACCOUNT_STORAGE_KEY, {
      connected: false,
      bot: null,
      token: null
    });
    console.log('[AppContext] MAX аккаунт загружен из storage:', { connected: result.connected });
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки MAX аккаунта из storage:', error);
    return { connected: false, bot: null, token: null };
  }
};

const saveMaxAccountToStorage = async (maxAccount) => {
  try {
    await setStorage(MAX_ACCOUNT_STORAGE_KEY, maxAccount);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения MAX аккаунта в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения MAX аккаунта
const saveMaxAccountToStorageDebouncedFn = debounce(saveMaxAccountToStorage, 1000);

const migrateMaxTargets = (targets) => {
  if (!Array.isArray(targets)) return targets;
  return targets.map(t => {
    if (!t.id) return t;
    // max_max_chat_X → max_chat_X, max_max_group_X → max_group_X
    const fixed = t.id.replace(/^max_(max_(?:chat|group)_)/, '$1');
    return fixed !== t.id ? { ...t, id: fixed } : t;
  });
};

const loadMaxTargetsFromStorage = async () => {
  try {
    const result = await getStorage(MAX_TARGETS_STORAGE_KEY, []);
    const migrated = migrateMaxTargets(result);
    console.log('[AppContext] MAX targets загружены из storage:', migrated.length);
    if (JSON.stringify(migrated) !== JSON.stringify(result)) {
      await setStorage(MAX_TARGETS_STORAGE_KEY, migrated);
    }
    return migrated;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки MAX targets из storage:', error);
    return [];
  }
};

const saveMaxTargetsToStorage = async (targets) => {
  try {
    await setStorage(MAX_TARGETS_STORAGE_KEY, targets);
    if (targets.length > 0) {
      console.log('[MAX] Targets saved');
    } else {
      console.log('[MAX] Targets cleared (MAX не авторизован)');
    }
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения MAX targets в storage:', error);
  }
};

// ✅ ОПТИМИЗАЦИЯ: Debounced версия для сохранения MAX targets
const saveMaxTargetsToStorageDebouncedFn = debounce(saveMaxTargetsToStorage, 1000);

// --- ПРОВАЙДЕР КОНТЕКСТА ---
export const AppProvider = ({ children }) => {
  const [currentScreen, setCurrentScreen] = useState('dashboard');
  const [appInfo, setAppInfo] = useState(null);
  const [posts, setPosts] = useState(mockPosts);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [currentPostId, setCurrentPostId] = useState(null);
  const [currentPost, setCurrentPost] = useState(null);
  const [savedPostId, setSavedPostId] = useState(null);
  const [isPublishing, setIsPublishing] = useState(false);
  
  const [vkAccount, setVkAccount] = useState({ connected: false, user: null, token: null });
  const [vkTargets, setVkTargets] = useState([]);
  const [telegramAccount, setTelegramAccount] = useState({ connected: false, bot: null, token: null });
  const [telegramTargets, setTelegramTargets] = useState([]);
  const [okAccount, setOkAccount] = useState({ connected: false, user: null, token: null });
  const [okTargets, setOkTargets] = useState([]);
  const [maxAccount, setMaxAccount] = useState({ connected: false, bot: null, token: null });
  const [maxTargets, setMaxTargets] = useState([]);

  // --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ---
  const prepareAttachments = async (postId) => {
    const post = posts.find(p => p.id === postId);
    if (!post) {
      console.error(`[AppContext] Пост с ID ${postId} не найден`);
      return;
    }

    const attachments = post.attachments || [];
    if (attachments.length === 0) {
      console.log(`[AppContext] У поста ${postId} нет attachments для конвертации`);
      return;
    }

    try {
      const result = await window.electronAPI.converter.prepare(postId, attachments);
      if (result.success) {
        setPosts(prevPosts =>
          prevPosts.map(p =>
            p.id === postId ? { ...p, attachments: result.attachments } : p
          )
        );
      }
    } catch (error) {
      console.error(`[AppContext] Ошибка при вызове конвертера:`, error);
    }
  };

  const updatePostStatus = async (postId, status) => {
    setPosts(prevPosts =>
      prevPosts.map(p => p.id === postId ? { ...p, status } : p)
    );
    if (status === 'ready') await prepareAttachments(postId);
  };

  const createPost = (postData) => {
    const newPost = {
      id: `post_${Date.now()}`,
      ...postData,
      status: 'draft',
      scheduledAt: null,
      attachments: postData.attachments || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setPosts(prevPosts => [...prevPosts, newPost]);
    setSavedPostId(newPost.id);
    return newPost;
  };

  const deletePost = (postId) => {
    setPosts(prevPosts => prevPosts.filter(p => p.id !== postId));
  };

  const deleteScheduledPost = async (postId) => {
    if (!window.electronAPI?.scheduler) {
      return { success: false, error: 'Scheduler API not available' };
    }
    try {
      const result = await window.electronAPI.scheduler.deletePost(postId);
      if (result.success) {
        await syncPostsWithScheduler();
        setPosts(prevPosts => prevPosts.filter(p => p.id !== postId));
      }
      return result;
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const openPost = (postId) => {
    const post = posts.find(p => p.id === postId);
    if (post) {
      setCurrentPostId(postId);
      setSavedPostId(postId);
      setCurrentPost({ ...post });
      setCurrentScreen('posts');
    }
  };

  const createEmptyPost = () => {
    const emptyPost = {
      id: null,
      title: '',
      content: '',
      status: 'draft',
      scheduledAt: null,
      attachments: [],
      createdAt: null,
      updatedAt: null
    };
    setCurrentPostId(null);
    setCurrentPost(emptyPost);
    setSavedPostId(null);
    setCurrentScreen('posts');
  };

  const updateCurrentPost = (data, postId = null) => {
    setCurrentPost(prev => {
      if (!prev) return data;
      return { ...prev, ...data, updatedAt: new Date().toISOString() };
    });
    
    const targetPostId = postId || savedPostId || currentPostId;
    if (targetPostId) {
      setPosts(prevPosts =>
        prevPosts.map(p =>
          p.id === targetPostId ? { ...p, ...data, updatedAt: new Date().toISOString() } : p
        )
      );
    }
  };

  const resetCurrentPost = () => {
    setCurrentPostId(null);
    setCurrentPost(null);
  };

  const syncPostsWithScheduler = useCallback(async () => {
    if (!window.electronAPI?.scheduler) return;
    try {
      const validPosts = posts.filter(post => post && post.id && post.status);
      await window.electronAPI.scheduler.updatePosts(validPosts);
    } catch (error) {
      console.error('[AppContext] Ошибка синхронизации с scheduler:', error);
    }
  }, [posts]);

  const getPostFromDB = async (postId) => {
    if (!window.electronAPI?.posts) return null;
    try {
      const result = await window.electronAPI.posts.get(postId);
      return result.success ? result.post : null;
    } catch (error) {
      return null;
    }
  };

  // --- VK ФУНКЦИИ ---
  const loadVkGroupsAndCreateTargets = useCallback(async () => {
    if (!window.electronAPI?.vk || !vkAccount.user?.id) return;
    try {
      const result = await window.electronAPI.vk.getGroups();
      if (!result.success) return;

      const newTargets = [];
      if (vkAccount.user?.id) {
        newTargets.push({
          id: `vk_user_${vkAccount.user.id}`,
          provider: 'vk',
          type: 'vk_user',
          ownerId: Number(vkAccount.user.id),
          name: vkAccount.user.name || 'Личная страница',
          avatar: vkAccount.user.avatar || null,
          active: true
        });
      }
      
      result.groups.forEach(group => {
        newTargets.push({
          id: `vk_group_${group.id}`,
          provider: 'vk',
          type: 'vk_group',
          ownerId: -Number(group.id),
          name: group.name,
          avatar: group.photo200 || group.photo100 || null,
          active: true
        });
      });
      
      setVkTargets(newTargets);
    } catch (error) {
      console.error('[AppContext] Ошибка при загрузке групп VK:', error);
    }
  }, [vkAccount]);

  const toggleVkTarget = (targetId) => {
    setVkTargets(prevTargets =>
      prevTargets.map(target =>
        target.id === targetId ? { ...target, active: !target.active } : target
      )
    );
  };

  const updateVkTargets = (targets) => {
    setVkTargets(targets);
  };

  // --- TELEGRAM ФУНКЦИИ ---
  const setTelegramBotToken = async (token) => {
    if (!window.electronAPI?.telegram) {
      return { success: false, error: 'Telegram API not available' };
    }
    try {
      const result = await window.electronAPI.telegram.setToken(token);
      if (result.success) {
        setTelegramAccount({
          connected: true,
          bot: { id: result.botId, name: result.botName },
          token: null
        });
        // ✅ ИСПРАВЛЕНИЕ: Загружаем чаты после установки токена
        setTimeout(() => loadTelegramChatsAndCreateTargets(), 500);
      }
      return result;
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const loadTelegramChatsAndCreateTargets = useCallback(async () => {
    if (!window.electronAPI?.telegram) {
      console.error('[AppContext] Telegram API недоступен');
      return;
    }
    try {
      console.log('[AppContext] Вызов window.electronAPI.telegram.getChats()...');
      const result = await window.electronAPI.telegram.getChats();
      console.log('[AppContext] Telegram getChats результат:', JSON.stringify(result, null, 2));
      
      if (!result.success) {
        console.error('[AppContext] Ошибка Telegram getChats():', result.error);
        return;
      }
      
      if (!result.chats || result.chats.length === 0) {
        console.warn('[AppContext] Telegram getChats() вернул пустой массив.');
        console.warn('[AppContext] ПРИЧИНА: Бот не получил сообщений из чатов/каналов');
        console.warn('[AppContext] РЕШЕНИЕ:');
        console.warn('[AppContext] 1. Добавьте бота @Ect24autoposts_bot в канал/группу как АДМИНИСТРАТОР');
        console.warn('[AppContext] 2. Отправьте тестовое сообщение в канал/группу');
        console.warn('[AppContext] 3. Перезагрузите список чатов в приложении');
        return;
      }
      
      console.log(`[AppContext] Получено ${result.chats.length} чатов Telegram`);

      const newTargets = result.chats.map(chat => {
        const type = chat.type === 'channel' ? TARGET_TYPES.TELEGRAM_CHANNEL : TARGET_TYPES.TELEGRAM_CHAT;
        return {
          id: `${type}_${chat.id}`,
          provider: 'telegram',
          type,
          targetId: Number(chat.id),
          chatId: Number(chat.id),
          name: chat.title,
          avatar: null,
          active: chat.canPost
        };
      });

      console.log('[AppContext] Создано Telegram targets:', newTargets.length);
      setTelegramTargets(newTargets);
    } catch (error) {
      console.error('[AppContext] Ошибка при загрузке чатов Telegram:', error);
    }
  }, []);

  const addTelegramChatById = async (chatId) => {
    if (!window.electronAPI?.telegram) {
      return { success: false, error: 'Telegram API недоступен' };
    }
    try {
      const result = await window.electronAPI.telegram.getChatById(chatId);
      if (!result.success) return result;

      const chat = result.chat;
      const targetType = chat.type === 'channel' ? TARGET_TYPES.TELEGRAM_CHANNEL : TARGET_TYPES.TELEGRAM_CHAT;
      const newTarget = {
        id: `${targetType}_${chat.id}`,
        provider: 'telegram',
        type: targetType,
        targetId: chat.id,
        chatId: Number(chat.id),
        name: chat.title,
        avatar: null,
        active: chat.canPost
      };

      if (telegramTargets.find(t => t.id === newTarget.id)) {
        return { success: false, error: 'Чат уже добавлен' };
      }

      setTelegramTargets(prevTargets => [...prevTargets, newTarget]);
      return { success: true, target: newTarget };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const toggleTelegramTarget = (targetId) => {
    setTelegramTargets(prevTargets =>
      prevTargets.map(target =>
        target.id === targetId ? { ...target, active: !target.active } : target
      )
    );
  };

  const updateTelegramTargets = (targets) => {
    setTelegramTargets(targets);
  };

  // --- TELEGRAM PUBLISH ---
  const telegramPublish = async (postId, postData = null) => {
    if (!window.electronAPI?.telegram) {
      return { success: false, error: 'Telegram API not available' };
    }

    try {
      let post = postData || posts.find(p => p.id === postId);
      if (!post) return { success: false, error: 'Post not found' };

      const telegramTargets = (post.targets || []).filter(t =>
        (t.platform === 'telegram' || t.provider === 'telegram') &&
        (t.canPost ?? t.active ?? true)
      );

      if (telegramTargets.length === 0) {
        return { success: false, error: 'No Telegram targets specified' };
      }

      const validAttachments = (post.attachments || []).filter(att => att.path);

      const filteredPost = {
        id: post.id,
        title: post.title,
        content: post.content,
        scheduledAt: post.scheduledAt,
        status: post.status,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        targets: telegramTargets,
        attachments: validAttachments
      };

      const serializedPost = serializePostForIPC(filteredPost);
      const result = await window.electronAPI.telegram.publish(postId, serializedPost);

      if (result.success) {
        setPosts(prev => prev.map(p => 
          p.id === postId ? { ...p, status: 'published', publishedAt: new Date().toISOString() } : p
        ));
      }

      return result;
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // --- OK ФУНКЦИИ ---
  const loadOkGroupsAndCreateTargets = useCallback(async () => {
    if (!window.electronAPI?.ok || !okAccount.connected || !okAccount.user?.id) {
      setOkTargets([]);
      return;
    }
    try {
      const result = await window.electronAPI.ok.getGroups();
      if (!result.success || !result.groups) return;

      const newTargets = [];
      if (okAccount.user?.id) {
        newTargets.push({
          id: `ok_user_${okAccount.user.id}`,
          provider: 'ok',
          type: 'ok_user',
          targetId: String(okAccount.user.id),
          name: okAccount.user.name || 'Личная страница',
          avatar: okAccount.user.avatar || null,
          active: true
        });
      }
      
      result.groups.forEach(group => {
        newTargets.push({
          id: `ok_group_${group.id}`,
          provider: 'ok',
          type: 'ok_group',
          targetId: String(group.id),
          name: group.name,
          avatar: group.avatar || null,
          active: group.canPost
        });
      });
      
      setOkTargets(newTargets);
    } catch (error) {
      console.error('[AppContext] Ошибка при загрузке групп OK:', error);
    }
  }, [okAccount]);

  const toggleOkTarget = (targetId) => {
    setOkTargets(prevTargets =>
      prevTargets.map(target =>
        target.id === targetId ? { ...target, active: !target.active } : target
      )
    );
  };

  const updateOkTargets = (targets) => {
    setOkTargets(targets);
  };

  const okPublish = async (postId, postData = null) => {
    if (!window.electronAPI?.ok) {
      return { success: false, error: 'OK API not available' };
    }
    // Реализация OK публикации
    return { success: false, error: 'OK publish not implemented' };
  };

  // --- MAX ФУНКЦИИ ---
  const loadMaxChatsAndCreateTargets = useCallback(async () => {
    if (!window.electronAPI?.max || !maxAccount.connected || !maxAccount.bot?.id) return;
    
    try {
      const publishableResult = await window.electronAPI.accounts.getPublishable();
      const newTargets = [];

      if (maxAccount.connected && maxAccount.bot?.id) {
        const maxAccountData = publishableResult.success && publishableResult.accounts
          ? publishableResult.accounts.find(acc => acc.platform === 'max' && acc.type === 'bot')
          : null;

        if (maxAccountData?.can_publish && maxAccountData?.is_active) {
          newTargets.push({
            id: `max_bot_${maxAccountData.external_id}`,
            provider: 'max',
            platform: 'max',
            type: 'max_bot',
            externalId: maxAccountData.external_id,
            name: maxAccountData.firstName || maxAccount.bot.name || 'MAX Бот',
            avatar: null,
            active: true
          });
        }
      }

      console.log('[AppContext] Вызов window.electronAPI.max.getChats()...');
      const result = await window.electronAPI.max.getChats();
      console.log('[AppContext] MAX getChats результат:', JSON.stringify(result, null, 2));
      
      if (!result.success) {
        console.error('[AppContext] Ошибка MAX getChats():', result.error);
        return;
      }
      
      if (!result.chats || result.chats.length === 0) {
        console.warn('[AppContext] MAX getChats() вернул пустой массив.');
        console.warn('[AppContext] Проверьте логи main process для детальной информации.');
        return;
      }
      
      console.log(`[AppContext] Получено ${result.chats.length} чатов MAX`);
      result.chats.forEach(chat => {
          const targetType = chat.type === 'group' ? 'max_group' : 'max_chat';
          newTargets.push({
            id: `${targetType}_${chat.chat_id}`,
            provider: 'max',
            platform: 'max',
            type: targetType,
            chatId: String(chat.chat_id),
            name: chat.name || chat.title || `Чат ${chat.chat_id}`,
            avatar: null,
            active: true,
            canPost: chat.canPost !== undefined ? chat.canPost : true
          });
        });
      
      setMaxTargets(newTargets);
    } catch (error) {
      console.error('[AppContext] Ошибка при загрузке чатов MAX:', error);
    }
  }, [maxAccount.connected, maxAccount.bot?.id]);

  const toggleMaxTarget = (targetId) => {
    setMaxTargets(prevTargets =>
      prevTargets.map(target =>
        target.id === targetId ? { ...target, active: !target.active } : target
      )
    );
  };

  const updateMaxTargets = (targets) => {
    setMaxTargets(targets);
  };

  // --- MAX PUBLISH ---
  const maxPublish = async (postId, postData = null) => {
    if (!window.electronAPI?.max) {
      return { success: false, error: 'MAX API not available' };
    }

    try {
      let post = postData || posts.find(p => p.id === postId);
      if (!post) return { success: false, error: 'Post not found' };

      const maxTargets = (post.targets || []).filter(t => 
        (t.platform === 'max' || t.provider === 'max' || t.type?.startsWith('max_')) &&
        (t.canPost ?? t.active ?? true) &&
        (t.chatId || t.externalId)
      );

      if (maxTargets.length === 0) {
        return { success: false, error: 'No MAX targets specified' };
      }

      const validAttachments = (post.attachments || []).filter(att => att.path);

      const filteredPost = {
        id: post.id,
        title: post.title,
        content: post.content,
        scheduledAt: post.scheduledAt,
        status: post.status,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        targets: maxTargets,
        attachments: validAttachments
      };

      const serializedPost = serializePostForIPC(filteredPost);
      const result = await window.electronAPI.max.publish(postId, serializedPost);

      if (result.success) {
        setPosts(prev => prev.map(p => 
          p.id === postId ? { ...p, status: 'published', publishedAt: new Date().toISOString() } : p
        ));
      }

      return result;
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // --- VK PUBLISH ---
  const vkPublish = async (postId, postData = null) => {
    if (!window.electronAPI?.vk) {
      return { success: false, error: 'VK API not available' };
    }

    try {
      let post = postData || posts.find(p => p.id === postId);
      if (!post) return { success: false, error: 'Post not found' };

      const vkTargets = (post.targets || []).filter(t => 
        (t.platform === 'vk' || t.provider === 'vk' || t.type?.startsWith('vk_')) &&
        (t.canPost ?? t.active ?? true) &&
        t.ownerId
      );

      if (vkTargets.length === 0) {
        return { success: false, error: 'No VK targets specified' };
      }

      const filteredPost = {
        id: post.id,
        title: post.title,
        content: post.content,
        scheduledAt: post.scheduledAt,
        status: post.status,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        targets: vkTargets,
        attachments: post.attachments || []
      };

      const serializedPost = serializePostForIPC(filteredPost);
      const result = await window.electronAPI.vk.publish(postId, serializedPost);

      if (result.success) {
        setPosts(prev => prev.map(p => 
          p.id === postId ? { ...p, status: 'published', publishedAt: new Date().toISOString() } : p
        ));
      }

      return result;
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // ---------- ЭФФЕКТЫ ----------
  
  // Загрузка начальных данных
  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const storedPosts = await loadPostsFromStorage();
        if (storedPosts) {
          setPosts(storedPosts);
          // Сохраняем обратно (с применёнными миграциями)
          await savePostsToStorage(storedPosts);
        }

        const storedVkAccount = await loadVkAccountFromStorage();
        if (storedVkAccount) setVkAccount(storedVkAccount);

        const storedVkTargets = await loadVkTargetsFromStorage();
        if (storedVkTargets?.length) setVkTargets(storedVkTargets);

        const storedTelegramAccount = await loadTelegramAccountFromStorage();
        if (storedTelegramAccount) setTelegramAccount(storedTelegramAccount);

        const storedTelegramTargets = await loadTelegramTargetsFromStorage();
        if (storedTelegramTargets?.length) setTelegramTargets(storedTelegramTargets);

        const storedOkAccount = await loadOkAccountFromStorage();
        if (storedOkAccount) setOkAccount(storedOkAccount);

        const storedOkTargets = await loadOkTargetsFromStorage();
        if (storedOkTargets?.length) setOkTargets(storedOkTargets);

        const storedMaxAccount = await loadMaxAccountFromStorage();
        if (storedMaxAccount) setMaxAccount(storedMaxAccount);

        const storedMaxTargets = await loadMaxTargetsFromStorage();
        if (storedMaxTargets?.length) setMaxTargets(storedMaxTargets);
      } catch (error) {
        console.error('[AppContext] Ошибка загрузки начальных данных:', error);
      } finally {
        setIsInitialLoad(false);
      }
    };

    loadInitialData();
  }, []);

  // Сохранение постов
  useEffect(() => {
    if (!isInitialLoad) {
      savePostsToStorageDebouncedFn(posts);
    }
  }, [posts, isInitialLoad]);

  // ✅ ОПТИМИЗАЦИЯ: Debounced сохранение аккаунтов и targets
  useEffect(() => { saveVkAccountToStorageDebouncedFn(vkAccount); }, [vkAccount]);
  useEffect(() => { saveVkTargetsToStorageDebouncedFn(vkTargets); }, [vkTargets]);
  useEffect(() => { saveTelegramAccountToStorageDebouncedFn(telegramAccount); }, [telegramAccount]);
  useEffect(() => { saveTelegramTargetsToStorageDebouncedFn(telegramTargets); }, [telegramTargets]);
  useEffect(() => { saveOkAccountToStorageDebouncedFn(okAccount); }, [okAccount]);
  useEffect(() => { saveOkTargetsToStorageDebouncedFn(okTargets); }, [okTargets]);
  useEffect(() => { saveMaxAccountToStorageDebouncedFn(maxAccount); }, [maxAccount.connected, maxAccount.bot?.id, maxAccount.token]);
  useEffect(() => { saveMaxTargetsToStorageDebouncedFn(maxTargets); }, [maxTargets.length]);

  // Загрузка групп при авторизации
  useEffect(() => {
    if (vkAccount.connected && vkAccount.user?.id) {
      loadVkGroupsAndCreateTargets();
    } else {
      setVkTargets(prev => prev.map(t => ({ ...t, active: false })));
    }
  }, [vkAccount.connected, vkAccount.user?.id]);

  // ✅ ИСПРАВЛЕНИЕ: Проверка статуса Telegram при загрузке приложения
  useEffect(() => {
    const checkTelegramStatus = async () => {
      if (!window.electronAPI?.telegram) return;
      try {
        const status = await window.electronAPI.telegram.getStatus();
        console.log('[AppContext] Проверка статуса Telegram:', status);
        
        if (status.authorized && status.botId) {
          // Telegram авторизован - обновляем аккаунт
          setTelegramAccount({
            connected: true,
            bot: { id: status.botId, name: status.botName },
            token: null
          });
          console.log('[AppContext] Telegram авторизован, загрузка чатов...');
          loadTelegramChatsAndCreateTargets();
        } else {
          // Telegram не авторизован - очищаем targets
          setTelegramTargets(prev => prev.map(t => ({ ...t, active: false })));
        }
      } catch (error) {
        console.error('[AppContext] Ошибка проверки статуса Telegram:', error);
      }
    };

    // Проверяем статус только если из storage загружено connected: false
    if (!telegramAccount.connected) {
      checkTelegramStatus();
    } else if (telegramAccount.connected && telegramAccount.bot?.id) {
      console.log('[AppContext] Загрузка чатов Telegram...');
      loadTelegramChatsAndCreateTargets();
    }
  }, []); // Пустой массив - выполняется только один раз при монтировании

  // ✅ ИСПРАВЛЕНИЕ: Проверка статуса MAX при загрузке приложения
  useEffect(() => {
    if (telegramAccount.connected && telegramAccount.bot?.id) {
      console.log('[AppContext] Загрузка чатов Telegram...');
      loadTelegramChatsAndCreateTargets();
    } else {
      setTelegramTargets(prev => prev.map(t => ({ ...t, active: false })));
    }
  }, [telegramAccount.connected, telegramAccount.bot?.id]);

  useEffect(() => {
    if (okAccount.connected && okAccount.user?.id) {
      loadOkGroupsAndCreateTargets();
    } else {
      setOkTargets(prev => prev.map(t => ({ ...t, active: false })));
    }
  }, [okAccount.connected, okAccount.user?.id]);

  // ✅ ИСПРАВЛЕНИЕ: Проверка статуса MAX при загрузке приложения
  useEffect(() => {
    const checkMaxStatus = async () => {
      if (!window.electronAPI?.max) return;
      try {
        const status = await window.electronAPI.max.getStatus();
        console.log('[AppContext] Проверка статуса MAX:', status);
        
        if (status.authorized && status.botId) {
          // MAX авторизован - обновляем аккаунт
          setMaxAccount({
            connected: true,
            bot: { id: status.botId, name: status.botName },
            token: null
          });
          console.log('[AppContext] MAX авторизован, загрузка чатов...');
          loadMaxChatsAndCreateTargets();
        } else {
          // MAX не авторизован - очищаем targets
          setMaxTargets(prev => prev.map(t => ({ ...t, active: false })));
        }
      } catch (error) {
        console.error('[AppContext] Ошибка проверки статуса MAX:', error);
      }
    };

    // Проверяем статус только если из storage загружено connected: false
    if (!maxAccount.connected) {
      checkMaxStatus();
    } else if (maxAccount.connected && maxAccount.bot?.id) {
      console.log('[AppContext] Загрузка чатов MAX...');
      loadMaxChatsAndCreateTargets();
    }
  }, []); // Пустой массив - выполняется только один раз при монтировании

  // Синхронизация с scheduler
  const debouncedSync = useMemo(
    () => debounce(syncPostsWithScheduler, 1000),
    [syncPostsWithScheduler]
  );

  useEffect(() => {
    if (!isInitialLoad) {
      debouncedSync();
    }
    return () => debouncedSync.cancel?.();
  }, [debouncedSync, isInitialLoad]);

  // Подписка на события scheduler
  useEffect(() => {
    if (!window.electronAPI?.scheduler) return;
    
    const unsubscribe = window.electronAPI.scheduler.onPostReady((data) => {
      setPosts(prev => prev.map(p =>
        p.id === data.postId ? { ...p, status: data.status } : p
      ));
    });
    
    return () => unsubscribe?.();
  }, []);

  const value = {
    currentScreen, setCurrentScreen,
    appInfo, setAppInfo,
    posts, setPosts,
    currentPostId, setCurrentPostId,
    currentPost, savedPostId,
    isPublishing, setIsPublishing,
    prepareAttachments, updatePostStatus,
    createPost, deletePost, deleteScheduledPost,
    openPost, createEmptyPost, updateCurrentPost, resetCurrentPost,
    syncPostsWithScheduler, getPostFromDB,
    vkAccount, setVkAccount, vkTargets,
    loadVkGroupsAndCreateTargets, toggleVkTarget, updateVkTargets, vkPublish,
    telegramAccount, setTelegramAccount, telegramTargets,
    setTelegramBotToken, loadTelegramChatsAndCreateTargets, addTelegramChatById,
    toggleTelegramTarget, updateTelegramTargets, telegramPublish,
    okAccount, setOkAccount, okTargets,
    loadOkGroupsAndCreateTargets, toggleOkTarget, updateOkTargets, okPublish,
    maxAccount, setMaxAccount, maxTargets,
    loadMaxChatsAndCreateTargets, toggleMaxTarget, updateMaxTargets, maxPublish
  };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
};
