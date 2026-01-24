import React from 'react';
import './Dashboard.css';

function Dashboard() {
  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h2>Дашборд</h2>
        <p className="dashboard-subtitle">Обзор вашего приложения</p>
      </div>

      <div className="dashboard-stats">
        <div className="stat-card">
          <div className="stat-icon">📝</div>
          <div className="stat-info">
            <h3>Посты</h3>
            <p className="stat-value">0</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">📅</div>
          <div className="stat-info">
            <h3>Запланировано</h3>
            <p className="stat-value">0</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">✅</div>
          <div className="stat-info">
            <h3>Опубликовано</h3>
            <p className="stat-value">0</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">🔗</div>
          <div className="stat-info">
            <h3>Социальные сети</h3>
            <p className="stat-value">0</p>
          </div>
        </div>
      </div>

      <div className="dashboard-content">
        <div className="info-card">
          <h3>Добро пожаловать в SMM Phoenix</h3>
          <p>
            Это дашборд для управления вашими публикациями в социальных сетях.
            Здесь вы сможете видеть статистику, управлять постами и планировать публикации.
          </p>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
