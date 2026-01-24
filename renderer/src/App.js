import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Posts from './components/Posts';
import Planner from './components/Planner';
import Settings from './components/Settings';
import './App.css';

function AppContent() {
  const { currentScreen, appInfo, setAppInfo } = useApp();

  useEffect(() => {
    // Логирование инициализации
    console.log('[App] Компонент App смонтирован');

    // Проверка соединения с Electron API
    if (window.electronAPI) {
      window.electronAPI.ping()
        .then(response => {
          console.log('[App] Соединение с main process установлено:', response);
        })
        .catch(error => {
          console.error('[App] Ошибка соединения:', error);
        });

      // Получение информации о приложении
      window.electronAPI.getAppInfo()
        .then(info => {
          console.log('[App] Получена информация о приложении:', info);
          setAppInfo(info);
        })
        .catch(error => {
          console.error('[App] Ошибка получения информации:', error);
        });
    } else {
      console.warn('[App] Electron API недоступен');
    }
  }, [setAppInfo]);

  const renderContent = () => {
    switch (currentScreen) {
      case 'dashboard':
        return <Dashboard />;
      case 'posts':
        return <Posts />;
      case 'planner':
        return <Planner />;
      case 'settings':
        return <Settings />;
      case 'social':
      case 'ai-chat':
      default:
        return (
          <div className="coming-soon">
            <div className="coming-soon-icon">🚧</div>
            <h3>Скоро будет доступно</h3>
            <p>Этот раздел находится в разработке</p>
          </div>
        );
    }
  };

  return (
    <div className="app">
      <Header appInfo={appInfo} />
      <div className="app-body">
        <Sidebar />
        <main className="main-content">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
