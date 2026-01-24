import React from 'react';
import { useApp } from '../context/AppContext';
import './Sidebar.css';

function Sidebar() {
  const { currentScreen, setCurrentScreen } = useApp();

  const menuItems = [
    { id: 'dashboard', label: 'Дашборд', icon: '📊' },
    { id: 'posts', label: 'Посты', icon: '📝' },
    { id: 'planner', label: 'Планировщик', icon: '📅' },
    { id: 'social', label: 'Социальные сети', icon: '🔗' },
    { id: 'ai-chat', label: 'ИИ Чат', icon: '🤖' },
    { id: 'settings', label: 'Настройки', icon: '⚙️' }
  ];

  const handleMenuClick = (screenId) => {
    console.log(`[Sidebar] Переход на экран: ${screenId}`);
    setCurrentScreen(screenId);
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
