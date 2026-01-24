import React from 'react';
import './Planner.css';

function Planner() {
  return (
    <div className="planner">
      <div className="planner-header">
        <h2>Планировщик</h2>
        <p className="planner-subtitle">Планирование публикаций</p>
      </div>

      <div className="planner-content">
        <div className="empty-state">
          <div className="empty-icon">📅</div>
          <h3>Нет запланированных публикаций</h3>
          <p>
            Здесь будут отображаться ваши запланированные публикации.
            Планируйте посты, чтобы автоматизировать их публикацию.
          </p>
          <button className="btn-primary">
            Запланировать пост
          </button>
        </div>
      </div>
    </div>
  );
}

export default Planner;
