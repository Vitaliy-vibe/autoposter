import React from 'react';
import './posts.css';

/**
 * SVG иконки
 */
const Icons = {
  calendar: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 2V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 2V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M3 10H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  clock: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 6V12L16 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
};

/**
 * Компонент для выбора даты и времени публикации
 */
function PostScheduler({ scheduledAt, onChange }) {
  // Форматируем значение для input datetime-local
  const formatForInput = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    // Формат: YYYY-MM-DDTHH:mm
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  // Форматируем дату для отображения
  const formatForDisplay = (isoString) => {
    if (!isoString) return 'Не запланировано';
    const date = new Date(isoString);
    return date.toLocaleString('ru-RU', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleChange = (e) => {
    const value = e.target.value;
    if (value) {
      // Конвертируем из datetime-local в ISO
      const date = new Date(value);
      onChange(date.toISOString());
    } else {
      onChange('');
    }
  };

  return (
    <div className="post-scheduler">
      <label>
        <span className="scheduler-label-icon">{Icons.calendar}</span>
        Дата и время публикации
      </label>
      <input
        type="datetime-local"
        className="scheduler-input"
        value={formatForInput(scheduledAt)}
        onChange={handleChange}
      />
      {scheduledAt && (
        <div className="scheduler-display">
          <span className="scheduler-display-icon">{Icons.clock}</span>
          <span className="scheduler-display-text">{formatForDisplay(scheduledAt)}</span>
        </div>
      )}
    </div>
  );
}

export default PostScheduler;
