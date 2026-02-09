import React from 'react';
import './posts.css';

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
  remove: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M6 6L18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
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
 * Компонент для отображения одного attachment
 */
const AttachmentItem = ({ attachment, onRemove }) => {
  const icon = attachment.type === 'video' ? Icons.video : Icons.image;
  
  // Форматируем размер файла
  const formatSize = (bytes) => {
    if (!bytes || bytes === 0) return '—';
    const k = 1024;
    const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  // Форматируем длительность видео
  const formatDuration = (seconds) => {
    if (!seconds) return null;
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Дополнительная информация о файле
  const getAdditionalInfo = () => {
    const info = [];
    
    if (attachment.width && attachment.height) {
      info.push(`${attachment.width}×${attachment.height}`);
    }
    
    if (attachment.duration) {
      info.push(formatDuration(attachment.duration));
    }
    
    return info.join(' · ');
  };

  const additionalInfo = getAdditionalInfo();

  return (
    <div className="attachment-item">
      <span className="attachment-icon">{icon}</span>
      <div className="attachment-info">
        <span className="attachment-name" title={attachment.name}>{attachment.name}</span>
        <span className="attachment-size">
          {formatSize(attachment.size)}
          {additionalInfo && ` · ${additionalInfo}`}
        </span>
      </div>
      <AttachmentStatus attachment={attachment} />
      <button 
        className="btn-remove-attachment"
        onClick={() => onRemove(attachment.id)}
        title="Удалить"
      >
        {Icons.remove}
      </button>
    </div>
  );
};

/**
 * Компонент для отображения списка attachments
 */
function PostAttachments({ attachments = [], onRemove }) {
  if (attachments.length === 0) {
    return null;
  }

  return (
    <div className="post-attachments">
      <h4 className="attachments-title">Вложения ({attachments.length})</h4>
      <div className="attachments-list">
        {attachments.map(att => (
          <AttachmentItem 
            key={att.id} 
            attachment={att} 
            onRemove={onRemove}
          />
        ))}
      </div>
    </div>
  );
}

export default PostAttachments;
