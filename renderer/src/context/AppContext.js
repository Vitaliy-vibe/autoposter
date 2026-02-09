import React, { createContext, useContext, useState, useEffect } from 'react';
import { getStorage, setStorage } from '../utils/storage';
import { serializePostForIPC } from '../utils/ipc-serializer';

// Создаем контекст приложения
const AppContext = createContext(null);

// Хук для использования контекста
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
    status: 'draft', // 'draft' | 'scheduled' | 'ready' | 'published'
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
        // Поля для конвертации
        prepared: false,
        preparedAt: null,
        prepareStatus: 'idle' // 'idle' | 'processing' | 'done' | 'error'
      },
      {
        id: 'att_002',
        type: 'image',
        name: 'image.png',
        path: '/path/to/image.png',
        url: 'https://example.com/image.png',
        size: 2048000,
        width: 800,
        height: 600,
        duration: undefined,
        mimeType: 'image/png',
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

// Функция для загрузки постов из storage (через универсальный storage API)
const loadPostsFromStorage = async () => {
  try {
    const result = await getStorage(POSTS_STORAGE_KEY);
    if (result) {
      return result;
    }
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки постов из storage:', error);
  }
  return null;
};

// Функция для сохранения постов в storage (через универсальный storage API)
const savePostsToStorage = async (posts) => {
  try {
    await setStorage(POSTS_STORAGE_KEY, posts);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения постов в storage:', error);
  }
};

// Функция для загрузки VK аккаунта из storage (через универсальный storage API)
const loadVkAccountFromStorage = async () => {
  try {
    const result = await getStorage(VK_ACCOUNT_STORAGE_KEY, {
      connected: false,
      user: null,
      token: null
    });
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки VK аккаунта из storage:', error);
    return {
      connected: false,
      user: null,
      token: null
    };
  }
};

// Функция для сохранения VK аккаунта в storage (через универсальный storage API)
const saveVkAccountToStorage = async (vkAccount) => {
  try {
    await setStorage(VK_ACCOUNT_STORAGE_KEY, vkAccount);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения VK аккаунта в storage:', error);
  }
};

// Функция для загрузки VK targets из storage (через универсальный storage API)
const loadVkTargetsFromStorage = async () => {
  try {
    const result = await getStorage(VK_TARGETS_STORAGE_KEY, []);
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки VK targets из storage:', error);
    return [];
  }
};

// Функция для сохранения VK targets в storage (через универсальный storage API)
const saveVkTargetsToStorage = async (targets) => {
  try {
    await setStorage(VK_TARGETS_STORAGE_KEY, targets);
    console.log('[VK] Targets saved');
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения VK targets в storage:', error);
  }
};

// Функция для загрузки Telegram аккаунта из storage (через универсальный storage API)
const loadTelegramAccountFromStorage = async () => {
  try {
    const result = await getStorage(TELEGRAM_ACCOUNT_STORAGE_KEY, {
      connected: false,
      bot: null,
      token: null
    });
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки Telegram аккаунта из storage:', error);
    return {
      connected: false,
      bot: null,
      token: null
    };
  }
};

// Функция для сохранения Telegram аккаунта в storage (через универсальный storage API)
const saveTelegramAccountToStorage = async (telegramAccount) => {
  try {
    await setStorage(TELEGRAM_ACCOUNT_STORAGE_KEY, telegramAccount);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения Telegram аккаунта в storage:', error);
  }
};

// Функция для загрузки Telegram targets из storage (через универсальный storage API)
const loadTelegramTargetsFromStorage = async () => {
  try {
    const result = await getStorage(TELEGRAM_TARGETS_STORAGE_KEY, []);
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки Telegram targets из storage:', error);
    return [];
  }
};

// Функция для сохранения Telegram targets в storage (через универсальный storage API)
const saveTelegramTargetsToStorage = async (targets) => {
  try {
    await setStorage(TELEGRAM_TARGETS_STORAGE_KEY, targets);
    console.log('[Telegram] Targets saved');
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения Telegram targets в storage:', error);
  }
};

// Функция для загрузки OK аккаунта из storage (через универсальный storage API)
const loadOkAccountFromStorage = async () => {
  try {
    const result = await getStorage(OK_ACCOUNT_STORAGE_KEY, {
      connected: false,
      user: null,
      token: null
    });
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки OK аккаунта из storage:', error);
    return {
      connected: false,
      user: null,
      token: null
    };
  }
};

// Функция для сохранения OK аккаунта в storage (через универсальный storage API)
const saveOkAccountToStorage = async (okAccount) => {
  try {
    await setStorage(OK_ACCOUNT_STORAGE_KEY, okAccount);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения OK аккаунта в storage:', error);
  }
};

// Функция для загрузки OK targets из storage (через универсальный storage API)
const loadOkTargetsFromStorage = async () => {
  try {
    const result = await getStorage(OK_TARGETS_STORAGE_KEY, []);
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки OK targets из storage:', error);
    return [];
  }
};

// Функция для сохранения OK targets в storage (через универсальный storage API)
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

// Функция для загрузки MAX аккаунта из storage (через универсальный storage API)
const loadMaxAccountFromStorage = async () => {
  try {
    const result = await getStorage(MAX_ACCOUNT_STORAGE_KEY, {
      connected: false,
      bot: null,
      token: null
    });
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки MAX аккаунта из storage:', error);
    return {
      connected: false,
      bot: null,
      token: null
    };
  }
};

// Функция для сохранения MAX аккаунта в storage (через универсальный storage API)
const saveMaxAccountToStorage = async (maxAccount) => {
  try {
    await setStorage(MAX_ACCOUNT_STORAGE_KEY, maxAccount);
  } catch (error) {
    console.error('[AppContext] Ошибка сохранения MAX аккаунта в storage:', error);
  }
};

// Функция для загрузки MAX targets из storage (через универсальный storage API)
const loadMaxTargetsFromStorage = async () => {
  try {
    const result = await getStorage(MAX_TARGETS_STORAGE_KEY, []);
    return result;
  } catch (error) {
    console.error('[AppContext] Ошибка загрузки MAX targets из storage:', error);
    return [];
  }
};

// Функция для сохранения MAX targets в storage (через универсальный storage API)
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

// Провайдер контекста
export const AppProvider = ({ children }) => {
  const [currentScreen, setCurrentScreen] = useState('dashboard');
  const [appInfo, setAppInfo] = useState(null);
  // Инициализируем посты из storage или используем mock данные
  // Используем mock данные по умолчанию, загрузка из storage происходит в useEffect
  const [posts, setPosts] = useState(mockPosts);
   
   // Текущий редактируемый пост (draft - форма)
   const [currentPostId, setCurrentPostId] = useState(null);
   const [currentPost, setCurrentPost] = useState(null);
   
   // Сохранённый пост (в массиве posts - источник истины для scheduler)
   const [savedPostId, setSavedPostId] = useState(null);
   
   // Флаг, указывающий что пост публикуется
   const [isPublishing, setIsPublishing] = useState(false);
  
  // VK аккаунт - дефолтные значения, загрузка из storage происходит в useEffect
  const [vkAccount, setVkAccount] = useState({
    connected: false,
    user: null,
    token: null
  });
  
  // VK targets (каналы публикации) - пустой массив по умолчанию
  const [vkTargets, setVkTargets] = useState([]);

  // Telegram аккаунт - дефолтные значения, загрузка из storage происходит в useEffect
  const [telegramAccount, setTelegramAccount] = useState({
    connected: false,
    bot: null,
    token: null
  });

  // Telegram targets (каналы публикации) - пустой массив по умолчанию
  const [telegramTargets, setTelegramTargets] = useState([]);

  // OK аккаунт - дефолтные значения, загрузка из storage происходит в useEffect
  const [okAccount, setOkAccount] = useState({
    connected: false,
    user: null,
    token: null
  });

  // OK targets (каналы публикации) - пустой массив по умолчанию
  const [okTargets, setOkTargets] = useState([]);

  // MAX аккаунт - дефолтные значения, загрузка из storage происходит в useEffect
  const [maxAccount, setMaxAccount] = useState({
    connected: false,
    bot: null,
    token: null
  });

  // MAX targets (каналы публикации) - пустой массив по умолчанию
  const [maxTargets, setMaxTargets] = useState([]);

  /**
   * Подготовка attachments для публикации
   * @param {string} postId - ID поста
   */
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

    console.log(`[AppContext] Запуск конвертации для поста ${postId}`);

    try {
      // Вызываем конвертацию через IPC
      const result = await window.electronAPI.converter.prepare(postId, attachments);

      if (result.success) {
        console.log(`[AppContext] Конвертация успешна для поста ${postId}`);
        // Обновляем пост с подготовленными attachments
        setPosts(prevPosts =>
          prevPosts.map(p =>
            p.id === postId
              ? { ...p, attachments: result.attachments }
              : p
          )
        );
      } else {
        console.error(`[AppContext] Ошибка конвертации: ${result.error}`);
      }
    } catch (error) {
      console.error(`[AppContext] Ошибка при вызове конвертера:`, error);
    }
  };

  /**
   * Обновление статуса поста
   * @param {string} postId - ID поста
   * @param {string} status - Новый статус
   */
  const updatePostStatus = async (postId, status) => {
    console.log(`[AppContext] Обновление статуса поста ${postId} на ${status}`);
    
    // Обновляем статус поста
    setPosts(prevPosts =>
      prevPosts.map(p =>
        p.id === postId ? { ...p, status } : p
      )
    );

    // Если статус 'ready', запускаем конвертацию attachments
    if (status === 'ready') {
      await prepareAttachments(postId);
    }
  };

  /**
   * Создание нового поста и сохранение в scheduler
   * @param {Object} postData - Данные нового поста
   */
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
    setSavedPostId(newPost.id); // Запоминаем ID сохранённого поста
    console.log(`[AppContext] Создан и сохранён новый пост: ${newPost.id}`);
    return newPost;
  };

  /**
   * Удаление поста
   * @param {string} postId - ID поста
   */
  const deletePost = (postId) => {
    setPosts(prevPosts => prevPosts.filter(p => p.id !== postId));
    console.log(`[AppContext] Удалён пост: ${postId}`);
  };

  /**
   * Удаление запланированного поста (с синхронизацией с scheduler)
   * @param {string} postId - ID поста
   * @returns {Promise<Object>} - Результат операции { success, error }
   */
  const deleteScheduledPost = async (postId) => {
    if (!window.electronAPI?.scheduler) {
      console.error('[AppContext] Scheduler API недоступен');
      return { success: false, error: 'Scheduler API not available' };
    }

    try {
      console.log(`[AppContext] Удаление запланированного поста: ${postId}`);

      // Удаляем пост через scheduler в main process
      const result = await window.electronAPI.scheduler.deletePost(postId);

      if (result.success) {
        // Синхронизируем состояние с scheduler
        await syncPostsWithScheduler();
        
        // Удаляем пост из renderer state
        setPosts(prevPosts => prevPosts.filter(p => p.id !== postId));
        console.log(`[AppContext] Запланированный пост ${postId} успешно удалён`);
      } else {
        console.error(`[AppContext] Ошибка удаления поста ${postId}:`, result.error);
      }

      return result;
    } catch (error) {
      console.error(`[AppContext] Ошибка при удалении поста ${postId}:`, error);
      return { success: false, error: error.message };
    }
  };

  /**
   * Открытие поста для редактирования
   * @param {string} postId - ID поста
   */
  const openPost = (postId) => {
    const post = posts.find(p => p.id === postId);
    if (post) {
      setCurrentPostId(postId);
      setSavedPostId(postId); // Запоминаем ID сохранённого поста
      setCurrentPost({ ...post });
      setCurrentScreen('posts');
      console.log(`[AppContext] Открыт пост для редактирования: ${postId}`);
    } else {
      console.error(`[AppContext] Пост с ID ${postId} не найден`);
    }
  };

  /**
   * Создание пустого поста (draft)
   */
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
    setSavedPostId(null); // Сбрасываем savedPostId
    setCurrentScreen('posts');
    console.log('[AppContext] Создан пустой draft пост');
  };

  /**
   * Обновление текущего поста (draft)
   * @param {Object} data - Данные для обновления
   * @param {string} postId - ID поста для обновления (опционально)
   */
  const updateCurrentPost = (data, postId = null) => {
    // Обновляем draft пост (currentPost) без сброса текста
    setCurrentPost(prev => {
      if (!prev) return data;
      return { ...prev, ...data, updatedAt: new Date().toISOString() };
    });
    
    // Если пост уже существует в списке (savedPost), обновляем его
    const targetPostId = postId || savedPostId || currentPostId;
    if (targetPostId) {
      setPosts(prevPosts =>
        prevPosts.map(p =>
          p.id === targetPostId ? { ...p, ...data, updatedAt: new Date().toISOString() } : p
        )
      );
    }
  };

  /**
   * Сброс текущего draft поста (но не savedPost)
   */
  const resetCurrentPost = () => {
    setCurrentPostId(null);
    setCurrentPost(null);
    // НЕ сбрасываем savedPostId - сохранённый пост остаётся в scheduler
    console.log('[AppContext] Draft пост сброшен (savedPost сохранён)');
  };

  /**
   * Синхронизация постов с main process (scheduler)
   */
  const syncPostsWithScheduler = async () => {
    if (!window.electronAPI?.scheduler) {
      console.warn('[AppContext] Scheduler API недоступен');
      return;
    }

    try {
      // Фильтруем только валидные посты (с обязательными полями)
      const validPosts = posts.filter(post => {
        return post &&
               post.id &&
               post.title &&
               post.content &&
               post.status &&
               post.createdAt &&
               post.updatedAt;
      });

      console.log(`[AppContext] Синхронизация ${validPosts.length} из ${posts.length} постов с scheduler`);
      await window.electronAPI.scheduler.updatePosts(validPosts);
    } catch (error) {
      console.error('[AppContext] Ошибка синхронизации с scheduler:', error);
    }
  };

  /**
   * Получение поста из базы данных
   * @param {string} postId - ID поста
   * @returns {Promise<Object|null>} - Пост или null
   */
  const getPostFromDB = async (postId) => {
    if (!window.electronAPI?.posts) {
      console.warn('[AppContext] Posts API недоступен');
      return null;
    }

    try {
      const result = await window.electronAPI.posts.get(postId);
      if (result.success) {
        console.log(`[AppContext] Пост получен из БД: ${postId}`);
        return result.post;
      } else {
        console.error(`[AppContext] Ошибка получения поста из БД: ${result.error}`);
        return null;
      }
    } catch (error) {
      console.error('[AppContext] Ошибка при вызове posts.get:', error);
      return null;
    }
  };

  /**
   * Загрузка групп VK и создание targets
   */
  const loadVkGroupsAndCreateTargets = async () => {
    if (!window.electronAPI?.vk) {
      console.warn('[AppContext] VK API недоступен');
      return;
    }

    try {
      console.log('[VK] Загрузка групп...');
      const result = await window.electronAPI.vk.getGroups();

      if (!result.success) {
        console.error('[VK] Ошибка загрузки групп:', result.error);
        return;
      }

      console.log(`[VK] Groups fetched: ${result.groups.length}`);

      // Создаём массив для новых targets
      const newTargets = [];

      // Добавляем target для личной страницы пользователя
      if (vkAccount.user && vkAccount.user.id) {
        const userTarget = {
          id: `vk_user_${vkAccount.user.id}`,
          provider: 'vk',
          type: 'vk_user',
          ownerId: Number(vkAccount.user.id),  // ✅ ДОБАВЛЕНО: явное преобразование в Number
          name: vkAccount.user.name || 'Личная страница',
          avatar: vkAccount.user.avatar || null,
          active: true
        };
        newTargets.push(userTarget);
        console.log('[VK] User target created:', userTarget);
      }

      // Добавляем targets для групп
      result.groups.forEach(group => {
        const groupTarget = {
          id: `vk_group_${group.id}`,
          provider: 'vk',
          type: 'vk_group',
          ownerId: -Number(group.id),  // ✅ ДОБАВЛЕНО: для групп VK ID отрицательный
          name: group.name,
          avatar: group.photo200 || group.photo100 || null,
          active: true
        };
        newTargets.push(groupTarget);
        console.log(`[VK] Group target added: ${group.name}`);
      });

      // Сохраняем targets
      setVkTargets(newTargets);
      console.log('[VK] Created targets with ownerId:', newTargets);
    } catch (error) {
      console.error('[AppContext] Ошибка при загрузке групп VK:', error);
    }
  };

  /**
   * Переключение активности VK target
   * @param {string} targetId - ID target
   */
  const toggleVkTarget = (targetId) => {
    setVkTargets(prevTargets =>
      prevTargets.map(target =>
        target.id === targetId
          ? { ...target, active: !target.active }
          : target
      )
    );
    console.log(`[VK] Target toggled: ${targetId}`);
  };

  /**
   * Обновление VK targets
   * @param {Array} targets - Массив targets
   */
  const updateVkTargets = (targets) => {
    setVkTargets(targets);
    console.log('[VK] Targets updated');
  };

  /**
   * Установка токена Telegram бота
   * @param {string} token - Токен бота от @BotFather
   */
  const setTelegramBotToken = async (token) => {
    if (!window.electronAPI?.telegram) {
      console.error('[AppContext] Telegram API недоступен');
      return { success: false, error: 'Telegram API not available' };
    }

    console.log('[Telegram] Установка токена бота');

    try {
      const result = await window.electronAPI.telegram.setToken(token);

      if (result.success) {
        console.log('[Telegram] Токен установлен успешно', result);
        // Обновляем состояние аккаунта
        setTelegramAccount({
          connected: true,
          bot: {
            id: result.botId,
            name: result.botName
          },
          token: null // Токен не храним в renderer для безопасности
        });
      }

      return result;
    } catch (error) {
      console.error('[AppContext] Ошибка при установке токена Telegram:', error);
      return { success: false, error: error.message };
    }
  };

  /**
   * Загрузка чатов Telegram и создание targets
   */
  const loadTelegramChatsAndCreateTargets = async () => {
    if (!window.electronAPI?.telegram) {
      console.warn('[AppContext] Telegram API недоступен');
      return;
    }

    try {
      console.log('[Telegram] Загрузка чатов...');
      const result = await window.electronAPI.telegram.getChats();

      if (!result.success) {
        console.error('[Telegram] Ошибка загрузки чатов:', result.error);
        return;
      }

      console.log(`[Telegram] Chats fetched: ${result.chats.length}`);

      // Создаём targets из чатов
      const newTargets = result.chats.map(chat => {
        const targetType = chat.type === 'channel' ? 'tg_channel' : 'tg_group';
        return {
          id: `tg_${targetType}_${chat.id}`,
          provider: 'telegram',
          type: targetType,
          targetId: Number(chat.id),  // ✅ ДОБАВЛЕНО: числовой ID чата для Telegram API
          chatId: Number(chat.id),    // ✅ ДОБАВЛЕНО: дублируем как chatId для совместимости с IPC и main process
          name: chat.title,
          avatar: null,
          active: chat.canPost
        };
      });

      // Сохраняем targets
      setTelegramTargets(newTargets);
      console.log('[Telegram] Created targets with targetId:', newTargets);
    } catch (error) {
      console.error('[AppContext] Ошибка при загрузке чатов Telegram:', error);
    }
  };

  /**
   * Добавление Telegram чата вручную по ID
   * @param {number|string} chatId - ID чата
   * @returns {Promise<Object>} Результат добавления { success, error }
   */
  const addTelegramChatById = async (chatId) => {
    if (!window.electronAPI?.telegram) {
      console.warn('[AppContext] Telegram API недоступен');
      return { success: false, error: 'Telegram API недоступен' };
    }

    try {
      console.log('[Telegram] Добавление чата по ID:', chatId);
      const result = await window.electronAPI.telegram.getChatById(chatId);

      if (!result.success) {
        console.error('[Telegram] Ошибка получения чата:', result.error);
        return { success: false, error: result.error };
      }

      const chat = result.chat;

      // Создаём target из чата
      const targetType = chat.type === 'channel' ? 'tg_channel' : 'tg_group';
      const newTarget = {
        id: `tg_${targetType}_${chat.id}`,
        provider: 'telegram',
        type: targetType,
        targetId: chat.id,         // ✅ ДОБАВЛЕНО: числовой ID чата для Telegram API
        chatId: Number(chat.id),   // ✅ ДОБАВЛЕНО: дублируем как chatId для совместимости с IPC
        name: chat.title,
        avatar: null,
        active: chat.canPost
      };

      // Проверяем, нет ли уже такого target
      const existingTarget = telegramTargets.find(t => t.id === newTarget.id);
      if (existingTarget) {
        console.warn('[Telegram] Чат уже добавлен:', chatId);
        return { success: false, error: 'Чат уже добавлен' };
      }

      // Добавляем target
      setTelegramTargets(prevTargets => [...prevTargets, newTarget]);
      console.log('[Telegram] Чат добавлен:', newTarget);
      return { success: true, target: newTarget };
    } catch (error) {
      console.error('[AppContext] Ошибка при добавлении чата Telegram:', error);
      return { success: false, error: error.message };
    }
  };

  /**
   * Переключение активности Telegram target
   * @param {string} targetId - ID target
   */
  const toggleTelegramTarget = (targetId) => {
    setTelegramTargets(prevTargets =>
      prevTargets.map(target =>
        target.id === targetId
          ? { ...target, active: !target.active }
          : target
      )
    );
    console.log(`[Telegram] Target toggled: ${targetId}`);
  };

  /**
   * Обновление Telegram targets
   * @param {Array} targets - Массив targets
   */
  const updateTelegramTargets = (targets) => {
    setTelegramTargets(targets);
    console.log('[Telegram] Targets updated');
  };

  /**
   * Валидация targets перед публикацией
   * Проверяет наличие обязательных полей (id, type) у всех targets
   * @param {Object} post - Объект поста
   * @returns {boolean} - true если валидация прошла успешно
   * @throws {Error} - Если валидация не прошла
   */
  const validatePostTargets = (post) => {
    if (!post.targets || post.targets.length === 0) {
      throw new Error('Post has no targets');
    }
    
    post.targets.forEach((target, index) => {
      // Проверяем наличие id
      if (!target.id || target.id === '') {
        console.error(`[VALIDATION ERROR] Target #${index} missing ID:`, target);
        throw new Error(`Target #${index} (${target.type}) is missing ID`);
      }
      
      // Проверяем наличие type
      if (!target.type || target.type === '') {
        console.error(`[VALIDATION ERROR] Target #${index} missing type:`, target);
        throw new Error(`Target #${index} is missing type`);
      }
      
      // Проверяем наличие специфичных полей для каждой платформы
      if (target.platform === 'vk' && (target.ownerId === undefined || target.ownerId === null || target.ownerId === '')) {
        console.error(`[VALIDATION ERROR] VK Target #${index} missing or invalid ownerId:`, target);
        throw new Error(`VK Target #${index} (${target.type}) is missing or has invalid ownerId`);
      }
      
      if (target.platform === 'telegram' && (target.targetId === undefined || target.targetId === null || target.targetId === '')) {
        console.error(`[VALIDATION ERROR] Telegram Target #${index} missing or invalid targetId:`, target);
        throw new Error(`Telegram Target #${index} (${target.type}) is missing or has invalid targetId`);
      }
      
      if (target.platform === 'max' && (target.chatId === undefined || target.chatId === null || target.chatId === '')) {
        console.error(`[VALIDATION ERROR] MAX Target #${index} missing or invalid chatId:`, target);
        throw new Error(`MAX Target #${index} (${target.type}) is missing or has invalid chatId`);
      }
      
      if (target.platform === 'ok' && (target.targetId === undefined || target.targetId === null || target.targetId === '')) {
        console.error(`[VALIDATION ERROR] OK Target #${index} missing or invalid targetId:`, target);
        throw new Error(`OK Target #${index} (${target.type}) is missing or has invalid targetId`);
      }
    });
    
    console.log(`[VALIDATION SUCCESS] All ${post.targets.length} targets are valid`);
    return true;
  };

  /**
   * Публикация поста в Telegram
   * @param {string} postId - ID поста для публикации
   * @param {Object} postData - Данные поста для публикации (обязательный параметр)
   * @returns {Promise<Object>} - Результат публикации
   */
  const telegramPublish = async (postId, postData = null) => {
    if (!window.electronAPI?.telegram) {
      console.error('[AppContext] Telegram API недоступен');
      return { success: false, error: 'Telegram API not available' };
    }

    console.log(`[AppContext] Запрос на публикацию поста ${postId} в Telegram`);

    try {
      // Используем переданные данные поста напрямую, чтобы избежать race condition
      let post = postData;
      
      // Если данные не переданы, пытаемся получить пост из БД (источник истины)
      if (!post) {
        console.log(`[AppContext] Получаем пост из БД для ${postId}`);
        post = await getPostFromDB(postId);
        
        // Если поста нет в БД, ищем в массиве (для обратной совместимости)
        if (!post) {
          post = posts.find(p => p.id === postId);
          console.log(`[AppContext] Пост не найден в БД, используем из массива posts для ${postId}`);
        }
      } else {
        console.log(`[AppContext] Используем переданные данные поста ${postId}`);
      }
      
      if (!post) {
        console.error(`[AppContext] Пост ${postId} не найден ни в БД, ни в массиве posts`);
        return { success: false, error: 'Post not found' };
      }

      // ДЕБАГ: Проверяем targets ПЕРЕД фильтром
      console.log(`[AppContext] ДО фильтра: всего ${(post.targets || []).length} targets`);
      if (post.targets && post.targets.length > 0) {
        console.log(`[AppContext] Все платформы в targets: ${post.targets.map(t => `"${t.platform}"`).join(', ')}`);
        console.log(`[AppContext] Первый target ДО фильтра:`, JSON.stringify(post.targets[0]));
      }

      // ФИЛЬТРУЕМ targets ТОЛЬКО по Telegram платформе (используем platform вместо provider для надежности)
      const telegramTargets = (post.targets || []).filter(t => t.platform === 'telegram' || t.provider === 'telegram');
      
      console.log(`[AppContext] ПОСЛЕ фильтра по telegram: осталось ${telegramTargets.length} targets`);
      
      if (telegramTargets.length === 0) {
        console.warn(`[AppContext] У поста ${postId} нет Telegram targets`);
        return { success: false, error: 'No Telegram targets specified' };
      }

      // Создаём пост с ТОЛЬКО Telegram targets
      const filteredPost = { ...post, targets: telegramTargets };
      
      // Валидируем targets перед публикацией
      try {
        validatePostTargets(filteredPost);
      } catch (validationError) {
        console.error(`[AppContext] Валидация Telegram targets не прошла для поста ${postId}:`, validationError);
        return { success: false, error: validationError.message };
      }

      console.log(`[AppContext] Отправляем в Telegram ${telegramTargets.length} targets`);

      // Сериализуем пост для передачи через IPC (ТОЛЬКО примитивные типы)
      const serializedPost = serializePostForIPC(filteredPost);
      
      // Вызываем публикацию через IPC, передавая сериализованные данные поста
      const result = await window.electronAPI.telegram.publish(postId, serializedPost);

      if (result.success) {
        console.log(`[AppContext] Пост ${postId} успешно опубликован в Telegram`);

        // Обновляем статус поста в state
        setPosts(prevPosts =>
          prevPosts.map(p =>
            p.id === postId 
              ? { ...p, status: 'published', publishedAt: new Date().toISOString() }
              : p
          )
        );
      } else {
        console.error(`[AppContext] Ошибка публикации поста ${postId}:`, result.error);
      }

      return result;
    } catch (error) {
      console.error(`[AppContext] Ошибка при публикации поста ${postId}:`, error);
      return { success: false, error: error.message };
    }
  };

  /**
   * Загрузка групп OK и создание targets
   * ВАЖНО: OK API недоступен через VK ID.
   * Публикация в OK через API не поддерживается.
   *
   * ВАЖНО: OK targets создаются ТОЛЬКО если provider === 'ok'.
   */
  const loadOkGroupsAndCreateTargets = async () => {
    if (!window.electronAPI?.ok) {
      console.warn('[AppContext] Публикация в OK будет доступна позже');
      return;
    }

    // Проверяем авторизацию OK (connected === true означает provider === 'ok')
    if (!okAccount.connected || !okAccount.user || !okAccount.user.id) {
      console.warn('[OK] OK не авторизован (provider !== ok), targets не создаются');
      setOkTargets([]);
      return;
    }

    try {
      console.log('[OK] Загрузка групп...');
      const result = await window.electronAPI.ok.getGroups();

      if (!result.success) {
        console.error('[OK] Ошибка загрузки групп:', result.error);
        return;
      }
 
      // Проверяем, что groups существует и является массивом
      if (!result.groups || !Array.isArray(result.groups)) {
        console.warn('[OK] Groups not available:', result);
        return;
      }
 
      console.log(`[OK] Groups fetched: ${result.groups.length}`);

      // Создаём массив для новых targets
      const newTargets = [];

      // Добавляем target для личной страницы пользователя
      if (okAccount.user && okAccount.user.id) {
        const userTarget = {
          id: `ok_user_${okAccount.user.id}`,
          provider: 'ok',
          type: 'ok_user',
          targetId: String(okAccount.user.id),  // ✅ ДОБАВЛЕНО: сохраняем строковый ID пользователя
          name: okAccount.user.name || 'Личная страница',
          avatar: okAccount.user.avatar || null,
          active: true
        };
        newTargets.push(userTarget);
        console.log('[OK] User target created:', userTarget);
      }

      // Добавляем targets для групп
      result.groups.forEach(group => {
        const groupTarget = {
          id: `ok_group_${group.id}`,
          provider: 'ok',
          type: 'ok_group',
          targetId: String(group.id),  // ✅ ДОБАВЛЕНО: сохраняем строковый ID группы
          name: group.name,
          avatar: group.avatar || null,
          active: group.canPost
        };
        newTargets.push(groupTarget);
        console.log(`[OK] Group target added: ${group.name}`);
      });

      // Сохраняем targets
      setOkTargets(newTargets);
      console.log('[OK] Created targets with targetId:', newTargets);
    } catch (error) {
      console.error('[AppContext] Ошибка при загрузке групп OK:', error);
    }
  };

  /**
   * Переключение активности OK target
   * @param {string} targetId - ID target
   */
  const toggleOkTarget = (targetId) => {
    setOkTargets(prevTargets =>
      prevTargets.map(target =>
        target.id === targetId
          ? { ...target, active: !target.active }
          : target
      )
    );
    console.log(`[OK] Target toggled: ${targetId}`);
  };

  /**
   * Обновление OK targets
   * @param {Array} targets - Массив targets
   */
  const updateOkTargets = (targets) => {
    setOkTargets(targets);
    console.log('[OK] Targets updated');
  };

  /**
   * Загрузка чатов MAX и создание targets
   */
  const loadMaxChatsAndCreateTargets = async () => {
    if (!window.electronAPI?.max) {
      console.warn('[AppContext] MAX API недоступен');
      return;
    }

    try {
      console.log('[MAX] Загрузка чатов...');
      console.log('[MAX] Текущее состояние maxAccount:', {
        connected: maxAccount.connected,
        botId: maxAccount.bot?.id,
        botName: maxAccount.bot?.name
      });

      // Получаем publishable аккаунты, чтобы добавить MAX бот как target
      const publishableResult = await window.electronAPI.accounts.getPublishable();
      console.log('[MAX] Publishable accounts:', publishableResult);

      // Создаём массив для новых targets
      const newTargets = [];

      // Добавляем MAX бот как publishable target, если он авторизован
      if (maxAccount.connected && maxAccount.bot && maxAccount.bot.id) {
        // Проверяем, есть ли MAX бот в списке publishable аккаунтов
        const maxAccountData = publishableResult.success && publishableResult.accounts
          ? publishableResult.accounts.find(acc => acc.platform === 'max' && acc.type === 'bot')
          : null;

        if (maxAccountData && maxAccountData.can_publish && maxAccountData.is_active) {
          const botTarget = {
            id: `max_bot_${maxAccountData.external_id}`,
            provider: 'max',
            type: 'max_bot',
            externalId: maxAccountData.external_id,
            name: maxAccountData.firstName || maxAccount.bot.name || 'MAX Бот',
            avatar: null,
            active: true
          };
          newTargets.push(botTarget);
          console.log('[MAX] Bot target created:', botTarget);
        }
      }

      const result = await window.electronAPI.max.getChats();

      console.log('[MAX] Полный ответ от API:', result);

      if (!result.success) {
        console.error('[MAX] Ошибка загрузки чатов:', result.error);
        console.error('[MAX] Детали ошибки:', JSON.stringify(result, null, 2));
        // Если чаты не загрузились, но бот добавлен, сохраняем только бота
        if (newTargets.length > 0) {
          setMaxTargets(newTargets);
          console.log('[MAX] Targets saved (bot only)');
        }
        return;
      }

      console.log(`[MAX] Chats fetched: ${result.chats?.length || 0}`);

      if (!result.chats || !Array.isArray(result.chats)) {
        console.warn('[MAX] result.chats не является массивом:', result.chats);
        // Если чаты не загрузились, но бот добавлен, сохраняем только бота
        if (newTargets.length > 0) {
          setMaxTargets(newTargets);
          console.log('[MAX] Targets saved (bot only)');
        }
        return;
      }

      if (result.chats.length === 0) {
        console.warn('[MAX] Список чатов пуст. MAX бот может не быть добавлен ни в один чат.');
        console.warn('[MAX] Для добавления бота в чат:');
        console.warn('[MAX] 1. Откройте чат в MAX');
        console.warn('[MAX] 2. Добавьте бота по его ID или username');
        console.warn('[MAX] 3. Предоставьте боту права на отправку сообщений');
        // Если чатов нет, но бот добавлен, сохраняем только бота
        if (newTargets.length > 0) {
          setMaxTargets(newTargets);
          console.log('[MAX] Targets saved (bot only)');
        } else {
          setMaxTargets([]);
        }
        return;
      }

      console.log('[MAX] Пример чата:', result.chats?.[0]);

      // Добавляем targets для чатов
      result.chats.forEach(chat => {
        const targetType = chat.type === 'group' ? 'max_group' : 'max_chat';
        const target = {
          id: `max_${targetType}_${chat.chat_id}`,
          provider: 'max',
          type: targetType,
          chatId: String(chat.chat_id),  // ✅ ДОБАВЛЕНО: сохраняем строковый ID чата
          name: chat.name || chat.title || `Чат ${chat.chat_id}`,
          avatar: null,
          active: true
        };
        newTargets.push(target);
        console.log(`[MAX] Chat target added: ${target.name}`);
      });

      console.log('[MAX] Создано targets:', newTargets);
      console.log('[MAX] Количество targets:', newTargets.length);

      // Сохраняем targets (бот + чаты)
      setMaxTargets(newTargets);
      console.log('[MAX] Created targets with chatId:', newTargets);
    } catch (error) {
      console.error('[AppContext] Ошибка при загрузке чатов MAX:', error);
      console.error('[AppContext] Stack trace:', error.stack);
    }
  };

  /**
   * Переключение активности MAX target
   * @param {string} targetId - ID target
   */
  const toggleMaxTarget = (targetId) => {
    setMaxTargets(prevTargets =>
      prevTargets.map(target =>
        target.id === targetId
          ? { ...target, active: !target.active }
          : target
      )
    );
    console.log(`[MAX] Target toggled: ${targetId}`);
  };

  /**
   * Обновление MAX targets
   * @param {Array} targets - Массив targets
   */
  const updateMaxTargets = (targets) => {
    setMaxTargets(targets);
    console.log('[MAX] Targets updated');
  };

  /**
   * Публикация поста в MAX
   * @param {string} postId - ID поста для публикации
   * @param {Object} postData - Данные поста для публикации (обязательный параметр)
   * @returns {Promise<Object>} - Результат публикации
   */
  const maxPublish = async (postId, postData = null) => {
    if (!window.electronAPI?.max) {
      console.error('[AppContext] MAX API недоступен');
      return { success: false, error: 'MAX API not available' };
    }

    console.log(`[AppContext] Запрос на публикацию поста ${postId} в MAX`);

    try {
      // Используем переданные данные поста напрямую, чтобы избежать race condition
      let post = postData;
      
      // Если данные не переданы, пытаемся получить пост из БД (источник истины)
      if (!post) {
        console.log(`[AppContext] Получаем пост из БД для ${postId}`);
        post = await getPostFromDB(postId);
        
        // Если поста нет в БД, ищем в массиве (для обратной совместимости)
        if (!post) {
          post = posts.find(p => p.id === postId);
          console.log(`[AppContext] Пост не найден в БД, используем из массива posts для ${postId}`);
        }
      } else {
        console.log(`[AppContext] Используем переданные данные поста ${postId}`);
      }
      
      if (!post) {
        console.error(`[AppContext] Пост ${postId} не найден ни в БД, ни в массиве posts`);
        return { success: false, error: 'Post not found' };
      }

      // ДЕБАГ: Проверяем targets ПЕРЕД фильтром
      console.log(`[AppContext] ДО фильтра: всего ${(post.targets || []).length} targets`);
      if (post.targets && post.targets.length > 0) {
        console.log(`[AppContext] Все платформы в targets: ${post.targets.map(t => `"${t.platform}"`).join(', ')}`);
        console.log(`[AppContext] Первый target ДО фильтра:`, JSON.stringify(post.targets[0]));
      }

      // ФИЛЬТРУЕМ targets ТОЛЬКО по MAX платформе (используем platform вместо provider для надежности)
      const maxTargets = (post.targets || []).filter(t => t.platform === 'max' || t.provider === 'max');
      
      console.log(`[AppContext] ПОСЛЕ фильтра по max: осталось ${maxTargets.length} targets`);
      
      if (maxTargets.length === 0) {
        console.warn(`[AppContext] У поста ${postId} нет MAX targets`);
        return { success: false, error: 'No MAX targets specified' };
      }

      // Создаём пост с ТОЛЬКО MAX targets
      const filteredPost = { ...post, targets: maxTargets };
      
      // Валидируем targets перед публикацией
      try {
        validatePostTargets(filteredPost);
      } catch (validationError) {
        console.error(`[AppContext] Валидация MAX targets не прошла для поста ${postId}:`, validationError);
        return { success: false, error: validationError.message };
      }

      console.log(`[AppContext] Отправляем в MAX ${maxTargets.length} targets`);

      // Сериализуем пост для передачи через IPC (ТОЛЬКО примитивные типы)
      const serializedPost = serializePostForIPC(filteredPost);
      
      // Вызываем публикацию через IPC, передавая сериализованные данные поста
      const result = await window.electronAPI.max.publish(postId, serializedPost);

      if (result.success) {
        console.log(`[AppContext] Пост ${postId} успешно опубликован в MAX`);
        
        // Обновляем статус поста в state
        setPosts(prevPosts =>
          prevPosts.map(p =>
            p.id === postId 
              ? { ...p, status: 'published', publishedAt: new Date().toISOString() }
              : p
          )
        );
      } else {
        console.error(`[AppContext] Ошибка публикации поста ${postId}:`, result.error);
      }

      return result;
    } catch (error) {
      console.error(`[AppContext] Ошибка при публикации поста ${postId}:`, error);
      return { success: false, error: error.message };
    }
  };

  /**
   * Публикация поста в OK
   * @param {string} postId - ID поста для публикации
   * @param {Object} postData - Данные поста для публикации (обязательный параметр)
   * @returns {Promise<Object>} - Результат публикации
   */
  const okPublish = async (postId, postData = null) => {
    if (!window.electronAPI?.ok) {
      console.error('[AppContext] Публикация в OK будет доступна позже');
      return { success: false, error: 'OK API not available' };
    }

    console.log(`[AppContext] Запрос на публикацию поста ${postId} в OK`);

    try {
      // Используем переданные данные поста напрямую, чтобы избежать race condition
      let post = postData;
      
      // Если данные не переданы, пытаемся получить пост из БД (источник истины)
      if (!post) {
        console.log(`[AppContext] Получаем пост из БД для ${postId}`);
        post = await getPostFromDB(postId);
        
        // Если поста нет в БД, ищем в массиве (для обратной совместимости)
        if (!post) {
          post = posts.find(p => p.id === postId);
          console.log(`[AppContext] Пост не найден в БД, используем из массива posts для ${postId}`);
        }
      } else {
        console.log(`[AppContext] Используем переданные данные поста ${postId}`);
      }
      
      if (!post) {
        console.error(`[AppContext] Пост ${postId} не найден ни в БД, ни в массиве posts`);
        return { success: false, error: 'Post not found' };
      }

      // ДЕБАГ: Проверяем targets ПЕРЕД фильтром
      console.log(`[AppContext] ДО фильтра: всего ${(post.targets || []).length} targets`);
      if (post.targets && post.targets.length > 0) {
        console.log(`[AppContext] Все платформы в targets: ${post.targets.map(t => `"${t.platform}"`).join(', ')}`);
        console.log(`[AppContext] Первый target ДО фильтра:`, JSON.stringify(post.targets[0]));
      }

      // ФИЛЬТРУЕМ targets ТОЛЬКО по OK платформе (используем platform вместо provider для надежности)
      const okTargets = (post.targets || []).filter(t => t.platform === 'ok' || t.provider === 'ok');
      
      console.log(`[AppContext] ПОСЛЕ фильтра по ok: осталось ${okTargets.length} targets`);
      
      if (okTargets.length === 0) {
        console.warn(`[AppContext] У поста ${postId} нет OK targets`);
        return { success: false, error: 'No OK targets specified for publication' };
      }

      // Создаём пост с ТОЛЬКО OK targets
      const filteredPost = { ...post, targets: okTargets };
      
      // Валидируем targets перед публикацией
      try {
        validatePostTargets(filteredPost);
      } catch (validationError) {
        console.error(`[AppContext] Валидация OK targets не прошла для поста ${postId}:`, validationError);
        return { success: false, error: validationError.message };
      }

      console.log(`[AppContext] Отправляем в OK ${okTargets.length} targets`);

      // Сериализуем пост для передачи через IPC (ТОЛЬКО примитивные типы)
      const serializedPost = serializePostForIPC(filteredPost);
      
      // Вызываем публикацию через IPC, передавая сериализованные данные поста
      const result = await window.electronAPI.ok.publish(postId, serializedPost);

      if (result.success) {
        console.log(`[AppContext] Пост ${postId} успешно опубликован в OK`);

        // Обновляем статус поста в state
        setPosts(prevPosts =>
          prevPosts.map(p =>
            p.id === postId
              ? { ...p, status: 'published', publishedAt: new Date().toISOString() }
              : p
          )
        );
      } else {
        console.error(`[AppContext] Ошибка публикации поста ${postId}:`, result.error);
      }

      return result;
    } catch (error) {
      console.error(`[AppContext] Ошибка при публикации поста ${postId}:`, error);
      return { success: false, error: error.message };
    }
  };

  // Эффект для загрузки начальных данных из storage при монтировании
  useEffect(() => {
    const loadInitialData = async () => {
      if (!window.electronAPI?.settings) {
        console.warn('[AppContext] Settings API недоступен, используем дефолтные значения');
        return;
      }

      try {
        // Загружаем посты
        const storedPosts = await loadPostsFromStorage();
        if (storedPosts) {
          setPosts(storedPosts);
          console.log('[AppContext] Посты загружены из storage');
        }

        // Загружаем VK аккаунт
        const storedVkAccount = await loadVkAccountFromStorage();
        if (storedVkAccount) {
          setVkAccount(storedVkAccount);
        }

        // Загружаем VK targets
        const storedVkTargets = await loadVkTargetsFromStorage();
        if (storedVkTargets && storedVkTargets.length > 0) {
          setVkTargets(storedVkTargets);
        }

        // Загружаем Telegram аккаунт
        const storedTelegramAccount = await loadTelegramAccountFromStorage();
        if (storedTelegramAccount) {
          setTelegramAccount(storedTelegramAccount);
        }

        // Загружаем Telegram targets
        const storedTelegramTargets = await loadTelegramTargetsFromStorage();
        if (storedTelegramTargets && storedTelegramTargets.length > 0) {
          setTelegramTargets(storedTelegramTargets);
        }

        // Загружаем OK аккаунт
        const storedOkAccount = await loadOkAccountFromStorage();
        if (storedOkAccount) {
          setOkAccount(storedOkAccount);
        }

        // Загружаем OK targets
        const storedOkTargets = await loadOkTargetsFromStorage();
        if (storedOkTargets && storedOkTargets.length > 0) {
          setOkTargets(storedOkTargets);
        }

        // Загружаем MAX аккаунт
        const storedMaxAccount = await loadMaxAccountFromStorage();
        if (storedMaxAccount) {
          setMaxAccount(storedMaxAccount);
        }

        // Загружаем MAX targets
        const storedMaxTargets = await loadMaxTargetsFromStorage();
        if (storedMaxTargets && storedMaxTargets.length > 0) {
          setMaxTargets(storedMaxTargets);
        }

        console.log('[AppContext] Начальные данные загружены из storage');
      } catch (error) {
        console.error('[AppContext] Ошибка загрузки начальных данных:', error);
      }
    };

    loadInitialData();
  }, []); // Пустой массив зависимостей - выполняется только при монтировании

  // Эффект для сохранения постов в storage при изменении
  useEffect(() => {
    savePostsToStorage(posts);
  }, [posts]);

  // Эффект для сохранения VK аккаунта в storage при изменении
  useEffect(() => {
    saveVkAccountToStorage(vkAccount);
  }, [vkAccount]);

  // Эффект для сохранения VK targets в storage при изменении
  useEffect(() => {
    saveVkTargetsToStorage(vkTargets);
  }, [vkTargets]);

  // Эффект для сохранения Telegram аккаунта в storage при изменении
  useEffect(() => {
    saveTelegramAccountToStorage(telegramAccount);
  }, [telegramAccount]);

  // Эффект для сохранения Telegram targets в storage при изменении
  useEffect(() => {
    saveTelegramTargetsToStorage(telegramTargets);
  }, [telegramTargets]);

  // Эффект для сохранения OK аккаунта в storage при изменении
  useEffect(() => {
    saveOkAccountToStorage(okAccount);
  }, [okAccount]);

  // Эффект для сохранения OK targets в storage при изменении
  useEffect(() => {
    saveOkTargetsToStorage(okTargets);
  }, [okTargets]);

  // Эффект для загрузки групп VK при авторизации
  useEffect(() => {
    if (vkAccount.connected && vkAccount.user && vkAccount.user.id) {
      loadVkGroupsAndCreateTargets();
    } else {
      // Если VK временно недоступен, отключаем targets вместо очистки
      setVkTargets(prevTargets =>
        prevTargets.map(target => ({ ...target, active: false }))
      );
    }
  }, [vkAccount.connected, vkAccount.user?.id]);

  // Эффект для загрузки чатов Telegram при авторизации
  useEffect(() => {
    if (telegramAccount.connected && telegramAccount.bot && telegramAccount.bot.id) {
      loadTelegramChatsAndCreateTargets();
    } else {
      // Если Telegram временно недоступен, отключаем targets вместо очистки
      setTelegramTargets(prevTargets =>
        prevTargets.map(target => ({ ...target, active: false }))
      );
    }
  }, [telegramAccount.connected, telegramAccount.bot?.id]);

  // Эффект для загрузки групп OK при авторизации
  useEffect(() => {
    if (okAccount.connected && okAccount.user && okAccount.user.id) {
      loadOkGroupsAndCreateTargets();
    } else {
      // Если OK временно недоступен, отключаем targets вместо очистки
      setOkTargets(prevTargets =>
        prevTargets.map(target => ({ ...target, active: false }))
      );
    }
  }, [okAccount.connected, okAccount.user?.id]);

  // Эффект для сохранения MAX аккаунта в storage при изменении
  useEffect(() => {
    saveMaxAccountToStorage(maxAccount);
  }, [maxAccount]);

  // Эффект для сохранения MAX targets в storage при изменении
  useEffect(() => {
    saveMaxTargetsToStorage(maxTargets);
  }, [maxTargets]);

  // Эффект для загрузки чатов MAX при авторизации и инициализации
  useEffect(() => {
    console.log('[AppContext] Эффект загрузки чатов MAX:', {
      connected: maxAccount.connected,
      bot: maxAccount.bot,
      botId: maxAccount.bot?.id,
      targetsLength: maxTargets.length
    });

    if (maxAccount.connected && maxAccount.bot && maxAccount.bot.id) {
      console.log('[AppContext] MAX авторизован, загружаем чаты...');
      loadMaxChatsAndCreateTargets();
    } else {
      console.log('[AppContext] MAX временно недоступен, отключаем targets');
      // Если MAX временно недоступен, отключаем targets вместо очистки
      setMaxTargets(prevTargets =>
        prevTargets.map(target => ({ ...target, active: false }))
      );
    }
  }, [maxAccount.connected, maxAccount.bot?.id]); // Убрано maxTargets.length из зависимостей для предотвращения race condition

  // Эффект для синхронизации постов с scheduler при изменении
  useEffect(() => {
    syncPostsWithScheduler();
  }, [posts]);

  // Эффект для подписки на события от scheduler
  useEffect(() => {
    if (!window.electronAPI?.scheduler) {
      console.warn('[AppContext] Scheduler API недоступен');
      return;
    }

    console.log('[AppContext] Подписка на события scheduler');

    // Подписываемся на событие готовности поста
    const unsubscribe = window.electronAPI.scheduler.onPostReady((data) => {
      console.log(`[AppContext] Получено событие post-ready для поста ${data.postId}`);
      
      // Обновляем статус поста в state
      setPosts(prevPosts =>
        prevPosts.map(p =>
          p.id === data.postId ? { ...p, status: data.status } : p
        )
      );
    });

    // Очистка при размонтировании
    return () => {
      console.log('[AppContext] Отписка от событий scheduler');
      unsubscribe();
    };
  }, []);

  /**
   * Публикация поста в VK
   * @param {string} postId - ID поста для публикации
   * @param {Object} postData - Данные поста для публикации (обязательный параметр)
   * @returns {Promise<Object>} - Результат публикации
   */
  const vkPublish = async (postId, postData = null) => {
    if (!window.electronAPI?.vk) {
      console.error('[AppContext] VK API недоступен');
      return { success: false, error: 'VK API not available' };
    }

    console.log(`[AppContext] Запрос на публикацию поста ${postId} в VK`);

    try {
      // Используем переданные данные поста напрямую, чтобы избежать race condition
      let post = postData;
      
      // Если данные не переданы, пытаемся получить пост из БД (источник истины)
      if (!post) {
        console.log(`[AppContext] Получаем пост из БД для ${postId}`);
        post = await getPostFromDB(postId);
        
        // Если поста нет в БД, ищем в массиве (для обратной совместимости)
        if (!post) {
          post = posts.find(p => p.id === postId);
          console.log(`[AppContext] Пост не найден в БД, используем из массива posts для ${postId}`);
        }
      } else {
        console.log(`[AppContext] Используем переданные данные поста ${postId}`);
      }
      
      if (!post) {
        console.error(`[AppContext] Пост ${postId} не найден ни в БД, ни в массиве posts`);
        return { success: false, error: 'Post not found' };
      }

      // ДЕБАГ: Проверяем targets ПЕРЕД фильтром
      console.log(`[AppContext] ДО фильтра: всего ${(post.targets || []).length} targets`);
      if (post.targets && post.targets.length > 0) {
        console.log(`[AppContext] Все платформы в targets: ${post.targets.map(t => `"${t.platform}"`).join(', ')}`);
        console.log(`[AppContext] Первый target ДО фильтра:`, JSON.stringify(post.targets[0]));
      }

      // ФИЛЬТРУЕМ targets ТОЛЬКО по VK платформе (используем platform вместо provider для надежности)
      const vkTargets = (post.targets || []).filter(t => t.platform === 'vk' || t.provider === 'vk');
      
      console.log(`[AppContext] ПОСЛЕ фильтра по vk: осталось ${vkTargets.length} targets`);
      
      if (vkTargets.length === 0) {
        console.warn(`[AppContext] У поста ${postId} нет VK targets`);
        return { success: false, error: 'No VK targets specified' };
      }

      // Создаём пост с ТОЛЬКО VK targets
      const filteredPost = { ...post, targets: vkTargets };
      
      // Валидируем targets перед публикацией
      try {
        validatePostTargets(filteredPost);
      } catch (validationError) {
        console.error(`[AppContext] Валидация VK targets не прошла для поста ${postId}:`, validationError);
        return { success: false, error: validationError.message };
      }

      console.log(`[AppContext] Отправляем в VK ${vkTargets.length} targets`);

      // Сериализуем пост для передачи через IPC (ТОЛЬКО примитивные типы)
      const serializedPost = serializePostForIPC(filteredPost);
      
      // Вызываем публикацию через IPC, передавая сериализованные данные поста
      const result = await window.electronAPI.vk.publish(postId, serializedPost);

      if (result.success) {
        console.log(`[AppContext] Пост ${postId} успешно опубликован в VK`);
        
        // Обновляем статус поста в state
        setPosts(prevPosts =>
          prevPosts.map(p =>
            p.id === postId 
              ? { ...p, status: 'published', publishedAt: new Date().toISOString() }
              : p
          )
        );
      } else {
        console.error(`[AppContext] Ошибка публикации поста ${postId}:`, result.error);
      }

      return result;
    } catch (error) {
      console.error(`[AppContext] Ошибка при публикации поста ${postId}:`, error);
      return { success: false, error: error.message };
    }
  };

  const value = {
    currentScreen,
    setCurrentScreen,
    appInfo,
    setAppInfo,
    posts,
    setPosts,
    currentPostId,
    setCurrentPostId,
    currentPost,
    savedPostId,
    isPublishing,
    setIsPublishing,
    prepareAttachments,
    updatePostStatus,
    createPost,
    deletePost,
    deleteScheduledPost,
    openPost,
    createEmptyPost,
    updateCurrentPost,
    resetCurrentPost,
    syncPostsWithScheduler,
    getPostFromDB,
    vkAccount,
    setVkAccount,
    vkTargets,
    loadVkGroupsAndCreateTargets,
    toggleVkTarget,
    updateVkTargets,
    vkPublish,
    telegramAccount,
    setTelegramAccount,
    telegramTargets,
    setTelegramBotToken,
    loadTelegramChatsAndCreateTargets,
    addTelegramChatById,
    toggleTelegramTarget,
    updateTelegramTargets,
    telegramPublish,
    okAccount,
    setOkAccount,
    okTargets,
    loadOkGroupsAndCreateTargets,
    toggleOkTarget,
    updateOkTargets,
    okPublish,
    maxAccount,
    setMaxAccount,
    maxTargets,
    loadMaxChatsAndCreateTargets,
    toggleMaxTarget,
    updateMaxTargets,
    maxPublish
  };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
};
