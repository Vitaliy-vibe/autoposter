import React from 'react';
import { useApp } from '../context/AppContext';
import './Header.css';

function Header({ appInfo }) {
  const { currentScreen } = useApp();

  const getScreenTitle = () => {
    const titles = {
      dashboard: 'Дашборд',
      posts: 'Посты',
      planner: 'Планировщик',
      social: 'Социальные сети',
      'ai-chat': 'ИИ Чат',
      settings: 'Настройки'
    };
    return titles[currentScreen] || 'SMM Phoenix';
  };

  return (
    <header className="header">
      <div className="header-content">
        <div className="header-logo">
          <h1>SMM Phoenix</h1>
        </div>
        <div className="header-title">
          <h2>{getScreenTitle()}</h2>
        </div>
        <div className="header-info">
          {appInfo && (
            <span className="app-version">
              v{appInfo.version} • {appInfo.platform}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;
