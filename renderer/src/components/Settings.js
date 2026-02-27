import React, { useState } from 'react';
import VKAuthStatus from './VKAuthStatus';
import OKAuthStatus from './OKAuthStatus';
import MaxAuthStatus from './MaxAuthStatus';
import TelegramAuthStatus from './TelegramAuthStatus';
import './Settings.css';

function Settings() {
  const [autoStart, setAutoStart] = useState(false);
  const [minimizeToTray, setMinimizeToTray] = useState(true);
  const [showNotifications, setShowNotifications] = useState(true);

  return (
    <div className="settings">
      <div className="settings-header">
        <h2>Настройки</h2>
        <p className="settings-subtitle">Конфигурация приложения</p>
      </div>

      <div className="settings-content">
        <div className="settings-section">
          <h3>Социальные сети</h3>
          <VKAuthStatus />
          <TelegramAuthStatus />
          <OKAuthStatus />
          <MaxAuthStatus />
        </div>

        <div className="settings-section">
          <h3>Общие настройки</h3>
          
          <div className="setting-item">
            <label className="setting-label">
              <input
                type="checkbox"
                className="setting-checkbox"
                checked={autoStart}
                onChange={(e) => setAutoStart(e.target.checked)}
              />
              <span>Запускать при старте системы</span>
            </label>
          </div>

          <div className="setting-item">
            <label className="setting-label">
              <input
                type="checkbox"
                className="setting-checkbox"
                checked={minimizeToTray}
                onChange={(e) => setMinimizeToTray(e.target.checked)}
              />
              <span>Сворачивать в трей</span>
            </label>
          </div>

          <div className="setting-item">
            <label className="setting-label">
              <input
                type="checkbox"
                className="setting-checkbox"
                checked={showNotifications}
                onChange={(e) => setShowNotifications(e.target.checked)}
              />
              <span>Показывать уведомления</span>
            </label>
          </div>
        </div>

        <div className="settings-section">
          <h3>Внешний вид</h3>
          
          <div className="setting-item">
            <label className="setting-label">
              <span>Тема оформления</span>
              <select className="setting-select">
                <option value="light">Светлая</option>
                <option value="dark">Тёмная</option>
                <option value="auto">Системная</option>
              </select>
            </label>
          </div>

          <div className="setting-item">
            <label className="setting-label">
              <span>Язык интерфейса</span>
              <select className="setting-select">
                <option value="ru">Русский</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>
        </div>

        <div className="settings-section">
          <h3>О приложении</h3>
          
          <div className="setting-item">
            <label className="setting-label">
              <span>Версия</span>
              <span className="setting-value">0.1.0</span>
            </label>
          </div>

          <div className="setting-item">
            <label className="setting-label">
              <span>Платформа</span>
              <span className="setting-value">Linux</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Settings;
