import React, { useEffect, useRef } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { MediaStoreProvider } from './context/MediaStoreContext';
import { ToastProvider } from './context/ToastContext';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Posts from './components/Posts';
import Planner from './components/Planner';
import Settings from './components/Settings';
import Socials from './components/Socials';
import { isElectron, isVkMiniApp, isOkMiniApp } from './utils/platform';
import './App.css';

function AppContent() {
  const { currentScreen, appInfo, setAppInfo } = useApp();
  
  // ✅ Защита от StrictMode двойного рендера
  const isMounted = useRef(false);

  useEffect(() => {
    // ✅ Пропускаем повторный вызов в StrictMode
    if (isMounted.current) {
      console.log('[App] Пропускаем дублирующий рендер (StrictMode)');
      return;
    }
    isMounted.current = true;
    
    console.log('[App] Компонент App смонтирован');
    console.log('[App] Платформа:', isElectron() ? 'Electron' : isVkMiniApp() ? 'VK Mini App' : isOkMiniApp() ? 'OK Mini App' : 'Браузер');

    // Проверка соединения с Electron API (ТОЛЬКО в Electron)
    if (isElectron() && window.electronAPI) {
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
    } else if (!isElectron()) {
      console.log('[App] Запущено в браузере или Mini App (Electron API недоступен)');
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
        return <Socials />;
      case 'ai-chat':
      default:
        return (
          <div className="coming-soon">
            <div className="coming-soon-icon">
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M2 17L12 22L22 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M2 12L12 17L22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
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
      <MediaStoreProvider>
        <ToastProvider>
          <AppContent />
        </ToastProvider>
      </MediaStoreProvider>
    </AppProvider>
  );
}

export default App;
