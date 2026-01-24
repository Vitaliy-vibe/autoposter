import React from 'react';
import './Posts.css';

function Posts() {
  return (
    <div className="posts">
      <div className="posts-header">
        <h2>Посты</h2>
        <p className="posts-subtitle">Управление вашими публикациями</p>
      </div>

      <div className="posts-content">
        <div className="empty-state">
          <div className="empty-icon">📝</div>
          <h3>Нет постов</h3>
          <p>
            Здесь будут отображаться ваши посты для социальных сетей.
            Создайте первый пост, чтобы начать работу.
          </p>
          <button className="btn-primary">
            Создать пост
          </button>
        </div>
      </div>
    </div>
  );
}

export default Posts;
