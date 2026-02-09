import React, { useState, useEffect } from 'react';
import { safeElectronCallByPath, isElectronAPIAvailable } from '../utils/electron-api-utils';
import './VKAuthStatus.css';

/**
 * Компонент для отображения статуса авторизации VK
 * и управления подключением к VK
 */
const VKAuthStatus = () => {
  const [status, setStatus] = useState({
    authorized: false,
    userId: null,
    firstName: null,
    lastName: null,
    error: null,
    loading: true
  });
  const [authInProgress, setAuthInProgress] = useState(false);
  const [logoutInProgress, setLogoutInProgress] = useState(false);

  /**
   * Загрузка статуса авторизации при монтировании компонента
   */
  useEffect(() => {
    loadStatus();
  }, []);

  /**
   * Загрузка статуса авторизации VK
   */
  const loadStatus = async () => {
    setStatus(prev => ({ ...prev, loading: true }));
    
    // Проверяем доступность API
    if (!isElectronAPIAvailable()) {
      setStatus({
        authorized: false,
        userId: null,
        firstName: null,
        lastName: null,
        error: 'Electron API недоступен. Запустите приложение через Electron.',
        loading: false
      });
      return;
    }
    
    try {
      const result = await safeElectronCallByPath('vk.getStatus', [], {
        success: false,
        error: 'Failed to get VK status'
      });
      
      if (result.success) {
        setStatus({
          authorized: result.authorized,
          userId: result.userId,
          firstName: result.firstName,
          lastName: result.lastName,
          error: result.error,
          loading: false
        });
      } else {
        setStatus({
          authorized: false,
          userId: null,
          firstName: null,
          lastName: null,
          error: result.error,
          loading: false
        });
      }
    } catch (error) {
      console.error('Ошибка при загрузке статуса VK:', error);
      setStatus({
        authorized: false,
        userId: null,
        firstName: null,
        lastName: null,
        error: error.message,
        loading: false
      });
    }
  };

  /**
   * Запуск авторизации VK
   */
  const handleAuthStart = async () => {
    if (!isElectronAPIAvailable()) {
      setStatus(prev => ({ 
        ...prev, 
        error: 'Electron API недоступен' 
      }));
      return;
    }

    setAuthInProgress(true);
    setStatus(prev => ({ ...prev, error: null }));
    
    try {
      const result = await safeElectronCallByPath('vk.authStart', [], {
        success: false,
        error: 'Failed to start auth'
      });
      
      if (result.success) {
        // После успешной авторизации перезагружаем статус
        await loadStatus();
      } else {
        setStatus(prev => ({ ...prev, error: result.error }));
      }
    } catch (error) {
      console.error('Ошибка при авторизации VK:', error);
      setStatus(prev => ({ ...prev, error: error.message }));
    } finally {
      setAuthInProgress(false);
    }
  };

  /**
   * Выход из VK
   */
  const handleLogout = async () => {
    if (!isElectronAPIAvailable()) {
      setStatus(prev => ({ 
        ...prev, 
        error: 'Electron API недоступен' 
      }));
      return;
    }

    if (!window.confirm('Вы уверены, что хотите выйти из VK?')) {
      return;
    }
    
    setLogoutInProgress(true);
    
    try {
      const result = await safeElectronCallByPath('vk.logout', [], {
        success: false,
        error: 'Failed to logout'
      });
      
      if (result.success) {
        setStatus({
          authorized: false,
          userId: null,
          firstName: null,
          lastName: null,
          error: null,
          loading: false
        });
      } else {
        setStatus(prev => ({ ...prev, error: result.error }));
      }
    } catch (error) {
      console.error('Ошибка при выходе из VK:', error);
      setStatus(prev => ({ ...prev, error: error.message }));
    } finally {
      setLogoutInProgress(false);
    }
  };

  /**
   * Рендеринг состояния загрузки
   */
  if (status.loading) {
    return (
      <div className="vk-auth-status vk-auth-status--loading">
        <div className="vk-auth-status__spinner"></div>
        <span className="vk-auth-status__text">Загрузка...</span>
      </div>
    );
  }

  /**
   * Рендеринг состояния ошибки
   */
  if (status.error && !status.authorized) {
    return (
      <div className="vk-auth-status vk-auth-status--error">
        <div className="vk-auth-status__icon">⚠️</div>
        <div className="vk-auth-status__content">
          <div className="vk-auth-status__title">Ошибка авторизации</div>
          <div className="vk-auth-status__error">{status.error}</div>
        </div>
        <button
          className="vk-auth-status__button vk-auth-status__button--primary"
          onClick={handleAuthStart}
          disabled={authInProgress}
        >
          {authInProgress ? 'Авторизация...' : 'Подключить VK'}
        </button>
      </div>
    );
  }

  /**
   * Рендеринг состояния авторизован
   */
  if (status.authorized) {
    const userName = status.firstName && status.lastName
      ? `${status.firstName} ${status.lastName}`
      : `ID: ${status.userId}`;

    return (
      <div className="vk-auth-status vk-auth-status--authorized">
        <div className="vk-auth-status__icon vk-auth-status__icon--vk">VK</div>
        <div className="vk-auth-status__content">
          <div className="vk-auth-status__title">ВКонтакте</div>
          <div className="vk-auth-status__user">{userName}</div>
        </div>
        <div className="vk-auth-status__actions">
          <button
            className="vk-auth-status__button vk-auth-status__button--refresh"
            onClick={loadStatus}
            title="Обновить статус"
          >
            ↻
          </button>
          <button
            className="vk-auth-status__button vk-auth-status__button--logout"
            onClick={handleLogout}
            disabled={logoutInProgress}
            title="Выйти"
          >
            {logoutInProgress ? 'Выход...' : 'Выйти'}
          </button>
        </div>
      </div>
    );
  }

  /**
   * Рендеринг состояния не авторизован
   */
  return (
    <div className="vk-auth-status vk-auth-status--unauthorized">
      <div className="vk-auth-status__icon vk-auth-status__icon--vk">VK</div>
      <div className="vk-auth-status__content">
        <div className="vk-auth-status__title">ВКонтакте</div>
        <div className="vk-auth-status__description">
          Подключите аккаунт для публикации постов
        </div>
      </div>
      <button
        className="vk-auth-status__button vk-auth-status__button--primary"
        onClick={handleAuthStart}
        disabled={authInProgress}
      >
        {authInProgress ? 'Авторизация...' : 'Подключить'}
      </button>
    </div>
  );
};

export default VKAuthStatus;
