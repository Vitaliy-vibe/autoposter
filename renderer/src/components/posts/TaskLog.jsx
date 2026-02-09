import React from 'react';
import './posts.css';

/**
 * SVG иконки
 */
const Icons = {
  info: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 16V12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 8H12.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  success: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M22 11.08V12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C13.6486 2 15.2062 2.41667 16.5996 3.16667" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M22 4L12 14.01L9 11.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  error: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M15 9L9 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M9 9L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  warning: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10.29 3.86L1.82 18C1.64537 18.3023 1.55298 18.6454 1.55199 18.9945C1.551 19.3437 1.64144 19.6872 1.81443 19.9905C1.98743 20.2938 2.23721 20.5463 2.5386 20.7226C2.83999 20.8989 3.18164 20.993 3.53 21H20.47C20.8184 20.993 21.16 20.8989 21.4614 20.7226C21.7628 20.5463 22.0126 20.2938 22.1856 19.9905C22.3586 19.6872 22.449 19.3437 22.448 18.9945C22.447 18.6454 22.3546 18.3023 22.18 18L13.71 3.86C13.5318 3.56579 13.2796 3.32275 12.9793 3.1561C12.679 2.98944 12.3409 2.90463 11.998 2.9094C11.6551 2.91418 11.3194 3.00837 11.0237 3.18332C10.728 3.35826 10.4826 3.60795 10.3125 3.9075L10.29 3.86Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 9V13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 17H12.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
};

/**
 * Компонент для отображения лога задачи
 */
function TaskLog({ logs = [] }) {
  if (logs.length === 0) {
    return (
      <div className="task-log-empty">
        <p>Нет событий</p>
      </div>
    );
  }

  const getIconForType = (type) => {
    switch (type) {
      case 'success': return Icons.success;
      case 'error': return Icons.error;
      case 'warning': return Icons.warning;
      default: return Icons.info;
    }
  };

  return (
    <div className="task-log">
      <div className="task-log-list">
        {logs.map(log => (
          <div key={log.id} className={`task-log-item log-${log.type}`}>
            <span className="log-icon">{getIconForType(log.type)}</span>
            <span className="log-time">{log.time}</span>
            <span className="log-message">{log.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default TaskLog;
