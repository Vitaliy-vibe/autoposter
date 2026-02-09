import React, { useState, useEffect } from 'react';
import './OKAuthStatus.css';

/**
 * Компонент для отображения статуса авторизации OK (Одноклассники)
 * и управления подключением к OK через VK ID Widget
 *
 * ВАЖНО: OK авторизуется через VK ID Widget (Three-in-One).
 * VK ID Widget поддерживает нативную авторизацию через Одноклассники.
 * Публикация в OK доступна через VK ID Widget.
 */
const OKAuthStatus = () => {
  const [status, setStatus] = useState({
    authorized: false,
    userId: null,
    firstName: null,
    lastName: null,
    error: null,
    loading: true
  });
  const [logoutInProgress, setLogoutInProgress] = useState(false);

  /**
   * Загрузка статуса авторизации при монтировании компонента
   */
  useEffect(() => {
    loadStatus();
    
    // Подписываемся на события авторизации OK через VK ID Widget
    const unsubscribeSuccess = window.electronAPI.okWidget.onAuthSuccess((data) => {
      console.log('OK Auth Success event received:', data);
      loadStatus();
    });
    
    const unsubscribeError = window.electronAPI.okWidget.onAuthError((data) => {
      console.log('OK Auth Error event received:', data);
      setStatus(prev => ({
        ...prev,
        authorized: false,
        error: data.error || 'Ошибка авторизации',
        loading: false
      }));
    });
    
    // Отписываемся при размонтировании
    return () => {
      unsubscribeSuccess();
      unsubscribeError();
    };
  }, []);

  /**
   * Загрузка статуса авторизации OK через VK ID Widget
   */
  const loadStatus = async () => {
    setStatus(prev => ({ ...prev, loading: true }));
    
    try {
      const result = await window.electronAPI.okWidget.getStatus();
      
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
      console.error('Ошибка при загрузке статуса OK:', error);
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
   * Выход из OK через VK ID Widget
   */
  const handleLogout = async () => {
    if (!window.confirm('Вы уверены, что хотите выйти из OK?')) {
      return;
    }
    
    setLogoutInProgress(true);
    
    try {
      const result = await window.electronAPI.okWidget.logout();
      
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
      console.error('Ошибка при выходе из OK:', error);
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
      <div className="ok-auth-status ok-auth-status--loading">
        <div className="ok-auth-status__spinner"></div>
        <span className="ok-auth-status__text">Загрузка...</span>
      </div>
    );
  }

  /**
   * Рендеринг состояния ошибки
   */
  if (status.error && !status.authorized) {
    return (
      <div className="ok-auth-status ok-auth-status--error">
        <div className="ok-auth-status__icon">⚠️</div>
        <div className="ok-auth-status__content">
          <div className="ok-auth-status__title">Ошибка авторизации</div>
          <div className="ok-auth-status__error">{status.error}</div>
        </div>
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
      <div className="ok-auth-status ok-auth-status--authorized">
        <div className="ok-auth-status__icon ok-auth-status__icon--ok">OK</div>
        <div className="ok-auth-status__content">
          <div className="ok-auth-status__title">Одноклассники</div>
          <div className="ok-auth-status__user">{userName}</div>
          <div className="ok-auth-status__note">
            Авторизация через VK ID Widget
          </div>
        </div>
        <div className="ok-auth-status__actions">
          <button
            className="ok-auth-status__button ok-auth-status__button--refresh"
            onClick={loadStatus}
            title="Обновить статус"
          >
            ↻
          </button>
          <button
            className="ok-auth-status__button ok-auth-status__button--logout"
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
    <div className="ok-auth-status ok-auth-status--unauthorized">
      <div className="ok-auth-status__icon ok-auth-status__icon--ok">OK</div>
      <div className="ok-auth-status__content">
        <div className="ok-auth-status__title">Одноклассники</div>
        <div className="ok-auth-status__description">
          Авторизация через VK ID Widget
        </div>
        <div className="ok-auth-status__note">
          Нативная авторизация через Одноклассники
        </div>
      </div>
      <div className="ok-auth-status__info">
        <span className="ok-auth-status__info-text">
          Для авторизации OK выполните вход через VK ID Widget
        </span>
      </div>
    </div>
  );
};

export default OKAuthStatus;
