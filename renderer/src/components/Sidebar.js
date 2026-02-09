import React from 'react';
import { useApp } from '../context/AppContext';
import './Sidebar.css';

/**
 * SVG иконки для меню
 */
const Icons = {
  dashboard: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="7" height="7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <rect x="14" y="3" width="7" height="7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <rect x="14" y="14" width="7" height="7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <rect x="3" y="14" width="7" height="7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  posts: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M14 2V8H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 13H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 17H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M10 9H9H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  planner: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 2V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 2V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M3 10H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  social: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M2 12H22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 2V22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="12" cy="12" r="4" fill="currentColor"/>
    </svg>
  ),
  aiChat: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 10H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 14H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M10 6V18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="10" cy="12" r="2" fill="currentColor"/>
    </svg>
  ),
  settings: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M19.4 15C19.7664 15.7357 20 16.5284 20 17.3571C20 18.1858 19.7664 18.9643 19.4 19.7143L18.0714 20.8571C17.7143 21.5714 17.0714 22 16.3571 22H7.64286C6.92857 22 6.28571 21.5714 5.92857 20.8571L4.54286 19.7143C4.17643 18.9643 4 18.1857 4 17.3571C4 16.5284 4.23357 15.7357 4.6 15L6 12L4.6 9C4.23357 8.26429 4 7.47143 4 6.64286C4 5.81429 4.17643 5.03571 4.54286 4.28571L5.92857 3.14286C6.28571 2.42857 6.92857 2 7.64286 2H16.3571C17.0714 2 17.7143 2.42857 18.0714 3.14286L19.4571 4.28571C19.8236 5.03571 20 5.81429 20 6.64286C20 7.47143 19.7664 8.26429 19.4 9L18 12L19.4 15Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
};

function Sidebar() {
  const { currentScreen, setCurrentScreen, createEmptyPost, isPublishing } = useApp();
  
  const menuItems = [
    { id: 'dashboard', label: 'Дашборд', icon: Icons.dashboard },
    { id: 'posts', label: 'Посты', icon: Icons.posts },
    { id: 'planner', label: 'Планировщик', icon: Icons.planner },
    { id: 'social', label: 'Социальные сети', icon: Icons.social },
    { id: 'ai-chat', label: 'ИИ Чат', icon: Icons.aiChat },
    { id: 'settings', label: 'Настройки', icon: Icons.settings }
  ];
  
  const handleMenuClick = (screenId) => {
    console.log(`[Sidebar] Переход на экран: ${screenId}`);
    
    // Запрещаем навигацию во время публикации
    if (isPublishing) {
      console.warn('[Sidebar] Навигация заблокирована - публикация в процессе');
      return;
    }
    
    // При переходе на экран "Посты" создаём пустой пост
    if (screenId === 'posts') {
      createEmptyPost();
    } else {
      setCurrentScreen(screenId);
    }
  };
  
  return (
    <aside className="sidebar">
      <nav className="sidebar-nav">
        <ul className="sidebar-menu">
          {menuItems.map(item => (
            <li key={item.id} className="sidebar-menu-item">
              <button 
                className={`sidebar-menu-button ${currentScreen === item.id ? 'active' : ''}`}
                onClick={() => handleMenuClick(item.id)}
              >
                <span className="menu-icon">{item.icon}</span>
                <span className="menu-label">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="sidebar-footer">
        <div className="status-indicator">
          <span className="status-dot"></span>
          <span className="status-text">Онлайн</span>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
