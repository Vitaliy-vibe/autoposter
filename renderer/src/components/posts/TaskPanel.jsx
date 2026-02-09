import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import TaskLog from './TaskLog';
import './posts.css';

/**
 * SVG иконки
 */
const Icons = {
  task: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M9 11L12 14L22 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M21 12V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V5C3 4.46957 3.21071 3.96086 3.58579 3.58579C3.96086 3.21071 4.46957 3 5 3H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  draft: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M14 2V8H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  scheduled: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 6V12L16 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  ready: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M22 11.08V12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C13.6486 2 15.2062 2.41667 16.5996 3.16667" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M22 4L12 14.01L9 11.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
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
  refresh: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M23 4V10H17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M20.49 15C19.9828 16.8416 18.8807 18.4721 17.35 19.638C15.8193 20.8039 13.9463 21.4455 12.0199 21.4754C10.0934 21.5052 8.20039 20.9219 6.63438 19.8032C5.06837 18.6846 3.91818 17.0892 3.35479 15.265C2.79141 13.4408 2.846 11.4869 3.51075 9.69789C4.1755 7.90891 5.41087 6.38079 7.03324 5.35235C8.6556 4.3239 10.5716 3.85247 12.4872 4.01152C14.4028 4.17058 16.2088 4.95132 17.63 6.23999L23 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
};

/**
 * Компонент для отображения статуса поста
 */
const PostStatus = ({ status }) => {
  const statusMap = {
    draft: { label: 'Черновик', className: 'status-draft', icon: Icons.draft },
    scheduled: { label: 'Запланирован', className: 'status-scheduled', icon: Icons.scheduled },
    ready: { label: 'Готов к публикации', className: 'status-ready', icon: Icons.ready }
  };

  const statusInfo = statusMap[status] || statusMap.draft;
  
  return (
    <div className={`task-status ${statusInfo.className}`}>
      <span className="status-icon">{statusInfo.icon}</span>
      <span className="status-label">{statusInfo.label}</span>
    </div>
  );
};

/**
 * Компонент для отображения статуса сервиса
 */
const ServiceStatus = ({ label, status }) => {
  const statusMap = {
    idle: { label: 'Ожидание', className: 'status-idle' },
    processing: { label: 'Обработка', className: 'status-processing' },
    done: { label: 'Готово', className: 'status-done' },
    error: { label: 'Ошибка', className: 'status-error' }
  };

  const statusInfo = statusMap[status] || statusMap.idle;
  
  return (
    <div className="service-status-item">
      <span className="service-label">{label}</span>
      <span className={`service-status ${statusInfo.className}`}>
        {statusInfo.label}
      </span>
    </div>
  );
};

/**
 * Компонент панели выполнения задачи
 */
function TaskPanel() {
  const { currentPost } = useApp();
  const [schedulerStatus, setSchedulerStatus] = useState('idle');
  const [converterStatus, setConverterStatus] = useState('idle');
  const [logs, setLogs] = useState([]);

  // Mock-логи для демонстрации
  const mockLogs = [
    { id: 1, time: '16:25:30', message: 'Инициализация задачи...', type: 'info' },
    { id: 2, time: '16:25:31', message: 'Проверка файлов...', type: 'info' },
    { id: 3, time: '16:25:32', message: 'Файлы готовы к обработке', type: 'success' }
  ];

  // Имитация обновления статусов через IPC события
  useEffect(() => {
    if (!currentPost) {
      return;
    }

    // Подписка на события от scheduler-service
    if (window.electronAPI?.scheduler) {
      const unsubscribeScheduler = window.electronAPI.scheduler.onPostReady((data) => {
        if (data.postId === currentPost.id) {
          setSchedulerStatus('done');
          addLog(`Пост ${data.postId} готов к публикации`, 'success');
        }
      });

      return () => {
        if (unsubscribeScheduler) unsubscribeScheduler();
      };
    }
  }, [currentPost]);

  // Подписка на события от converter-service
  useEffect(() => {
    if (!currentPost) {
      return;
    }

    // TODO: Реализовать подписку на события converter-service
    // const unsubscribeConverter = window.electronAPI.converter.onStatusChange((data) => {
    //   if (data.postId === currentPost.id) {
    //     setConverterStatus(data.status);
    //     addLog(`Конвертация: ${data.message}`, data.status === 'error' ? 'error' : 'info');
    //   }
    // });

    return () => {
      // if (unsubscribeConverter) unsubscribeConverter();
    };
  }, [currentPost]);

  // Инициализация mock-логов при загрузке
  useEffect(() => {
    if (currentPost) {
      setLogs(mockLogs);
      
      // Определяем начальные статусы на основе статуса поста
      if (currentPost.status === 'ready') {
        setSchedulerStatus('done');
        setConverterStatus('done');
      } else if (currentPost.status === 'scheduled') {
        setSchedulerStatus('processing');
        setConverterStatus('idle');
      } else {
        setSchedulerStatus('idle');
        setConverterStatus('idle');
      }
    }
  }, [currentPost]);

  const addLog = (message, type = 'info') => {
    const now = new Date();
    const time = now.toTimeString().split(' ')[0];
    setLogs(prev => [...prev, { id: Date.now(), time, message, type }]);
  };

  const handleRefresh = () => {
    addLog('Обновление статусов...', 'info');
    // TODO: Запросить актуальные статусы через IPC
  };

  if (!currentPost) {
    return (
      <div className="task-panel">
        <div className="task-panel-header">
          <h3>Статус задачи</h3>
        </div>
        <div className="task-panel-empty">
          <p>Нет активной задачи</p>
        </div>
      </div>
    );
  }

  return (
    <div className="task-panel">
      <div className="task-panel-header">
        <h3>Статус задачи</h3>
        <button 
          className="btn-refresh"
          onClick={handleRefresh}
          title="Обновить"
        >
          {Icons.refresh}
        </button>
      </div>

      <div className="task-panel-content">
        {/* Статус поста */}
        <div className="task-section">
          <h4>Текущий статус поста</h4>
          <PostStatus status={currentPost.status} />
        </div>

        {/* Статус scheduler */}
        <div className="task-section">
          <h4>Статус планировщика</h4>
          <ServiceStatus 
            label="Scheduler" 
            status={schedulerStatus} 
          />
        </div>

        {/* Статус подготовки файлов */}
        <div className="task-section">
          <h4>Подготовка файлов</h4>
          <ServiceStatus 
            label="Converter" 
            status={converterStatus} 
          />
        </div>

        {/* Последние события */}
        <div className="task-section">
          <h4>Последние события</h4>
          <TaskLog logs={logs} />
        </div>
      </div>
    </div>
  );
}

export default TaskPanel;
