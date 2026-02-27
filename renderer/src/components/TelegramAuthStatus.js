import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import './TelegramAuthStatus.css';

/**
 * Компонент для отображения статуса авторизации Telegram бота
 * и управления подключением к Telegram боту
 *
 * Telegram Bot Documentation:
 * - https://core.telegram.org/bots/api
 * - Токен бота получается через @BotFather
 */
const TelegramAuthStatus = () => {
  const { setTelegramAccount } = useApp();
  const [status, setStatus] = useState({
    authorized: false,
    botId: null,
    botName: null,
    error: null,
    loading: true
  });
  const [saveInProgress, setSaveInProgress] = useState(false);
  const [logoutInProgress, setLogoutInProgress] = useState(false);
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  /**
   * Загрузка статуса авторизации при монтировании компонента
   */
  useEffect(() => {
    loadStatus();
  }, []);

  /**
   * Загрузка статуса авторизации Telegram бота
   */
  const loadStatus = async () => {
    setStatus(prev => ({ ...prev, loading: true }));

    try {
      const result = await window.electronAPI.telegram.getStatus();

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
          console.error('[TelegramAuthStatus] КРИТИЧЕСКАЯ ОШИБКА: authorized: true но botId отсутствует!', result);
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
      console.error('Ошибка при загрузке статуса Telegram бота:', error);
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
      console.log('[TelegramAuthStatus] Попытка сохранения токена бота...');
      const result = await window.electronAPI.telegram.setToken(tokenInput.trim());

      console.log('[TelegramAuthStatus] Результат сохранения токена:', result);

      // ЖЁСТКИЙ КОНТРОЛЬ: success: true ТОЛЬКО если есть botId
      if (result.success && result.botId) {
        console.log('[TelegramAuthStatus] Установка telegramAccount в AppContext:', {
          connected: true,
          botId: result.botId,
          botName: result.botName || 'Telegram Bot'
        });

        // Обновляем telegramAccount в AppContext
        setTelegramAccount({
          connected: true,
          bot: {
            id: result.botId,
            name: result.botName || 'Telegram Bot'
          },
          token: null // Токен не храним в renderer для безопасности
        });

        console.log('[TelegramAuthStatus] telegramAccount успешно установлен в AppContext');

        // После успешного сохранения перезагружаем статус
        await loadStatus();
        setShowTokenInput(false);
        setTokenInput('');
      } else {
        // Логируем проблему если success: true без botId
        if (result.success && !result.botId) {
          console.error('[TelegramAuthStatus] КРИТИЧЕСКАЯ ОШИБКА: success: true но botId отсутствует!', result);
        }
        console.error('[TelegramAuthStatus] Ошибка сохранения токена:', result.error);
        setStatus(prev => ({ ...prev, error: result.error || 'Не удалось получить информацию о боте. Проверьте токен и доступность Telegram API.' }));
      }
    } catch (error) {
      console.error('[TelegramAuthStatus] Ошибка при сохранении токена бота:', error);
      setStatus(prev => ({ ...prev, error: error.message }));
    } finally {
      setSaveInProgress(false);
    }
  };

  /**
   * Выход из Telegram бота
   */
  const handleLogout = async () => {
    if (!window.confirm('Вы уверены, что хотите отключить Telegram бота?')) {
      return;
    }

    setLogoutInProgress(true);

    try {
      const result = await window.electronAPI.telegram.logout();

      if (result.success) {
        setStatus({
          authorized: false,
          botId: null,
          botName: null,
          error: null,
          loading: false
        });

        // Обновляем telegramAccount в AppContext
        setTelegramAccount({
          connected: false,
          bot: null,
          token: null
        });
      } else {
        setStatus(prev => ({ ...prev, error: result.error }));
      }
    } catch (error) {
      console.error('Ошибка при выходе из Telegram бота:', error);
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
      <div className="telegram-auth-status telegram-auth-status--loading">
        <div className="telegram-auth-status__spinner"></div>
        <span className="telegram-auth-status__text">Загрузка...</span>
      </div>
    );
  }

  /**
   * Рендеринг формы ввода токена
   */
  if (showTokenInput) {
    return (
      <div className="telegram-auth-status telegram-auth-status--input">
        <div className="telegram-auth-status__icon telegram-auth-status__icon--telegram">
          <svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.11.02-1.93 1.23-5.46 3.62-.51.35-.98.52-1.4.51-.46-.01-1.35-.26-2.01-.48-.81-.27-1.44-.42-1.38-.88.03-.24.37-.49 1.03-.75 4.04-1.76 6.74-2.92 8.09-3.48 3.85-1.6 4.64-1.89 5.17-1.9.11 0 .37.03.54.17.14.12.18.28.2.45-.02.07-.02.13-.03.27z"/>
          </svg>
        </div>
        <div className="telegram-auth-status__content">
          <div className="telegram-auth-status__title">Подключение Telegram бота</div>
          <div className="telegram-auth-status__description">
            Введите токен бота от @BotFather
          </div>
          <div className="telegram-auth-status__form">
            <input
              type="text"
              className="telegram-auth-status__input"
              placeholder="Токен бота (например: 123456789:ABCdefGHIjklMNOpqrsTUVwxyz)"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              disabled={saveInProgress}
            />
          </div>
          {status.error && (
            <div className="telegram-auth-status__error">{status.error}</div>
          )}
          <div className="telegram-auth-status__help">
            <p>Как получить токен:</p>
            <ol>
              <li>Откройте @BotFather в Telegram</li>
              <li>Отправьте команду /newbot</li>
              <li>Следуйте инструкциям</li>
              <li>Скопируйте полученный токен</li>
            </ol>
          </div>
        </div>
        <div className="telegram-auth-status__actions">
          <button
            className="telegram-auth-status__button telegram-auth-status__button--secondary"
            onClick={() => {
              setShowTokenInput(false);
              setTokenInput('');
              setStatus(prev => ({ ...prev, error: null }));
            }}
            disabled={saveInProgress}
          >
            Отмена
          </button>
          <button
            className="telegram-auth-status__button telegram-auth-status__button--primary"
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
      <div className="telegram-auth-status telegram-auth-status--error">
        <div className="telegram-auth-status__icon">⚠️</div>
        <div className="telegram-auth-status__content">
          <div className="telegram-auth-status__title">Ошибка авторизации</div>
          <div className="telegram-auth-status__error">{status.error}</div>
        </div>
        <button
          className="telegram-auth-status__button telegram-auth-status__button--primary"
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
      <div className="telegram-auth-status telegram-auth-status--authorized">
        <div className="telegram-auth-status__icon telegram-auth-status__icon--telegram">
          <svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.11.02-1.93 1.23-5.46 3.62-.51.35-.98.52-1.4.51-.46-.01-1.35-.26-2.01-.48-.81-.27-1.44-.42-1.38-.88.03-.24.37-.49 1.03-.75 4.04-1.76 6.74-2.92 8.09-3.48 3.85-1.6 4.64-1.89 5.17-1.9.11 0 .37.03.54.17.14.12.18.28.2.45-.02.07-.02.13-.03.27z"/>
          </svg>
        </div>
        <div className="telegram-auth-status__content">
          <div className="telegram-auth-status__title">Telegram Бот</div>
          <div className="telegram-auth-status__user">{botDisplayName}</div>
          <div className="telegram-auth-status__note">
            Автопостинг через бота Telegram
          </div>
          <div className="telegram-auth-status__info">
            <span className="telegram-auth-status__info-text">
              Бот должен быть добавлен в канал/группу как администратор
            </span>
          </div>
        </div>
        <div className="telegram-auth-status__actions">
          <button
            className="telegram-auth-status__button telegram-auth-status__button--refresh"
            onClick={loadStatus}
            title="Обновить статус"
          >
            ↻
          </button>
          <button
            className="telegram-auth-status__button telegram-auth-status__button--logout"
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
    <div className="telegram-auth-status telegram-auth-status--unauthorized">
      <div className="telegram-auth-status__icon telegram-auth-status__icon--telegram">
        <svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.11.02-1.93 1.23-5.46 3.62-.51.35-.98.52-1.4.51-.46-.01-1.35-.26-2.01-.48-.81-.27-1.44-.42-1.38-.88.03-.24.37-.49 1.03-.75 4.04-1.76 6.74-2.92 8.09-3.48 3.85-1.6 4.64-1.89 5.17-1.9.11 0 .37.03.54.17.14.12.18.28.2.45-.02.07-.02.13-.03.27z"/>
        </svg>
      </div>
      <div className="telegram-auth-status__content">
        <div className="telegram-auth-status__title">Telegram Бот</div>
        <div className="telegram-auth-status__description">
          Подключите бота для автопостинга
        </div>
        <div className="telegram-auth-status__info">
          <span className="telegram-auth-status__info-text">
            Получите токен через @BotFather
          </span>
        </div>
      </div>
      <button
        className="telegram-auth-status__button telegram-auth-status__button--primary"
        onClick={() => setShowTokenInput(true)}
      >
        Ввести токен
      </button>
    </div>
  );
};

export default TelegramAuthStatus;
