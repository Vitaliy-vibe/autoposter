import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import './MaxAuthStatus.css';

/**
 * Компонент для отображения статуса авторизации MAX бота
 * и управления подключением к MAX боту
 *
 * MAX Bot Documentation:
 * - https://dev.max.ru/docs/chatbots/bots-coding/prepare
 * - Токен бота получается на платформе MAX для партнёров
 */
const MaxAuthStatus = () => {
  const { setMaxAccount } = useApp();
  const [status, setStatus] = useState({
    authorized: false,
    botId: null,
    botName: null,
    error: null,
    loading: true
  });
  const [providerStatus, setProviderStatus] = useState({
    connected: false,
    isPolling: false,
    loading: false
  });
  const [saveInProgress, setSaveInProgress] = useState(false);
  const [logoutInProgress, setLogoutInProgress] = useState(false);
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [botNameInput, setBotNameInput] = useState('');
  const [incomingMessages, setIncomingMessages] = useState([]);

  /**
   * Загрузка статуса авторизации при монтировании компонента
   */
  useEffect(() => {
    loadStatus();
    loadProviderStatus();
  }, []);

  /**
   * Подписка на входящие сообщения MAX Provider
   */
  useEffect(() => {
    const unsubscribe = window.electronAPI.max.providerOnMessage((message) => {
      console.log('[MaxAuthStatus] Входящее сообщение:', message);
      setIncomingMessages(prev => [...prev, message].slice(-10)); // Храним последние 10 сообщений
    });

    return () => unsubscribe();
  }, []);

  /**
   * Загрузка статуса авторизации MAX бота
   */
  const loadStatus = async () => {
    setStatus(prev => ({ ...prev, loading: true }));
      
    try {
      const result = await window.electronAPI.max.getStatus();
        
      // ЖЁСТКИЙ КОНТРОЛЬ: authorized === true ТОЛЬКО если authorized === true И есть botId
      if (result.success && result.authorized && result.botId) {
        setStatus({
          authorized: true,
          botId: result.botId,
          botName: result.botName,
          error: result.error,
          loading: false
        });
      } else {
        // Если authorized: true но нет botId - считаем это ошибкой
        if (result.authorized && !result.botId) {
          console.error('[MaxAuthStatus] КРИТИЧЕСКАЯ ОШИБКА: authorized: true но botId отсутствует!', result);
        }
        setStatus({
          authorized: false,
          botId: null,
          botName: null,
          error: result.error,
          loading: false
        });
      }
    } catch (error) {
      console.error('Ошибка при загрузке статуса MAX бота:', error);
      setStatus({
        authorized: false,
        botId: null,
        botName: null,
        error: error.message,
        loading: false
      });
    }
  };

  /**
   * Загрузка статуса MAX Provider
   */
  const loadProviderStatus = async () => {
    setProviderStatus(prev => ({ ...prev, loading: true }));
      
    try {
      const result = await window.electronAPI.max.providerGetStatus();
        
      if (result.success) {
        setProviderStatus({
          connected: result.status.connected,
          isPolling: result.status.isPolling,
          loading: false
        });
      } else {
        setProviderStatus({
          connected: false,
          isPolling: false,
          loading: false
        });
      }
    } catch (error) {
      console.error('Ошибка при загрузке статуса MAX Provider:', error);
      setProviderStatus({
        connected: false,
        isPolling: false,
        loading: false
      });
    }
  };

  /**
   * Сохранение токена бота
   */
  const handleSaveToken = async () => {
    if (!tokenInput.trim()) {
      setStatus(prev => ({ ...prev, error: 'Введите токен бота' }));
      return;
    }

    setSaveInProgress(true);
    setStatus(prev => ({ ...prev, error: null }));
    
    try {
      console.log('[MaxAuthStatus] Попытка сохранения токена бота...');
      const result = await window.electronAPI.max.saveToken(tokenInput.trim(), botNameInput.trim() || null);
      
      console.log('[MaxAuthStatus] Результат сохранения токена:', result);
      
      // ЖЁСТКИЙ КОНТРОЛЬ: success: true ТОЛЬКО если есть botId
      if (result.success && result.botId) {
        console.log('[MaxAuthStatus] Установка maxAccount в AppContext:', {
          connected: true,
          botId: result.botId,
          botName: result.botName || 'MAX Бот'
        });

        // Обновляем maxAccount в AppContext
        setMaxAccount({
          connected: true,
          bot: {
            id: result.botId,
            name: result.botName || 'MAX Бот'
          },
          token: null // Токен не храним в renderer для безопасности
        });

        console.log('[MaxAuthStatus] maxAccount успешно установлен в AppContext');

        // После успешного сохранения перезагружаем статус
        await loadStatus();
        setShowTokenInput(false);
        setTokenInput('');
        setBotNameInput('');
      } else {
        // Логируем проблему если success: true без botId
        if (result.success && !result.botId) {
          console.error('[MaxAuthStatus] КРИТИЧЕСКАЯ ОШИБКА: success: true но botId отсутствует!', result);
        }
        console.error('[MaxAuthStatus] Ошибка сохранения токена:', result.error);
        setStatus(prev => ({ ...prev, error: result.error || 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.' }));
      }
    } catch (error) {
      console.error('[MaxAuthStatus] Ошибка при сохранении токена бота:', error);
      setStatus(prev => ({ ...prev, error: error.message }));
    } finally {
      setSaveInProgress(false);
    }
  };

  /**
   * Выход из MAX бота
   */
  const handleLogout = async () => {
    if (!window.confirm('Вы уверены, что хотите отключить MAX бота?')) {
      return;
    }
    
    setLogoutInProgress(true);
    
    try {
      const result = await window.electronAPI.max.logout();
      
      if (result.success) {
        setStatus({
          authorized: false,
          botId: null,
          botName: null,
          error: null,
          loading: false
        });
        
        // Обновляем maxAccount в AppContext
        setMaxAccount({
          connected: false,
          bot: null,
          token: null
        });
        
        // Отключаем Provider при выходе
        if (providerStatus.connected) {
          await handleProviderDisconnect();
        }
      } else {
        setStatus(prev => ({ ...prev, error: result.error }));
      }
    } catch (error) {
      console.error('Ошибка при выходе из MAX бота:', error);
      setStatus(prev => ({ ...prev, error: error.message }));
    } finally {
      setLogoutInProgress(false);
    }
  };

  /**
   * Подключение MAX Provider
   */
  const handleProviderConnect = async () => {
    setProviderStatus(prev => ({ ...prev, loading: true }));
      
    try {
      const result = await window.electronAPI.max.providerConnect();
        
      if (result.success) {
        console.log('[MaxAuthStatus] MAX Provider подключён:', result);
        await loadProviderStatus();
      } else {
        console.error('[MaxAuthStatus] Ошибка подключения MAX Provider:', result.error);
        setStatus(prev => ({ ...prev, error: result.error }));
      }
    } catch (error) {
      console.error('Ошибка при подключении MAX Provider:', error);
      setStatus(prev => ({ ...prev, error: error.message }));
    } finally {
      setProviderStatus(prev => ({ ...prev, loading: false }));
    }
  };

  /**
   * Отключение MAX Provider
   */
  const handleProviderDisconnect = async () => {
    if (!window.confirm('Вы уверены, что хотите отключить MAX Provider?')) {
      return;
    }

    setProviderStatus(prev => ({ ...prev, loading: true }));

    try {
      const result = await window.electronAPI.max.providerDisconnect();

      if (result.success) {
        console.log('[MaxAuthStatus] MAX Provider отключён');
        await loadProviderStatus();
        setIncomingMessages([]); // Очищаем сообщения
      } else {
        console.error('[MaxAuthStatus] Ошибка отключения MAX Provider:', result.error);
        setStatus(prev => ({ ...prev, error: result.error }));
      }
    } catch (error) {
      console.error('Ошибка при отключении MAX Provider:', error);
      setStatus(prev => ({ ...prev, error: error.message }));
    } finally {
      setProviderStatus(prev => ({ ...prev, loading: false }));
    }
  };

  /**
   * Рендеринг состояния загрузки
   */
  if (status.loading) {
    return (
      <div className="max-auth-status max-auth-status--loading">
        <div className="max-auth-status__spinner"></div>
        <span className="max-auth-status__text">Загрузка...</span>
      </div>
    );
  }

  /**
   * Рендеринг формы ввода токена
   */
  if (showTokenInput) {
    return (
      <div className="max-auth-status max-auth-status--input">
        <div className="max-auth-status__icon max-auth-status__icon--max">MAX</div>
        <div className="max-auth-status__content">
          <div className="max-auth-status__title">Подключение MAX бота</div>
          <div className="max-auth-status__description">
            Введите токен бота из платформы MAX для партнёров
          </div>
          <div className="max-auth-status__form">
            <input
              type="text"
              className="max-auth-status__input"
              placeholder="Токен бота"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              disabled={saveInProgress}
            />
            <input
              type="text"
              className="max-auth-status__input"
              placeholder="Имя бота (опционально)"
              value={botNameInput}
              onChange={(e) => setBotNameInput(e.target.value)}
              disabled={saveInProgress}
            />
          </div>
          {status.error && (
            <div className="max-auth-status__error">{status.error}</div>
          )}
        </div>
        <div className="max-auth-status__actions">
          <button
            className="max-auth-status__button max-auth-status__button--secondary"
            onClick={() => {
              setShowTokenInput(false);
              setTokenInput('');
              setBotNameInput('');
              setStatus(prev => ({ ...prev, error: null }));
            }}
            disabled={saveInProgress}
          >
            Отмена
          </button>
          <button
            className="max-auth-status__button max-auth-status__button--primary"
            onClick={handleSaveToken}
            disabled={saveInProgress}
          >
            {saveInProgress ? 'Сохранение...' : 'Сохранить'}
          </button>
        </div>
      </div>
    );
  }

  /**
   * Рендеринг состояния ошибки
   */
  if (status.error && !status.authorized) {
    return (
      <div className="max-auth-status max-auth-status--error">
        <div className="max-auth-status__icon">⚠️</div>
        <div className="max-auth-status__content">
          <div className="max-auth-status__title">Ошибка авторизации</div>
          <div className="max-auth-status__error">{status.error}</div>
        </div>
        <button
          className="max-auth-status__button max-auth-status__button--primary"
          onClick={() => setShowTokenInput(true)}
        >
          Ввести токен
        </button>
      </div>
    );
  }

  /**
   * Рендеринг состояния авторизован
   */
  if (status.authorized) {
    const botDisplayName = status.botName || `ID: ${status.botId}`;

    return (
      <div className="max-auth-status max-auth-status--authorized">
        <div className="max-auth-status__icon max-auth-status__icon--max">MAX</div>
        <div className="max-auth-status__content">
          <div className="max-auth-status__title">MAX Бот</div>
          <div className="max-auth-status__user">{botDisplayName}</div>
          <div className="max-auth-status__note">
            Автопостинг через бота MAX
          </div>
          {/* Статус Provider */}
          <div className="max-auth-status__provider-status">
            <span className={`max-auth-status__provider-indicator ${providerStatus.connected && status.botId ? 'max-auth-status__provider-indicator--connected' : 'max-auth-status__provider-indicator--disconnected'}`}>
              {providerStatus.connected && status.botId ? '●' : '○'}
            </span>
            <span className="max-auth-status__provider-text">
              {providerStatus.connected && status.botId ? 'Provider подключён' : 'Provider не активен'}
              {providerStatus.isPolling && status.botId && ' (Long Polling)'}
            </span>
          </div>
          {/* Входящие сообщения */}
          {incomingMessages.length > 0 && (
            <div className="max-auth-status__messages">
              <div className="max-auth-status__messages-title">
                Входящие сообщения ({incomingMessages.length})
              </div>
              {incomingMessages.slice(-3).map((msg, idx) => (
                <div key={idx} className="max-auth-status__message">
                  <div className="max-auth-status__message-from">{msg.from.name}</div>
                  <div className="max-auth-status__message-text">{msg.text || '(без текста)'}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="max-auth-status__actions">
          <button
            className="max-auth-status__button max-auth-status__button--refresh"
            onClick={loadStatus}
            title="Обновить статус"
          >
            ↻
          </button>
          {providerStatus.connected && status.botId ? (
            <button
              className="max-auth-status__button max-auth-status__button--disconnect"
              onClick={handleProviderDisconnect}
              disabled={providerStatus.loading}
              title="Отключить Provider"
            >
              {providerStatus.loading ? 'Отключение...' : 'Provider'}
            </button>
          ) : (
            <button
              className="max-auth-status__button max-auth-status__button--connect"
              onClick={handleProviderConnect}
              disabled={providerStatus.loading || !status.botId}
              title={status.botId ? "Подключить Provider" : "Provider недоступен: botId не определён"}
            >
              {providerStatus.loading ? 'Подключение...' : status.botId ? 'Provider' : 'N/A'}
            </button>
          )}
          <button
            className="max-auth-status__button max-auth-status__button--logout"
            onClick={handleLogout}
            disabled={logoutInProgress}
            title="Отключить"
          >
            {logoutInProgress ? 'Отключение...' : 'Отключить'}
          </button>
        </div>
      </div>
    );
  }

  /**
   * Рендеринг состояния не авторизован
   */
  return (
    <div className="max-auth-status max-auth-status--unauthorized">
      <div className="max-auth-status__icon max-auth-status__icon--max">MAX</div>
      <div className="max-auth-status__content">
        <div className="max-auth-status__title">MAX Бот</div>
        <div className="max-auth-status__description">
          Подключите бота для автопостинга
        </div>
        <div className="max-auth-status__info">
          <span className="max-auth-status__info-text">
            Получите токен на платформе MAX для партнёров
          </span>
        </div>
      </div>
      <button
        className="max-auth-status__button max-auth-status__button--primary"
        onClick={() => setShowTokenInput(true)}
      >
        Ввести токен
      </button>
    </div>
  );
};

export default MaxAuthStatus;
