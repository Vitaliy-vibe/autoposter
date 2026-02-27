import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { TARGET_TYPES } from '../utils/target-types';
import './Socials.css';

/**
 * Компонент экрана "Соцсети"
 * Позволяет подключать и отключать аккаунты социальных сетей
 */
function Socials() {
  const {
    vkAccount, setVkAccount, vkTargets, toggleVkTarget, loadVkGroupsAndCreateTargets,
    telegramAccount, setTelegramAccount, telegramTargets, toggleTelegramTarget, setTelegramBotToken, loadTelegramChatsAndCreateTargets, addTelegramChatById,
    okAccount, setOkAccount, okTargets, toggleOkTarget, loadOkGroupsAndCreateTargets,
    maxAccount, setMaxAccount, maxTargets, toggleMaxTarget, loadMaxChatsAndCreateTargets
  } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [telegramTokenInput, setTelegramTokenInput] = useState('');
  const [showTelegramTokenDialog, setShowTelegramTokenDialog] = useState(false);
  const [showTelegramChatDialog, setShowTelegramChatDialog] = useState(false);
  const [telegramChatIdInput, setTelegramChatIdInput] = useState('');
  const [maxTokenInput, setMaxTokenInput] = useState('');
  const [maxBotNameInput, setMaxBotNameInput] = useState('');
  const [showMaxTokenDialog, setShowMaxTokenDialog] = useState(false);

  // Загрузка статуса авторизации при монтировании
  useEffect(() => {
    loadVkStatus();
    loadOkStatus();
    loadMaxStatus();
    loadTelegramStatus();
  }, []);

  /**
   * Загрузка статуса авторизации VK
   */
  const loadVkStatus = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.vk) {
        throw new Error('VK API недоступен');
      }

      const result = await window.electronAPI.vk.getStatus();

      if (result.success) {
        console.log('[Socials] Статус VK авторизации:', result);
        setVkAccount({
          connected: result.authorized,
          user: {
            id: result.userId,
            name: result.firstName && result.lastName 
              ? `${result.firstName} ${result.lastName}` 
              : null,
            avatar: null
          },
          token: null // Токен не храним в renderer для безопасности
        });
      } else {
        console.error('[Socials] Ошибка получения статуса VK:', result.error);
        setVkAccount({
          connected: false,
          user: null,
          token: null
        });
      }
    } catch (err) {
      console.error('[Socials] Ошибка при загрузке статуса VK:', err);
      setError(err.message);
      setVkAccount({
        connected: false,
        user: null,
        token: null
      });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Подключение VK аккаунта
   */
  const connectVK = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.vk) {
        throw new Error('VK API недоступен');
      }

      console.log('[Socials] Запуск авторизации VK');
      const result = await window.electronAPI.vk.authStart();

      if (result.success) {
        console.log('[Socials] Авторизация VK успешна:', result);
        // Перезагружаем статус после авторизации
        await loadVkStatus();
        // Загружаем группы и создаём targets
        await loadVkGroupsAndCreateTargets();
      } else {
        throw new Error(result.error || 'Ошибка авторизации');
      }
    } catch (err) {
      console.error('[Socials] Ошибка при подключении VK:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Отключение VK аккаунта
   */
  const disconnectVK = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.vk) {
        throw new Error('VK API недоступен');
      }

      console.log('[Socials] Выход из VK');
      const result = await window.electronAPI.vk.logout();

      if (result.success) {
        console.log('[Socials] Выход из VK успешен');
        setVkAccount({
          connected: false,
          user: null,
          token: null
        });
      } else {
        throw new Error(result.error || 'Ошибка выхода');
      }
    } catch (err) {
      console.error('[Socials] Ошибка при отключении VK:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Подключение Telegram бота
   */
  const connectTelegram = async () => {
    if (!telegramTokenInput.trim()) {
      setError('Введите токен бота');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.telegram) {
        throw new Error('Telegram API недоступен');
      }

      console.log('[Socials] Установка токена Telegram бота');
      const result = await setTelegramBotToken(telegramTokenInput.trim());

      if (result.success) {
        console.log('[Socials] Токен Telegram установлен успешно', result);
        setShowTelegramTokenDialog(false);
        setTelegramTokenInput('');
        // Загружаем чаты и создаём targets
        await loadTelegramChatsAndCreateTargets();
      } else {
        throw new Error(result.error || 'Ошибка установки токена');
      }
    } catch (err) {
      console.error('[Socials] Ошибка при подключении Telegram:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Отключение Telegram бота
   */
  const disconnectTelegram = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.telegram) {
        throw new Error('Telegram API недоступен');
      }

      console.log('[Socials] Выход из Telegram');
      const result = await window.electronAPI.telegram.logout();

      if (result.success) {
        console.log('[Socials] Выход из Telegram успешен');
        setTelegramAccount({
          connected: false,
          bot: null,
          token: null
        });
      } else {
        throw new Error(result.error || 'Ошибка выхода');
      }
    } catch (err) {
      console.error('[Socials] Ошибка при отключении Telegram:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Добавление Telegram чата вручную по ID
   */
  const handleAddTelegramChat = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!telegramChatIdInput.trim()) {
        throw new Error('Введите ID чата');
      }

      console.log('[Socials] Добавление чата по ID:', telegramChatIdInput);
      const result = await addTelegramChatById(telegramChatIdInput.trim());

      if (result.success) {
        console.log('[Socials] Чат добавлен успешно:', result.target);
        setTelegramChatIdInput('');
        setShowTelegramChatDialog(false);
      } else {
        throw new Error(result.error || 'Ошибка добавления чата');
      }
    } catch (err) {
      console.error('[Socials] Ошибка при добавлении чата:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Загрузка статуса авторизации Telegram
   */
  const loadTelegramStatus = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.telegram) {
        throw new Error('Telegram API недоступен');
      }

      const result = await window.electronAPI.telegram.getStatus();

      if (result.success) {
        console.log('[Socials] Статус Telegram авторизации:', {
          authorized: result.authorized,
          botId: result.botId,
          botName: result.botName
        });
        setTelegramAccount({
          connected: result.authorized,
          bot: result.authorized ? {
            id: result.botId,
            name: result.botName
          } : null,
          token: null // Токен не храним в renderer для безопасности
        });
      } else {
        console.error('[Socials] Ошибка получения статуса Telegram:', result.error);
        setTelegramAccount({
          connected: false,
          bot: null,
          token: null
        });
      }
    } catch (err) {
      console.error('[Socials] Ошибка при загрузке статуса Telegram:', err);
      setError(err.message);
      setTelegramAccount({
        connected: false,
        bot: null,
        token: null
      });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Подключение OK через VK ID Widget (новый подход)
   */
  const connectOK = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.okWidget) {
        throw new Error('OK Widget API недоступен');
      }

      console.log('[Socials] Запуск авторизации OK через VK ID Widget');

      // Запускаем авторизацию через VK ID Widget
      const result = await window.electronAPI.okWidget.authStart();
      console.log('[Socials] Результат авторизации OK:', result);

      if (result.success && result.authorized) {
        // Перезагружаем статус после авторизации
        await loadOkStatus();
        // Загружаем группы и создаём targets
        await loadOkGroupsAndCreateTargets();
      } else {
        throw new Error(result.error || 'Ошибка авторизации');
      }

    } catch (err) {
      console.error('[Socials] Ошибка авторизации OK через VK ID Widget:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Отключение OK через VK ID Widget
   */
  const disconnectOK = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.okWidget) {
        throw new Error('OK Widget API недоступен');
      }

      console.log('[Socials] Выход из OK');
      const result = await window.electronAPI.okWidget.logout();

      if (result.success) {
        console.log('[Socials] Выход из OK успешен');
        setOkAccount({
          connected: false,
          user: null,
          token: null
        });
      } else {
        throw new Error(result.error || 'Ошибка выхода');
      }
    } catch (err) {
      console.error('[Socials] Ошибка при отключении OK:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Загрузка статуса авторизации OK через VK ID Widget
   */
  const loadOkStatus = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.okWidget) {
        throw new Error('OK Widget API недоступен');
      }

      const result = await window.electronAPI.okWidget.getStatus();

      if (result.success) {
        console.log('[Socials] Статус OK авторизации:', {
          authorized: result.authorized,
          provider: result.provider,
          userId: result.userId
        });
        setOkAccount({
          connected: result.authorized,
          user: result.authorized ? {
            id: result.userId,
            name: result.firstName && result.lastName
              ? `${result.firstName} ${result.lastName}`
              : null,
            avatar: null
          } : null,
          token: null // Токен не храним в renderer для безопасности
        });
      } else {
        console.error('[Socials] Ошибка получения статуса OK:', result.error);
        setOkAccount({
          connected: false,
          user: null,
          token: null
        });
      }
    } catch (err) {
      console.error('[Socials] Ошибка при загрузке статуса OK:', err);
      setError(err.message);
      setOkAccount({
        connected: false,
        user: null,
        token: null
      });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Загрузка статуса авторизации MAX
   */
  const loadMaxStatus = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.max) {
        throw new Error('MAX API недоступен');
      }

      const result = await window.electronAPI.max.getStatus();

      if (result.success) {
        console.log('[Socials] Статус MAX авторизации:', {
          authorized: result.authorized,
          botId: result.botId,
          botName: result.botName
        });
        setMaxAccount({
          connected: result.authorized,
          bot: result.authorized ? {
            id: result.botId,
            name: result.botName || 'MAX Бот'
          } : null,
          token: null // Токен не храним в renderer для безопасности
        });
      } else {
        console.error('[Socials] Ошибка получения статуса MAX:', result.error);
        setMaxAccount({
          connected: false,
          bot: null,
          token: null
        });
      }
    } catch (err) {
      console.error('[Socials] Ошибка при загрузке статуса MAX:', err);
      setError(err.message);
      setMaxAccount({
        connected: false,
        bot: null,
        token: null
      });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Подключение MAX бота
   */
  const connectMAX = async () => {
    if (!maxTokenInput.trim()) {
      setError('Введите токен бота');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.max) {
        throw new Error('MAX API недоступен');
      }

      console.log('[Socials] Сохранение токена MAX бота');
      const result = await window.electronAPI.max.saveToken(maxTokenInput.trim(), maxBotNameInput.trim() || null);

      if (result.success && result.botId) {
        console.log('[Socials] Токен MAX сохранён успешно', result);
        setShowMaxTokenDialog(false);
        setMaxTokenInput('');
        setMaxBotNameInput('');
        
        // Обновляем maxAccount в AppContext
        setMaxAccount({
          connected: true,
          bot: {
            id: result.botId,
            name: result.botName || 'MAX Бот'
          },
          token: null
        });
        
        // Загружаем чаты и создаём targets
        await loadMaxChatsAndCreateTargets();
      } else {
        throw new Error(result.error || 'Ошибка сохранения токена');
      }
    } catch (err) {
      console.error('[Socials] Ошибка при подключении MAX:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Отключение MAX бота
   */
  const disconnectMAX = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!window.electronAPI?.max) {
        throw new Error('MAX API недоступен');
      }

      console.log('[Socials] Выход из MAX');
      const result = await window.electronAPI.max.logout();

      if (result.success) {
        console.log('[Socials] Выход из MAX успешен');
        setMaxAccount({
          connected: false,
          bot: null,
          token: null
        });
      } else {
        throw new Error(result.error || 'Ошибка выхода');
      }
    } catch (err) {
      console.error('[Socials] Ошибка при отключении MAX:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="socials">
      <div className="socials-header">
        <h1>Соцсети</h1>
        <p className="socials-subtitle">Подключите аккаунты социальных сетей для публикации</p>
      </div>

      {error && (
        <div className="socials-error">
          <span className="error-icon">⚠️</span>
          <span className="error-message">{error}</span>
          <button 
            className="error-close" 
            onClick={() => setError(null)}
          >
            ✕
          </button>
        </div>
      )}

      <div className="socials-content">
        {/* VK Card */}
        <div className="social-card social-card-vk">
          <div className="social-card-header">
            <div className="social-card-icon social-card-icon-vk">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="white" xmlns="http://www.w3.org/2000/svg">
                <path d="M15.684 9.297c-.026-.309-.034-.447-.034-.447s-.027-1.873.735-1.975c.762-.102 1.724 1.617 1.724 1.617s3.433 5.479 4.625 5.393c1.192-.085 1.192-1.873 1.192-1.873s-.085-1.192-.51-2.553c-.425-1.361-1.361-3.403-1.361-3.403s-.255-.595-.68-.595c-.425 0-.51.595-.51.595l-2.383.085s-.255-.085-.595.17c-.34.255-.595.85-.595.85s-.85 2.128-1.786 3.744c-.936 1.617-1.445 1.531-1.617 1.445-.34-.17-.255-1.361-.255-1.361s.026-2.213-.425-2.553c-.451-.34-1.192-.17-1.192-.17s-2.723.17-3.744 2.043c-.34.595-.085.85-.085.85s3.063-.34 3.318 1.957c.255 2.298-.85 4.851-.85 4.851s-.595 1.277-1.107 1.277c-.511 0-.511-.68-.511-.68s.085-1.957.34-2.723c.255-.766.511-1.277.511-1.277s.34-.68-.34-.68c-.68 0-1.445.68-1.445.68s-1.192 1.617-1.277 3.063c-.085 1.445.34 2.213.34 2.213s.595 1.107 1.957 1.107c1.361 0 2.553-1.361 2.553-1.361s2.213-3.318 2.638-3.914c.425-.595.85-.595.85-.595s.425 0 .425.595c0 .595-.17 1.786-.17 1.786s-.085 1.531.511 1.957c.595.425 1.531-.17 1.531-.17s1.107-.68 1.617-1.786c.51-1.107.595-2.213.595-2.213s.085-.936-.17-1.107z"/>
              </svg>
            </div>
            <div className="social-card-title">
              <h2>VK</h2>
              <span className="social-card-badge">ВКонтакте</span>
            </div>
          </div>

          <div className="social-card-body">
            {loading ? (
              <div className="social-card-loading">
                <div className="spinner"></div>
                <span>Загрузка...</span>
              </div>
            ) : vkAccount.connected && vkAccount.user ? (
              <div className="social-card-connected">
                <div className="social-user-info">
                  <div className="social-avatar">
                    {vkAccount.user.avatar ? (
                      <img src={vkAccount.user.avatar} alt={vkAccount.user.name} />
                    ) : (
                      <div className="social-avatar-placeholder">
                        {vkAccount.user.name ? vkAccount.user.name.charAt(0) : 'V'}
                      </div>
                    )}
                  </div>
                  <div className="social-user-details">
                    <p className="social-user-name">{vkAccount.user.name || 'Пользователь'}</p>
                    <p className="social-user-id">ID: {vkAccount.user.id}</p>
                  </div>
                </div>
                <div className="social-status-badge social-status-connected">
                  <span className="status-dot"></span>
                  <span>Подключено</span>
                </div>

                {/* Каналы публикации */}
                {vkTargets.length > 0 && (
                  <div className="social-targets">
                    <h4 className="social-targets-title">Каналы публикации</h4>
                    <div className="social-targets-list">
                      {vkTargets.map(target => (
                        <div 
                          key={target.id} 
                          className={`social-target-item ${target.active ? 'active' : 'inactive'}`}
                        >
                          <div className="social-target-icon">
                            {target.name?.[0]?.toUpperCase() || '•'}
                          </div>
                          <div className="social-target-info">
                            <p className="social-target-name">{target.name}</p>
                            <p className="social-target-type">
                              {target.type === 'vk_user' ? 'Личная страница' : 'Группа'}
                            </p>
                          </div>
                          <button 
                            className={`social-target-toggle ${target.active ? 'active' : 'inactive'}`}
                            onClick={() => toggleVkTarget(target.id)}
                            disabled={loading}
                          >
                            {target.active ? '✓' : '○'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="social-card-disconnected">
                <div className="social-status-badge social-status-disconnected">
                  <span className="status-dot"></span>
                  <span>Не подключено</span>
                </div>
                <p className="social-description">
                  Подключите аккаунт VK для публикации постов
                </p>
              </div>
            )}
          </div>

          <div className="social-card-footer">
            {vkAccount.connected ? (
              <button 
                className="btn btn-danger"
                onClick={disconnectVK}
                disabled={loading}
              >
                <span className="btn-icon">✕</span>
                <span className="btn-text">Отключить</span>
              </button>
            ) : (
              <button 
                className="btn btn-primary"
                onClick={connectVK}
                disabled={loading}
              >
                <span className="btn-icon">+</span>
                <span className="btn-text">Подключить VK</span>
              </button>
            )}
          </div>
        </div>

        {/* Telegram Card */}
        <div className="social-card social-card-telegram">
          <div className="social-card-header">
            <div className="social-card-icon social-card-icon-telegram">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="white" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .37z"/>
              </svg>
            </div>
            <div className="social-card-title">
              <h2>Telegram</h2>
              <span className="social-card-badge">Telegram</span>
            </div>
          </div>

          <div className="social-card-body">
            {loading ? (
              <div className="social-card-loading">
                <div className="spinner"></div>
                <span>Загрузка...</span>
              </div>
            ) : telegramAccount.connected && telegramAccount.bot ? (
              <div className="social-card-connected">
                <div className="social-user-info">
                  <div className="social-avatar">
                    <div className="social-avatar-placeholder">
                      {telegramAccount.bot.name ? telegramAccount.bot.name.charAt(0).toUpperCase() : 'T'}
                    </div>
                  </div>
                  <div className="social-user-details">
                    <p className="social-user-name">{telegramAccount.bot.name || 'Бот'}</p>
                    <p className="social-user-id">ID: {telegramAccount.bot.id}</p>
                  </div>
                </div>
                <div className="social-status-badge social-status-connected">
                  <span className="status-dot"></span>
                  <span>Подключено</span>
                </div>

                {/* Каналы публикации */}
                {telegramTargets.length > 0 && (
                  <div className="social-targets">
                    <h4 className="social-targets-title">Каналы публикации</h4>
                    <div className="social-targets-list">
                      {telegramTargets.map(target => (
                        <div
                          key={target.id}
                          className={`social-target-item ${target.active ? 'active' : 'inactive'}`}
                        >
                          <div className="social-target-icon">
                            {target.name?.[0]?.toUpperCase() || '•'}
                          </div>
                          <div className="social-target-info">
                            <p className="social-target-name">{target.name}</p>
                            <p className="social-target-type">
                              {target.type === TARGET_TYPES.TELEGRAM_CHANNEL ? 'Канал' : 'Группа'}
                            </p>
                          </div>
                          <button
                            className={`social-target-toggle ${target.active ? 'active' : 'inactive'}`}
                            onClick={() => toggleTelegramTarget(target.id)}
                            disabled={loading}
                          >
                            {target.active ? '✓' : '○'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Кнопка добавления чата вручную */}
                {telegramAccount.connected && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowTelegramChatDialog(true)}
                    disabled={loading}
                    style={{ marginTop: '10px', width: '100%' }}
                  >
                    <span className="btn-icon">+</span>
                    <span className="btn-text">Добавить чат по ID</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="social-card-disconnected">
                <div className="social-status-badge social-status-disconnected">
                  <span className="status-dot"></span>
                  <span>Не подключено</span>
                </div>
                <p className="social-description">
                  Подключите Telegram бота для публикации постов
                </p>
              </div>
            )}
          </div>

          <div className="social-card-footer">
            {telegramAccount.connected ? (
              <button
                className="btn btn-danger"
                onClick={disconnectTelegram}
                disabled={loading}
              >
                <span className="btn-icon">✕</span>
                <span className="btn-text">Отключить</span>
              </button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={() => setShowTelegramTokenDialog(true)}
                disabled={loading}
              >
                <span className="btn-icon">+</span>
                <span className="btn-text">Подключить</span>
              </button>
            )}
          </div>
        </div>

        {/* OK Card */}
        <div className="social-card social-card-ok">
          <div className="social-card-header">
            <div className="social-card-icon social-card-icon-ok">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="white" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z"/>
              </svg>
            </div>
            <div className="social-card-title">
              <h2>OK</h2>
              <span className="social-card-badge">Одноклассники</span>
            </div>
          </div>

          <div className="social-card-body">
            {loading ? (
              <div className="social-card-loading">
                <div className="spinner"></div>
                <span>Загрузка...</span>
              </div>
            ) : okAccount.connected && okAccount.user ? (
              <div className="social-card-connected">
                <div className="social-user-info">
                  <div className="social-avatar">
                    {okAccount.user.avatar ? (
                      <img src={okAccount.user.avatar} alt={okAccount.user.name} />
                    ) : (
                      <div className="social-avatar-placeholder">
                        {okAccount.user.name ? okAccount.user.name.charAt(0) : 'O'}
                      </div>
                    )}
                  </div>
                  <div className="social-user-details">
                    <p className="social-user-name">{okAccount.user.name || 'Пользователь'}</p>
                    <p className="social-user-id">ID: {okAccount.user.id}</p>
                  </div>
                </div>
                <div className="social-status-badge social-status-connected">
                  <span className="status-dot"></span>
                  <span>Подключено</span>
                </div>

                {/* Каналы публикации */}
                {okTargets.length > 0 && (
                  <div className="social-targets">
                    <h4 className="social-targets-title">Каналы публикации</h4>
                    <div className="social-targets-list">
                      {okTargets.map(target => (
                        <div
                          key={target.id}
                          className={`social-target-item ${target.active ? 'active' : 'inactive'}`}
                        >
                          <div className="social-target-icon">
                            {target.name?.[0]?.toUpperCase() || '•'}
                          </div>
                          <div className="social-target-info">
                            <p className="social-target-name">{target.name}</p>
                            <p className="social-target-type">
                              {target.type === 'ok_user' ? 'Личная страница' : 'Группа'}
                            </p>
                          </div>
                          <button
                            className={`social-target-toggle ${target.active ? 'active' : 'inactive'}`}
                            onClick={() => toggleOkTarget(target.id)}
                            disabled={loading}
                          >
                            {target.active ? '✓' : '○'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="social-card-disconnected">
                <div className="social-status-badge social-status-disconnected">
                  <span className="status-dot"></span>
                  <span>Не подключено</span>
                </div>
                <p className="social-description">
                  Подключите аккаунт Одноклассники через VK ID для публикации постов
                </p>
              </div>
            )}
          </div>

          <div className="social-card-footer">
            {okAccount.connected ? (
              <button
                className="btn btn-danger"
                onClick={disconnectOK}
                disabled={loading}
              >
                <span className="btn-icon">✕</span>
                <span className="btn-text">Отключить</span>
              </button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={connectOK}
                disabled={loading}
              >
                <span className="btn-icon">+</span>
                <span className="btn-text">Подключить через VK ID</span>
              </button>
            )}
          </div>
        </div>

        {/* Telegram Token Dialog */}
        {showTelegramTokenDialog && (
          <div className="modal-overlay" onClick={() => setShowTelegramTokenDialog(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Подключение Telegram бота</h3>
                <button
                  className="modal-close"
                  onClick={() => setShowTelegramTokenDialog(false)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <p className="modal-description">
                  Получите токен бота через <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">@BotFather</a>
                </p>
                <div className="form-group">
                  <label htmlFor="telegram-token">Токен бота</label>
                  <input
                    id="telegram-token"
                    type="password"
                    className="input-field"
                    placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                    value={telegramTokenInput}
                    onChange={(e) => setTelegramTokenInput(e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="modal-actions">
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowTelegramTokenDialog(false)}
                    disabled={loading}
                  >
                    Отмена
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={connectTelegram}
                    disabled={loading || !telegramTokenInput.trim()}
                  >
                    {loading ? 'Подключение...' : 'Подключить'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Telegram Chat Dialog */}
        {showTelegramChatDialog && (
          <div className="modal-overlay" onClick={() => setShowTelegramChatDialog(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Добавление Telegram чата</h3>
                <button
                  className="modal-close"
                  onClick={() => setShowTelegramChatDialog(false)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <p className="modal-description">
                  Введите ID чата или канала, в который хотите публиковать посты.
                  Бот должен быть добавлен в чат/канал и иметь права на публикацию.
                </p>
                <div className="form-group">
                  <label htmlFor="telegram-chat-id">ID чата</label>
                  <input
                    id="telegram-chat-id"
                    type="text"
                    className="input-field"
                    placeholder="-1001234567890"
                    value={telegramChatIdInput}
                    onChange={(e) => setTelegramChatIdInput(e.target.value)}
                    disabled={loading}
                  />
                  <p className="form-hint">
                    Для каналов: -100XXXXXXXXXX (откройте канал в веб-версии и посмотрите в URL)
                  </p>
                </div>
                {error && (
                  <div className="error-message">
                    {error}
                  </div>
                )}
                <div className="modal-actions">
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowTelegramChatDialog(false)}
                    disabled={loading}
                  >
                    Отмена
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={handleAddTelegramChat}
                    disabled={loading || !telegramChatIdInput.trim()}
                  >
                    {loading ? 'Добавление...' : 'Добавить'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MAX Card */}
        <div className="social-card social-card-max">
          <div className="social-card-header">
            <div className="social-card-icon social-card-icon-max">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="white" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z"/>
              </svg>
            </div>
            <div className="social-card-title">
              <h2>MAX</h2>
              <span className="social-card-badge">MAX Бот</span>
            </div>
          </div>

          <div className="social-card-body">
            {loading ? (
              <div className="social-card-loading">
                <div className="spinner"></div>
                <span>Загрузка...</span>
              </div>
            ) : maxAccount.connected && maxAccount.bot ? (
              <div className="social-card-connected">
                <div className="social-user-info">
                  <div className="social-avatar">
                    <div className="social-avatar-placeholder">
                      {maxAccount.bot.name ? maxAccount.bot.name.charAt(0).toUpperCase() : 'M'}
                    </div>
                  </div>
                  <div className="social-user-details">
                    <p className="social-user-name">{maxAccount.bot.name || 'MAX Бот'}</p>
                    <p className="social-user-id">ID: {maxAccount.bot.id}</p>
                  </div>
                </div>
                <div className="social-status-badge social-status-connected">
                  <span className="status-dot"></span>
                  <span>Подключено</span>
                </div>

                {/* Каналы публикации */}
                {maxTargets.length > 0 && (
                  <div className="social-targets">
                    <h4 className="social-targets-title">Каналы публикации</h4>
                    <div className="social-targets-list">
                      {maxTargets.map(target => (
                        <div
                          key={target.id}
                          className={`social-target-item ${target.active ? 'active' : 'inactive'}`}
                        >
                          <div className="social-target-icon">
                            {target.name?.[0]?.toUpperCase() || '•'}
                          </div>
                          <div className="social-target-info">
                            <p className="social-target-name">{target.name}</p>
                            <p className="social-target-type">
                              {target.type === TARGET_TYPES.MAX_BOT ? 'Бот' : target.type === TARGET_TYPES.MAX_GROUP ? 'Группа' : 'Чат'}
                            </p>
                          </div>
                          <button
                            className={`social-target-toggle ${target.active ? 'active' : 'inactive'}`}
                            onClick={() => toggleMaxTarget(target.id)}
                            disabled={loading}
                          >
                            {target.active ? '✓' : '○'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="social-card-disconnected">
                <div className="social-status-badge social-status-disconnected">
                  <span className="status-dot"></span>
                  <span>Не подключено</span>
                </div>
                <p className="social-description">
                  Подключите MAX бота для публикации постов
                </p>
              </div>
            )}
          </div>

          <div className="social-card-footer">
            {maxAccount.connected ? (
              <button
                className="btn btn-danger"
                onClick={disconnectMAX}
                disabled={loading}
              >
                <span className="btn-icon">✕</span>
                <span className="btn-text">Отключить</span>
              </button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={() => setShowMaxTokenDialog(true)}
                disabled={loading}
              >
                <span className="btn-icon">+</span>
                <span className="btn-text">Подключить</span>
              </button>
            )}
          </div>
        </div>

        {/* MAX Token Dialog */}
        {showMaxTokenDialog && (
          <div className="modal-overlay" onClick={() => setShowMaxTokenDialog(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Подключение MAX бота</h3>
                <button
                  className="modal-close"
                  onClick={() => setShowMaxTokenDialog(false)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <p className="modal-description">
                  Получите токен бота на платформе MAX для партнёров
                </p>
                <div className="form-group">
                  <label htmlFor="max-token">Токен бота</label>
                  <input
                    id="max-token"
                    type="password"
                    className="input-field"
                    placeholder="Введите токен бота MAX"
                    value={maxTokenInput}
                    onChange={(e) => setMaxTokenInput(e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="max-bot-name">Имя бота (опционально)</label>
                  <input
                    id="max-bot-name"
                    type="text"
                    className="input-field"
                    placeholder="Например: My MAX Bot"
                    value={maxBotNameInput}
                    onChange={(e) => setMaxBotNameInput(e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="modal-actions">
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowMaxTokenDialog(false)}
                    disabled={loading}
                  >
                    Отмена
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={connectMAX}
                    disabled={loading || !maxTokenInput.trim()}
                  >
                    {loading ? 'Подключение...' : 'Подключить'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Socials;
