import React from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import './Planner.css';

/**
 * SVG иконки
 */
const Icons = {
  video: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 6H20C21.1046 6 22 6.89543 22 8V16C22 17.1046 21.1046 18 20 18H4C2.89543 18 2 17.1046 2 16V8C2 6.89543 2.89543 6 4 6Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M10 9L15 12L10 15V9Z" fill="currentColor"/>
    </svg>
  ),
  image: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/>
      <path d="M21 15L16 10L5 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  clock: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 6V12L16 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  processing: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 6V12L16 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  done: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M22 11.08V12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C13.6486 2 15.2062 2.41667 16.5996 3.16667" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M22 4L12 14.01L9 11.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  error: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M15 9L9 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M9 9L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  calendar: (
    <svg width="80" height="80" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 2V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 2V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M3 10H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  edit: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M18.5 2.50001C18.8978 2.10219 19.4374 1.87869 20 1.87869C20.5626 1.87869 21.1022 2.10219 21.5 2.50001C21.8978 2.89784 22.1213 3.4374 22.1213 4.00001C22.1213 4.56262 21.8978 5.10219 21.5 5.50001L12 15L8 16L9 12L18.5 2.50001Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  trash: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M3 6H5H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 6V4C8 3.46957 8.44772 3 9 3H15C15.5523 3 16 3.46957 16 4V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M19 6V20C19 20.5304 18.5523 21 18 21H6C5.44772 21 5 20.5304 5 20V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
};

/**
 * Компонент для отображения индикатора статуса подготовки файла
 */
const AttachmentStatus = ({ attachment }) => {
  switch (attachment.prepareStatus) {
    case 'processing':
      return <span className="status-indicator processing" title="Обработка...">{Icons.processing}</span>;
    case 'done':
      return <span className="status-indicator done" title="Готово">{Icons.done}</span>;
    case 'error':
      return <span className="status-indicator error" title="Ошибка">{Icons.error}</span>;
    default:
      return null;
  }
};

/**
 * Компонент для отображения attachment
 */
const AttachmentItem = ({ attachment }) => {
  const icon = attachment.type === 'video' ? Icons.video : Icons.image;
  
  return (
    <div className="attachment-item">
      <span className="attachment-icon">{icon}</span>
      <span className="attachment-name">{attachment.name}</span>
      <AttachmentStatus attachment={attachment} />
    </div>
  );
};

/**
 * Компонент для отображения статуса поста
 */
const PostStatus = ({ status }) => {
  const statusMap = {
    draft: { label: 'Черновик', className: 'status-draft' },
    scheduled: { label: 'Запланирован', className: 'status-scheduled' },
    ready: { label: 'Готов к публикации', className: 'status-ready' },
    published: { label: 'Опубликован', className: 'status-published' }
  };

  const statusInfo = statusMap[status] || statusMap.draft;
  
  return (
    <span className={`post-status ${statusInfo.className}`}>
      {statusInfo.label}
    </span>
  );
};

/**
 * Компонент карточки запланированного поста
 */
const ScheduledPostCard = ({ post, onUpdateStatus, onEdit, onDelete }) => {
  const toast = useToast();
  const { attachments = [] } = post;
  
  // Проверяем, можно ли удалить пост
  // Условие: status === 'scheduled' || status === 'pending' || status === 'ready'
  const canDelete = post.status === 'scheduled' || post.status === 'pending' || post.status === 'ready';
  
  // Обработчик удаления с подтверждением
  const handleDelete = () => {
    if (!canDelete) {
      console.warn(`[Planner] Нельзя удалить пост со статусом ${post.status}`);
      toast.warning(`Нельзя удалить пост со статусом "${post.status}". Можно удалять только запланированные, ожидающие или готовые посты.`);
      return;
    }
    
    const confirmed = window.confirm(
      'Вы уверены, что хотите удалить пост? Он не будет опубликован.'
    );
    
    if (confirmed && onDelete) {
      onDelete(post.id);
    }
  };
  
  return (
    <div className="scheduled-post-card">
      <div className="scheduled-post-card-header">
        <h3 className="scheduled-post-title">{post.title}</h3>
        <PostStatus status={post.status} />
      </div>
      
      <p className="scheduled-post-content">{post.content}</p>
      
      {post.scheduledAt && (
        <div className="scheduled-time">
          <span className="scheduled-time-icon">{Icons.clock}</span>
          <span className="scheduled-time-text">
            {new Date(post.scheduledAt).toLocaleString('ru-RU')}
          </span>
        </div>
      )}
      
      {attachments.length > 0 && (
        <div className="scheduled-post-attachments">
          <h4 className="attachments-title">Вложения ({attachments.length})</h4>
          <div className="attachments-list">
            {attachments.map(att => (
              <AttachmentItem key={att.id} attachment={att} />
            ))}
          </div>
        </div>
      )}
      
      <div className="scheduled-post-actions">
        <button
          className="btn-edit"
          onClick={() => onEdit(post.id)}
          title="Редактировать"
        >
          <span className="btn-icon">{Icons.edit}</span>
          Редактировать
        </button>
        {canDelete && (
          <button
            className="btn-delete"
            onClick={handleDelete}
            title="Удалить"
          >
            <span className="btn-icon">{Icons.trash}</span>
            Удалить
          </button>
        )}
        {post.status === 'scheduled' && (
          <button
            className="btn-secondary"
            onClick={() => onUpdateStatus(post.id, 'ready')}
          >
            Отметить готовым
          </button>
        )}
        {post.status === 'ready' && (
          <button
            className="btn-primary"
            onClick={() => onUpdateStatus(post.id, 'published')}
          >
            Опубликовать
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * Основной компонент Planner
 */
function Planner() {
  const { posts, updatePostStatus, openPost, createEmptyPost, deleteScheduledPost } = useApp();
  const toast = useToast();
  
  // Фильтруем только запланированные посты
  const scheduledPosts = posts.filter(post =>
    post.status === 'scheduled' || post.status === 'ready'
  );

  // Обработчик удаления поста
  const handleDeletePost = async (postId) => {
    try {
      const result = await deleteScheduledPost(postId);
      if (!result.success) {
        toast.error(`Ошибка удаления: ${result.error}`);
      }
    } catch (error) {
      toast.error(`Ошибка удаления: ${error.message}`);
    }
  };

  return (
    <div className="planner">
      <div className="planner-header">
        <h2>Планировщик</h2>
        <p className="planner-subtitle">Планирование публикаций</p>
      </div>

      <div className="planner-content">
        {scheduledPosts.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">{Icons.calendar}</div>
            <h3>Нет запланированных публикаций</h3>
            <p>
              Здесь будут отображаться ваши запланированные публикации.
              Планируйте посты, чтобы автоматизировать их публикацию.
            </p>
            <button className="btn-primary" onClick={createEmptyPost}>
              Создать пост
            </button>
          </div>
        ) : (
          <div className="scheduled-posts-list">
            {scheduledPosts.map(post => (
              <ScheduledPostCard
                key={post.id}
                post={post}
                onUpdateStatus={updatePostStatus}
                onEdit={openPost}
                onDelete={handleDeletePost}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Planner;
