import React, { createContext, useContext, useState } from 'react';

// Создаем контекст приложения
const AppContext = createContext(null);

// Хук для использования контекста
export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp должен использоваться внутри AppProvider');
  }
  return context;
};

// Провайдер контекста
export const AppProvider = ({ children }) => {
  const [currentScreen, setCurrentScreen] = useState('dashboard');
  const [appInfo, setAppInfo] = useState(null);

  const value = {
    currentScreen,
    setCurrentScreen,
    appInfo,
    setAppInfo
  };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
};
