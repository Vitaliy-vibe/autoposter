import React from 'react';
import './Content.css';

function Content({ connectionStatus }) {
  const getStatusMessage = () => {
    switch (connectionStatus) {
      case 'connected':
        return 'Подключено к Electron';
      case 'error':
        return 'Ошибка соединения с Electron';
      case 'browser':
        return 'Запущено в браузере (без Electron)';
      default:
        return 'Проверка соединения...';
    }
  };

  const getStatusColor = () => {
    switch (connectionStatus) {
      case 'connected':
        return '#2ecc71';
      case 'error':
        return '#e74c3c';
      case 'browser':
        return '#f39c12';
      default:
        return '#95a5a6';
    }
  };

  return (
    <main className="content">
      <div className="content-container">
        <div className="welcome-section">
          <h2>Добро пожаловать в SMM Phoenix</h2>
          <p className="welcome-text">
            Десктопное приложение для автопостинга в социальные сети
          </p>
        </div>

        <div className="status-section">
          <div className="status-card">
            <h3>Статус приложения</h3>
            <div className="status-indicator" style={{ color: getStatusColor() }}>
              <span className="status-dot" style={{ backgroundColor: getStatusColor() }}></span>
              <span>{getStatusMessage()}</span>
            </div>
          </div>
        </div>

        <div className="features-section">
          <h3>Возможности</h3>
          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon">📝</div>
              <h4>Создание постов</h4>
              <p>Создавайте и редактируйте посты для социальных сетей</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">📅</div>
              <h4>Планирование</h4>
              <p>Запланируйте публикации на будущее</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">🔗</div>
              <h4>Множество сетей</h4>
              <p>Работайте с VK, Telegram и Одноклассниками</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">🤖</div>
              <h4>ИИ помощник</h4>
              <p>Генерируйте тексты с помощью искусственного интеллекта</p>
            </div>
          </div>
        </div>

        <div className="info-section">
          <h3>Информация</h3>
          <p className="info-text">
            Это MVP версия приложения. Функционал будет расширяться в будущих обновлениях.
          </p>
        </div>
      </div>
    </main>
  );
}

export default Content;
