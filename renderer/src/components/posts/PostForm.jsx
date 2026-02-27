import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { useMediaStore } from '../../context/MediaStoreContext';
import { useToast } from '../../context/ToastContext';
import { ALL_TARGET_TYPES } from '../../utils/target-types';
import PostAttachments from './PostAttachments';
import PostScheduler from './PostScheduler';
import './posts.css';

/**
 * SVG иконки
 */
const Icons = {
  save: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V5C3 4.46957 3.21071 3.96086 3.58579 3.58579C3.96086 3.21071 4.46957 3 5 3H16L21 8V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M17 21V13H7V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M7 3V8H15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  schedule: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 6V12L16 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  update: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M18.5 2.50001C18.8978 2.10219 19.4374 1.87869 20 1.87869C20.5626 1.87869 21.1022 2.10219 21.5 2.50001C21.8978 2.89784 22.1213 3.4374 22.1213 4.00001C22.1213 4.56262 21.8978 5.10219 21.5 5.50001L12 15L8 16L9 12L18.5 2.50001Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  attach: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M21.44 11.05L12.25 20.24C11.1242 21.3658 9.5972 21.9998 8.005 21.9998C6.4128 21.9998 4.8858 21.3658 3.76 20.24C2.6342 19.1142 2.0002 17.5872 2.0002 15.995C2.0002 14.4028 2.6342 12.8758 3.76 11.75L12.95 2.56C13.683 1.827 14.683 1.41309 15.725 1.41309C16.767 1.41309 17.767 1.827 18.5 2.56C19.233 3.293 19.6469 4.293 19.6469 5.335C19.6469 6.377 19.233 7.377 18.5 8.11L9.31 17.3C8.9435 17.6665 8.4492 17.8734 7.935 17.8734C7.4208 17.8734 6.9265 17.6665 6.56 17.3C6.1935 16.9335 5.9866 16.4392 5.9866 15.925C5.9866 15.4108 6.1935 14.9165 6.56 14.55L15.75 5.36" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  send: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M22 2L15 22L11 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M11 13L2 9L22 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  warning: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="12" y1="9" x2="12" y2="13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="12" y1="17" x2="12.01" y2="17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  ok: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  max: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  user: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="12" cy="7" r="4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  users: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 21v-2a4 4 0 0 0-3-3.87" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M9 21v-2a4 4 0 0 1 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
};

/**
 * Компонент для отображения предупреждений о медиафайлах
 */
function MediaWarnings({ attachments = [] }) {
  // Собираем все предупреждения из всех attachments
  const allWarnings = attachments.flatMap(att => 
    (att.warnings || []).map(w => ({
      ...w,
      fileName: att.name,
      fileId: att.id
    }))
  );

  if (allWarnings.length === 0) {
    return null;
  }

  return (
    <div className="media-warnings">
      <h4 className="warnings-title">
        <span className="warning-icon">{Icons.warning}</span>
        Предупреждения ({allWarnings.length})
      </h4>
      <div className="warnings-list">
        {allWarnings.map((warning, index) => (
          <div key={`${warning.fileId}-${index}`} className="warning-item">
            <span className="warning-file">{warning.fileName}</span>
            <span className="warning-message">{warning.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Компонент для отображения платформы и её таргетов
 */
function PlatformTargets({
  platform,
  platformName,
  targets,
  account,
  selectedTargets,
  onTargetToggle,
  getPlatformState,
  getPlatformStatusMessage,
  icons,
  setCurrentScreen,
  isPublishing
}) {
  const state = getPlatformState(platform);
  const statusMessage = getPlatformStatusMessage(platform, state);
  const hasTargets = targets && targets.length > 0;

  // Определяем иконку для платформы
  const getPlatformIcon = () => {
    switch (platform) {
      case 'vk':
        return icons.user;
      case 'telegram':
        return icons.users;
      case 'ok':
        return icons.ok;
      case 'max':
        return icons.max;
      default:
        return icons.users;
    }
  };

  return (
    <div className={`targets-group targets-group--${state}`}>
      <h5 className="targets-group-title">
        <span className="platform-icon">{getPlatformIcon()}</span>
        {platformName}
        <span className={`platform-badge platform-badge--${state}`}>
          <span className="badge-icon">{statusMessage.icon}</span>
          {statusMessage.message}
        </span>
      </h5>
      
      <div className="targets-selector">
        {hasTargets ? (
          // Показываем список таргетов
          targets.map(target => (
            <label
              key={target.id}
              className={`target-checkbox ${!target.active ? 'target-checkbox--disabled' : ''}`}
            >
              <input
                type="checkbox"
                checked={selectedTargets.includes(target.id)}
                onChange={() => onTargetToggle(target.id)}
                disabled={!target.active}
              />
              <span className="target-name">
                <span className="target-icon">
                  {platform === 'vk' && target.type === 'vk_user' ? icons.user : icons.users}
                  {platform === 'max' && target.type === 'max_bot' ? icons.max : icons.users}
                  {platform === 'telegram' ? icons.users : null}
                  {platform === 'ok' ? icons.ok : null}
                </span>
                {target.name}
              </span>
              {!target.active && (
                <span className="target-inactive">
                  {account && !account.connected ? '(временно недоступен)' : '(нет прав)'}
                </span>
              )}
            </label>
          ))
        ) : (
          // Показываем сообщение о состоянии
          <div className="target-status-container">
            <p className="target-status-message">
              <span className="status-icon">{statusMessage.icon}</span>
              {statusMessage.message}
            </p>
            {statusMessage.actionText && (
              <button
                className="target-action-button"
                onClick={() => {
                  console.log(`[PlatformTargets] Действие для ${platform}: ${statusMessage.actionText}`);
                  // Запрещаем навигацию во время публикации
                  if (isPublishing) {
                    console.warn('[PlatformTargets] Навигация заблокирована - публикация в процессе');
                    return;
                  }
                  // Навигация на страницу авторизации социальных сетей
                  setCurrentScreen('social');
                }}
                disabled={isPublishing}
              >
                {statusMessage.actionText}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Компонент формы создания/редактирования поста
 */
function PostForm() {
  const { currentPost, savedPostId, updateCurrentPost, createPost, setCurrentScreen, vkPublish, vkTargets, telegramPublish, telegramTargets, okPublish, okTargets, maxPublish, maxTargets, telegramAccount, okAccount, maxAccount, vkAccount, isPublishing, setIsPublishing, resetCurrentPost, syncPostsWithScheduler } = useApp();
  const { addMultipleMedia } = useMediaStore();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [selectedTargets, setSelectedTargets] = useState([]); // Массив ID выбранных targets (строки)

  /**
   * Инициализация selectedTargets
   * ВАЖНО: НЕ выбираем targets автоматически - пользователь должен явно выбрать их в UI
   * Это предотвращает публикацию в нежелательные платформы (например, VK, если пользователь выбрал только Telegram и MAX)
   */
  useEffect(() => {
    // НЕ инициализируем selectedTargets автоматически
    // Пользователь должен явно выбрать targets через UI чекбоксы
    console.log('[PostForm] selectedTargets инициализирован пустым массивом (ожидаем выбор пользователя в UI)');
  }, []);

  /**
   * Определение состояния платформы
   * @param {string} platform - 'vk' | 'telegram' | 'ok' | 'max'
   * @returns {string} - 'ready' | 'needs_action' | 'pending' | 'not_connected'
   */
  const getPlatformState = (platform) => {
    const account = {
      vk: vkAccount,
      telegram: telegramAccount,
      ok: okAccount,
      max: maxAccount
    }[platform];

    const targets = {
      vk: vkTargets,
      telegram: telegramTargets,
      ok: okTargets,
      max: maxTargets
    }[platform];

    const isConnected = account?.connected;
    const hasTargets = targets && targets.length > 0;
    const hasActiveTargets = hasTargets && targets.some(t => t.active);

    if (!isConnected) {
      return 'not_connected';
    }

    if (!hasTargets) {
      // Для OK - ожидание модерации VK ID
      if (platform === 'ok') {
        return 'pending';
      }
      // Для Telegram - нужно выбрать канал
      if (platform === 'telegram') {
        return 'needs_action';
      }
      // Для VK - нет таргетов
      if (platform === 'vk') {
        return 'needs_action';
      }
      // Для MAX - нет таргетов
      return 'needs_action';
    }

    if (hasActiveTargets) {
      return 'ready';
    }

    return 'needs_action';
  };

  /**
   * Получить сообщение о состоянии платформы
   * @param {string} platform - 'vk' | 'telegram' | 'ok' | 'max'
   * @param {string} state - 'ready' | 'needs_action' | 'pending' | 'not_connected'
   * @returns {object} - { icon, message, actionText }
   */
  const getPlatformStatusMessage = (platform, state) => {
    const messages = {
      vk: {
        not_connected: { icon: '🔌', message: 'Аккаунт не подключён', actionText: 'Подключить VK' },
        needs_action: { icon: '⚙️', message: 'Нет доступных сообществ или страниц', actionText: 'Настроить VK' },
        pending: { icon: '⏳', message: 'Ожидание настройки', actionText: 'Настроить VK' },
        ready: { icon: '✅', message: 'Готов к публикации', actionText: null }
      },
      telegram: {
        not_connected: { icon: '🔌', message: 'Аккаунт не подключён', actionText: 'Подключить Telegram' },
        needs_action: { icon: 'ℹ️', message: 'Выберите канал для публикации', actionText: 'Выбрать канал' },
        pending: { icon: '⏳', message: 'Ожидание настройки', actionText: 'Настроить Telegram' },
        ready: { icon: '✅', message: 'Готов к публикации', actionText: null }
      },
      ok: {
        not_connected: { icon: '🔌', message: 'Аккаунт не подключён', actionText: 'Подключить OK' },
        needs_action: { icon: '⚙️', message: 'Нет доступных групп', actionText: 'Настроить OK' },
        pending: { icon: '⏳', message: 'Приложение на модерации VK ID', actionText: 'Ожидать' },
        ready: { icon: '✅', message: 'Готов к публикации', actionText: null }
      },
      max: {
        not_connected: { icon: '🔌', message: 'Аккаунт не подключён', actionText: 'Подключить MAX' },
        needs_action: { icon: '⚙️', message: 'Нет доступных ботов', actionText: 'Настроить MAX' },
        pending: { icon: '⏳', message: 'Ожидание настройки', actionText: 'Настроить MAX' },
        ready: { icon: '✅', message: 'Готов к публикации', actionText: null }
      }
    };

    return messages[platform]?.[state] || { icon: '❓', message: 'Неизвестное состояние', actionText: null };
  };

  // Загружаем данные поста при изменении currentPost
  // Используем useRef для отслеживания предыдущего значения currentPost
  const prevCurrentPostRef = useRef(null);
  // Флаг для отслеживания, было ли изменение инициировано внутри PostForm
  const isInternalUpdateRef = useRef(false);
  
  useEffect(() => {
    // Если это внутреннее обновление (из textarea onChange), пропускаем
    if (isInternalUpdateRef.current) {
      isInternalUpdateRef.current = false;
      return;
    }
    
    // Если currentPost не изменился (по ссылке), пропускаем
    if (currentPost === prevCurrentPostRef.current) {
      return;
    }
    
    // Если currentPost существует
    if (currentPost) {
      // Обновляем content только если он действительно изменился
      const prevContent = prevCurrentPostRef.current?.content || '';
      const currentContent = currentPost.content || '';
      if (currentContent !== prevContent) {
        setContent(currentContent);
      }
      
      // Обновляем scheduledAt только если он действительно изменился
      const prevScheduledAt = prevCurrentPostRef.current?.scheduledAt || '';
      const currentScheduledAt = currentPost.scheduledAt || '';
      if (currentScheduledAt !== prevScheduledAt) {
        setScheduledAt(currentScheduledAt);
      }
      
      // Обновляем selectedTargets только если они действительно изменились
      const currentTargets = currentPost.targets || [];
      const prevTargets = prevCurrentPostRef.current?.targets || [];
      const targetsChanged = JSON.stringify(currentTargets) !== JSON.stringify(prevTargets);
      
      if (targetsChanged) {
        // Сохраняем только ID targets, а не полные объекты
        const targetIds = currentTargets.map(t => t.id);
        setSelectedTargets(targetIds);
      }
    } else {
      // Если currentPost null, сбрасываем всё
      setContent('');
      setScheduledAt('');
      setSelectedTargets([]);
    }
    
    // Сохраняем текущее значение для следующей проверки
    prevCurrentPostRef.current = currentPost;
  }, [currentPost]);

  /**
   * Автоматическое сохранение draft в posts при изменении
   * Сохраняет только если есть контент или attachments
   */
  useEffect(() => {
    // Не сохраняем если это пустой draft
    if (!currentPost || (!content && (!currentPost.attachments || currentPost.attachments.length === 0))) {
      return;
    }

    // Если пост ещё не сохранён (savedPostId === null), создаём его
    if (savedPostId === null && (content || (currentPost.attachments && currentPost.attachments.length > 0))) {
      const postData = {
        title: content.substring(0, 50) || 'Новый пост',
        content,
        status: 'draft',
        scheduledAt: null,
        attachments: currentPost.attachments || []
      };
      const newPost = createPost(postData);
      console.log('[PostForm] Draft автоматически сохранён:', newPost.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, currentPost?.attachments, savedPostId, createPost, currentPost]);

   /**
    * Обработка выбора файлов через Electron media API
    */
  const handleSelectFiles = async () => {
    if (!window.electronAPI?.media || !window.electronAPI?.mediaStore) {
      console.error('[PostForm] Media или MediaStore API недоступен');
      return;
    }

    try {
      const result = await window.electronAPI.media.pickMultiple();

      if (!result || result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return;
      }

      // Добавляем файлы в MediaStore
      const newMediaItems = await addMultipleMedia(result.filePaths);
      
      if (newMediaItems.length === 0) {
        console.warn('[PostForm] Не удалось добавить файлы в MediaStore');
        return;
      }

      // Создаем attachments из медиафайлов с явной валидацией
      const newAttachments = [];
      const invalidAttachments = [];
      const ALLOWED_MEDIA_TYPES = ['image', 'video', 'file'];

      for (const media of newMediaItems) {
        // Валидация: id
        if (!media.id || typeof media.id !== 'string') {
          console.error('[PostForm] ОШИБКА: MediaItem не содержит id', media);
          invalidAttachments.push({ mediaId: media.id, reason: 'id is missing or invalid' });
          continue;
        }

        // Валидация: path
        if (!media.path || typeof media.path !== 'string' || media.path.trim() === '') {
          console.error('[PostForm] ОШИБКА: MediaItem не содержит корректный path', { mediaId: media.id, path: media.path });
          invalidAttachments.push({ mediaId: media.id, reason: 'path is missing or empty' });
          continue;
        }

        // Валидация: type
        if (!media.type || !ALLOWED_MEDIA_TYPES.includes(media.type)) {
          console.error('[PostForm] ОШИБКА: MediaItem имеет недопустимый тип', { mediaId: media.id, type: media.type });
          invalidAttachments.push({ mediaId: media.id, reason: `invalid type: ${media.type}` });
          continue;
        }

        // Создаем attachment только если валидация прошла
        const fileUrl = `file://${media.path.replace(/\\/g, '/')}`;
        newAttachments.push({
          id: media.id,
          type: media.type,
          name: media.name,
          path: media.path,
          url: fileUrl,
          size: media.size || 0,
          width: media.width,
          height: media.height,
          duration: media.duration,
          mimeType: media.mime,
          warnings: media.warnings || [],
          prepared: false,
          preparedAt: null,
          prepareStatus: 'idle'
        });
      }

      // Если есть невалидные attachments, показываем ошибку
      if (invalidAttachments.length > 0) {
        console.error('[PostForm] ОШИБКА: Некоторые файлы не прошли валидацию:', invalidAttachments);
        toast.error(`Ошибка: ${invalidAttachments.length} файл(ов) не прошли валидацию. Убедитесь, что файлы сохранены на диск.`);
        return;
      }

      // Если нет валидных attachments, не продолжаем
      if (newAttachments.length === 0) {
        console.error('[PostForm] ОШИБКА: Нет валидных attachments для добавления');
        toast.error('Ошибка: Не удалось создать валидные вложения. Попробуйте выбрать другие файлы.');
        return;
      }

      // Обновляем текущий пост с новыми attachments
      // Явно передаем content, чтобы он не был потерян при обновлении
      updateCurrentPost({
        content: content,
        attachments: [...(currentPost?.attachments || []), ...newAttachments]
      });

      console.log(`[PostForm] Успешно добавлено ${newAttachments.length} вложений`);

      // Логируем предупреждения
      const allWarnings = newAttachments.flatMap(att => att.warnings || []);
      if (allWarnings.length > 0) {
        console.warn('[PostForm] Предупреждения при выборе файлов:', allWarnings);
      }
    } catch (error) {
      console.error('[PostForm] Ошибка при выборе файлов:', error);
    }
   };

  /**
   * Обработка удаления attachment
   */
  const handleRemoveAttachment = (attachmentId) => {
    const updatedAttachments = (currentPost?.attachments || []).filter(
      att => att.id !== attachmentId
    );
    updateCurrentPost({ attachments: updatedAttachments });
  };

  /**
   * Сохранение черновика
   */
  const handleSaveDraft = () => {
    const postData = {
      title: content.substring(0, 50) || 'Новый пост',
      content,
      status: 'draft',
      scheduledAt: null,
      attachments: currentPost?.attachments || []
    };

    if (currentPost?.id) {
      // Обновляем существующий пост
      updateCurrentPost(postData);
      console.log('[PostForm] Черновик обновлён:', currentPost.id);
    } else {
      // Создаём новый пост
      createPost(postData);
      console.log('[PostForm] Черновик создан');
    }
  };

  /**
   * Планирование поста
   */
  const handleSchedule = () => {
    if (!scheduledAt) {
      console.warn('[PostForm] Не указано время публикации');
      return;
    }

    const postData = {
      title: content.substring(0, 50) || 'Новый пост',
      content,
      status: 'scheduled',
      scheduledAt,
      attachments: currentPost?.attachments || []
    };

    if (currentPost?.id) {
      updateCurrentPost(postData);
      console.log('[PostForm] Пост запланирован:', currentPost.id);
    } else {
      createPost(postData);
      console.log('[PostForm] Пост создан и запланирован');
    }

    // Возвращаемся в планировщик
    setCurrentScreen('planner');
  };

  /**
   * Обновление существующего поста
   */
  const handleUpdate = () => {
    if (!currentPost?.id) {
      console.warn('[PostForm] Нет текущего поста для обновления');
      return;
    }

    const postData = {
      title: content.substring(0, 50) || 'Новый пост',
      content,
      status: currentPost.status,
      scheduledAt: scheduledAt || currentPost.scheduledAt,
      attachments: currentPost?.attachments || []
    };

    updateCurrentPost(postData);
    console.log('[PostForm] Пост обновлён:', currentPost.id);
  };

  /**
   * Публикация поста сейчас
   */
  const handlePublish = async () => {
    // Проверяем наличие выбранных targets
    if (selectedTargets.length === 0) {
      toast.warning('Выберите хотя бы один target для публикации');
      return;
    }

    // Проверяем, что пост сохранён в scheduler
    if (!savedPostId) {
      toast.warning('Пост должен быть сохранён перед публикацией. Пожалуйста, введите текст или добавьте вложения.');
      return;
    }

    // Валидация: у поста должен быть текст или вложения
    const hasContent = content && content.trim().length > 0;
    const hasAttachments = currentPost?.attachments && currentPost.attachments.length > 0;
    if (!hasContent && !hasAttachments) {
      toast.warning('Добавьте текст или вложения перед публикацией.');
      return;
    }

    // Валидация: все selectedTargets должны существовать и иметь корректный тип
    const allAvailableTargets = [
      ...vkTargets.map(t => ({ ...t, platform: 'vk' })),
      ...telegramTargets.map(t => ({ ...t, platform: 'telegram' })),
      ...okTargets.map(t => ({ ...t, platform: 'ok' })),
      ...maxTargets.map(t => ({ ...t, platform: 'max' }))
    ];
    const invalidTargets = selectedTargets.filter(id => {
      const t = allAvailableTargets.find(x => x.id === id);
      return !t || !ALL_TARGET_TYPES.includes(t.type);
    });
    if (invalidTargets.length > 0) {
      toast.error(`Обнаружены некорректные цели публикации (${invalidTargets.length}). Обновите список платформ и попробуйте снова.`);
      console.error('[PostForm] Некорректные targets:', invalidTargets);
      return;
    }

    // Устанавливаем флаг публикации ДО первого await
    setIsPublishing(true);

    try {
      // Сначала сохраняем пост с targets
      // Преобразуем ID целей в полноценные объекты целей
      const fullTargets = [];
      
      // Объединяем все targets из всех платформ
      const allTargets = [
        ...vkTargets.map(t => ({ ...t, platform: 'vk' })),
        ...telegramTargets.map(t => ({ ...t, platform: 'telegram' })),
        ...okTargets.map(t => ({ ...t, platform: 'ok' })),
        ...maxTargets.map(t => ({ ...t, platform: 'max' }))
      ];
      
      console.log('[PostForm] allTargets собраны:', {
        total: allTargets.length,
        vk: vkTargets.length,
        telegram: telegramTargets.length,
        ok: okTargets.length,
        max: maxTargets.length
      });
      
      allTargets.forEach((t, idx) => {
        console.log(`[PostForm] allTargets[${idx}]: id="${t.id}" platform="${t.platform}" type="${t.type}"`);
      });
      
      // Находим полные объекты целей по ID
      const missingTargetIds = [];
      selectedTargets.forEach(targetId => {
        const target = allTargets.find(t => t.id === targetId);
        if (target) {
          const normalizedTarget = {
            id: target.id,
            type: target.type,
            title: target.name || target.title || '',
            canPost: target.active !== undefined ? target.active : true,
            provider: target.provider || target.platform || '',
            platform: target.platform
          };

          // Добавляем специфичные для платформы ID-поля
          if (target.platform === 'telegram') {
            normalizedTarget.targetId = target.targetId !== undefined ? Number(target.targetId) : null;
          } else if (target.platform === 'vk') {
            normalizedTarget.ownerId = target.ownerId !== undefined ? Number(target.ownerId) : null;
          } else if (target.platform === 'max') {
            const chatIdValue = target.chatId ?? target.externalId ?? target.targetId ?? null;
            normalizedTarget.chatId = chatIdValue !== null ? String(chatIdValue) : null;
            normalizedTarget.externalId = target.externalId != null ? String(target.externalId) : null;
          } else if (target.platform === 'ok') {
            normalizedTarget.targetId = target.targetId !== undefined ? String(target.targetId) : null;
          }
          fullTargets.push(normalizedTarget);
        } else {
          console.warn(`[PostForm] Target с ID "${targetId}" не найден в allTargets`);
          missingTargetIds.push(targetId);
        }
      });

      // Если есть отсутствующие targets, логируем предупреждение
      if (missingTargetIds.length > 0) {
        console.warn(`[PostForm] Не найдены ${missingTargetIds.length} targets:`, missingTargetIds);
      }

      console.log('[PostForm] fullTargets созданы:', {
        total: fullTargets.length,
        selected: selectedTargets.length
      });
      
      fullTargets.forEach((t, idx) => {
        console.log(`[PostForm] fullTargets[${idx}]: id="${t.id}" platform="${t.platform}" type="${t.type}"`);
      });

      const postData = {
        id: savedPostId,
        title: content.substring(0, 50) || 'Новый пост',
        content,
        status: 'ready',
        scheduledAt: null,
        createdAt: currentPost?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        attachments: currentPost?.attachments || [],
        targets: fullTargets
      };

      console.log('[PostForm] postData перед публикацией:', {
        id: savedPostId,
        attachmentsCount: postData.attachments.length,
        targetsCount: postData.targets.length,
        selectedTargetsCount: selectedTargets.length,
        targets: postData.targets.map(t => ({ id: t.id, type: t.type, platform: t.platform }))
      });

      // ✅ ИСПРАВЛЕНИЕ: Используем postData напрямую, а не currentPost
      // currentPost может содержать старые данные из предыдущего рендера
      const postForPublish = postData;
      
      // Обновляем существующий пост в AppContext (savedPostId гарантированно существует)
      updateCurrentPost(postData, savedPostId);
      
      console.log('[PostForm] postForPublish targets для публикации:', {
        count: postForPublish.targets?.length || 0,
        platforms: postForPublish.targets?.map(t => `"${t.platform}"`).join(', ') || 'нет targets'
      });
      if (postForPublish.targets && postForPublish.targets.length > 0) {
        console.log('[PostForm] Первый target:', { id: postForPublish.targets[0].id, type: postForPublish.targets[0].type, platform: postForPublish.targets[0].platform });
      }

      // ✅ БЕЗ таймаута - используем данные напрямую
      // Не нужно ждать завершения setState, передаём свежие данные

      // Явно синхронизируем посты с scheduler перед публикацией
      console.log('[PostForm] Синхронизация с scheduler перед публикацией...');
      await syncPostsWithScheduler();
      console.log('[PostForm] Синхронизация завершена');

      // ✅ Проверяем, какие платформы выбраны для публикации
      // Фильтруем targets по платформам
      const hasVkTargets = postForPublish.targets.some(t => t.platform === 'vk');
      const hasTelegramTargets = postForPublish.targets.some(t => t.platform === 'telegram');
      const hasOkTargets = postForPublish.targets.some(t => t.platform === 'ok');
      const hasMaxTargets = postForPublish.targets.some(t => t.platform === 'max');

      console.log('[PostForm] Выбранные платформы для публикации:', {
        vk: hasVkTargets,
        telegram: hasTelegramTargets,
        ok: hasOkTargets,
        max: hasMaxTargets
      });

      // ✅ Вызываем функции публикации только для выбранных платформ
      const platformResults = {};

      if (hasVkTargets) {
        console.log('[PostForm] Запуск публикации в VK...');
        platformResults.vk = await vkPublish(savedPostId, postForPublish);
      } else {
        console.log('[PostForm] VK пропущен - нет выбранных targets');
        platformResults.vk = null;
      }

      if (hasTelegramTargets) {
        console.log('[PostForm] Запуск публикации в Telegram...');
        platformResults.telegram = await telegramPublish(savedPostId, postForPublish);
      } else {
        console.log('[PostForm] Telegram пропущен - нет выбранных targets');
        platformResults.telegram = null;
      }

      if (hasOkTargets) {
        console.log('[PostForm] Запуск публикации в OK...');
        platformResults.ok = await okPublish(savedPostId, postForPublish);
      } else {
        console.log('[PostForm] OK пропущен - нет выбранных targets');
        platformResults.ok = null;
      }

      if (hasMaxTargets) {
        console.log('[PostForm] Запуск публикации в MAX...');
        platformResults.max = await maxPublish(savedPostId, postForPublish);
      } else {
        console.log('[PostForm] MAX пропущен - нет выбранных targets');
        platformResults.max = null;
      }

      // Детализированный анализ результатов публикации
      // platformResults уже заполнен выше

      // Проверяем наличие детализированных результатов (игнорируем null для пропущенных платформ)
      const hasDetailedResults = Object.values(platformResults).some(r => r?.summary?.success);

      // Формируем сообщение о результатах
      let successMessage = '';
      let errorMessage = '';
      let hasAnySuccess = false;

      // Анализируем результаты по платформам
      const platformMessages = [];
      
      for (const [platform, result] of Object.entries(platformResults)) {
        if (!result) continue;
        
        const platformName = platform === 'vk' ? 'VK' : platform.charAt(0).toUpperCase() + platform.slice(1);
        
        if (result.summary) {
          // Используем детализированные результаты
          const { total, success, failure, status } = result.summary;
          
          if (status === 'all_success') {
            platformMessages.push(`✅ ${platformName}: ${success}/${total} успешно опубликовано`);
            hasAnySuccess = true;
          } else if (status === 'partial_success') {
            platformMessages.push(`⚠️ ${platformName}: ${success}/${total} опубликовано, ${failure} не удалось`);
            hasAnySuccess = true;
            errorMessage += `${platformName}: ${failure} из ${total} не удалось\n`;
          } else {
            // ✅ ИСПРАВЛЕНИЕ: Используем детальные ошибки из result.summary.details
            let errorDetail = result.error || 'Неизвестная ошибка';
            
            // Если есть детальные ошибки по target, показываем их
            if (result.summary?.details && result.summary.details.length > 0) {
              const details = result.summary.details.map(d => 
                `  - ${d.targetId} (${d.targetType}): ${d.error || d.code || 'Неизвестная ошибка'}`
              ).join('\n');
              errorDetail = `${result.error}\n${details}`;
            }
            
            platformMessages.push(`❌ ${platformName}: все ${total} публикаций не удались`);
            errorMessage += `${platformName}:\n${errorDetail}\n`;
          }
        } else if (result.success) {
          // Обратная совместимость для старого формата
          platformMessages.push(`✅ ${platformName}: успешно опубликовано`);
          hasAnySuccess = true;
        } else {
          // ✅ ИСПРАВЛЕНИЕ: Используем детальные ошибки из result
          let errorDetail = result.error || 'Неизвестная ошибка';
          
          // Если есть код ошибки, добавляем его
          if (result.code) {
            errorDetail = `${result.error} (код: ${result.code})`;
          }
          
          platformMessages.push(`❌ ${platformName}: ошибка публикации`);
          errorMessage += `${platformName}:\n${errorDetail}\n`;
        }
      }

      // Лируем детализированные результаты
      console.log('[PostForm] Детализированные результаты публикации:', {
        platformResults,
        platformMessages,
        hasAnySuccess
      });

      // Проверяем, были ли вообще попытки публикации (не все платформы пропущены)
      const hasAnyPublishAttempt = Object.values(platformResults).some(r => r !== null);

      if (hasAnySuccess) {
        successMessage = `Пост успешно опубликован!\n\n${platformMessages.join('\n')}`;
        toast.success(successMessage);
        // Сбрасываем текущий пост ТОЛЬКО после завершения всех publish операций
        resetCurrentPost();
        // Возвращаемся в планировщик
        setCurrentScreen('planner');
      } else if (!hasAnyPublishAttempt) {
        // Все платформы пропущены - не должно происходить, так как есть проверка selectedTargets.length === 0
        toast.warning('Не выбраны платформы для публикации');
        console.error('[PostForm] Не выбраны платформы для публикации');
      } else {
        // Были попытки публикации, но все не удались
        toast.error(`Ошибка публикации:\n${errorMessage.trim()}`);
        console.error('[PostForm] Ошибка публикации:', JSON.stringify(platformResults, null, 2));
      }
    } catch (error) {
      // ✅ ИСПРАВЛЕНИЕ: Детальное отображение ошибок
      let errorDetail = error.message || 'Неизвестная ошибка';
      
      // Если есть stack trace, логируем его
      if (error.stack) {
        console.error('[PostForm] Stack trace:', error.stack);
      }
      
      // Формируем детальное сообщение об ошибке
      const errorMessage = `Ошибка публикации:\n${errorDetail}\n\nПодробности:\n${error.stack || 'Нет дополнительной информации'}`;
      toast.error(errorMessage);
      console.error('[PostForm] Ошибка при публикации:', error);
    } finally {
      setIsPublishing(false);
    }
  };

  const isEditing = !!currentPost?.id;

  return (
    <div className="post-form">
      <div className="post-form-header">
        <h2>{isEditing ? 'Редактирование поста' : 'Создание поста'}</h2>
      </div>

      <div className="post-form-content">
        {/* Textarea для текста поста */}
        <div className="form-group">
          <label htmlFor="post-content">Текст поста</label>
          <textarea
            id="post-content"
            className="post-textarea"
            placeholder="Введите текст поста..."
            value={content}
            onChange={(e) => {
              const val = e.target.value;
              setContent(val);
              // Устанавливаем флаг внутреннего обновления, чтобы useEffect не перезаписывал локальный state
              isInternalUpdateRef.current = true;
              // Синхронизируем текст сразу в текущий draft,
              // чтобы при добавлении файлов useEffect не сбрасывал textarea
              if (typeof updateCurrentPost === 'function') {
                updateCurrentPost({ content: val });
              }
            }}
            rows={12}
          />
        </div>

        {/* Attachments picker */}
        <div className="form-group">
          <label>Вложения</label>
          <button 
            className="btn-attach"
            onClick={handleSelectFiles}
          >
            <span className="btn-icon">{Icons.attach}</span>
            Выбрать файлы
          </button>
        </div>

        {/* Предпросмотр файлов */}
        <PostAttachments 
          attachments={currentPost?.attachments || []}
          onRemove={handleRemoveAttachment}
        />

        {/* Предупреждения о медиафайлах */}
        <MediaWarnings attachments={currentPost?.attachments || []} />

        {/* DateTime picker для планирования */}
        <PostScheduler 
          scheduledAt={scheduledAt}
          onChange={setScheduledAt}
        />

        {/* Выбор targets для публикации */}
        <div className="form-group">
          <label>Куда публиковать</label>
          
          {/* VK */}
          <PlatformTargets
            platform="vk"
            platformName="VK"
            targets={vkTargets}
            account={vkAccount}
            selectedTargets={selectedTargets}
            onTargetToggle={(targetId) => {
              if (selectedTargets.includes(targetId)) {
                setSelectedTargets(selectedTargets.filter(id => id !== targetId));
              } else {
                setSelectedTargets([...selectedTargets, targetId]);
              }
            }}
            getPlatformState={getPlatformState}
            getPlatformStatusMessage={getPlatformStatusMessage}
            icons={Icons}
            setCurrentScreen={setCurrentScreen}
            isPublishing={isPublishing}
          />

          {/* Telegram */}
          <PlatformTargets
            platform="telegram"
            platformName="Telegram"
            targets={telegramTargets}
            account={telegramAccount}
            selectedTargets={selectedTargets}
            onTargetToggle={(targetId) => {
              if (selectedTargets.includes(targetId)) {
                setSelectedTargets(selectedTargets.filter(id => id !== targetId));
              } else {
                setSelectedTargets([...selectedTargets, targetId]);
              }
            }}
            getPlatformState={getPlatformState}
            getPlatformStatusMessage={getPlatformStatusMessage}
            icons={Icons}
            setCurrentScreen={setCurrentScreen}
            isPublishing={isPublishing}
          />

          {/* OK */}
          <PlatformTargets
            platform="ok"
            platformName="OK"
            targets={okTargets}
            account={okAccount}
            selectedTargets={selectedTargets}
            onTargetToggle={(targetId) => {
              if (selectedTargets.includes(targetId)) {
                setSelectedTargets(selectedTargets.filter(id => id !== targetId));
              } else {
                setSelectedTargets([...selectedTargets, targetId]);
              }
            }}
            getPlatformState={getPlatformState}
            getPlatformStatusMessage={getPlatformStatusMessage}
            icons={Icons}
            setCurrentScreen={setCurrentScreen}
            isPublishing={isPublishing}
          />

          {/* MAX */}
          <PlatformTargets
            platform="max"
            platformName="MAX"
            targets={maxTargets}
            account={maxAccount}
            selectedTargets={selectedTargets}
            onTargetToggle={(targetId) => {
              if (selectedTargets.includes(targetId)) {
                setSelectedTargets(selectedTargets.filter(id => id !== targetId));
              } else {
                setSelectedTargets([...selectedTargets, targetId]);
              }
            }}
            getPlatformState={getPlatformState}
            getPlatformStatusMessage={getPlatformStatusMessage}
            icons={Icons}
            setCurrentScreen={setCurrentScreen}
            isPublishing={isPublishing}
          />
        </div>

        {/* Кнопки действий */}
        <div className="post-form-actions">
          {!isEditing && (
            <>
              <button 
                className="btn-secondary"
                onClick={handleSaveDraft}
              >
                <span className="btn-icon">{Icons.save}</span>
                Сохранить черновик
              </button>
              <button 
                className="btn-primary"
                onClick={handleSchedule}
                disabled={!scheduledAt}
              >
                <span className="btn-icon">{Icons.schedule}</span>
                Запланировать
              </button>
              <button 
                className="btn-publish"
                onClick={handlePublish}
                disabled={isPublishing || selectedTargets.length === 0}
              >
                <span className="btn-icon">{Icons.send}</span>
                {isPublishing ? 'Публикация...' : 'Опубликовать сейчас'}
              </button>
            </>
          )}
          {isEditing && (
            <>
              <button 
                className="btn-secondary"
                onClick={handleUpdate}
              >
                <span className="btn-icon">{Icons.update}</span>
                Обновить
              </button>
              <button 
                className="btn-publish"
                onClick={handlePublish}
                disabled={isPublishing || selectedTargets.length === 0}
              >
                <span className="btn-icon">{Icons.send}</span>
                {isPublishing ? 'Публикация...' : 'Опубликовать сейчас'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default PostForm;
