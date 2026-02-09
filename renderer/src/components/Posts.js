import React, { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import PostForm from './posts/PostForm';
import TaskPanel from './posts/TaskPanel';
import './posts/posts.css';

/**
 * Основной компонент экрана «Посты»
 * Экран делится на 2 зоны:
 * - PostForm (левая / основная зона) - форма создания/редактирования поста
 * - TaskPanel (правая зона) - панель выполнения задачи
 */
function Posts() {
  const { isPublishing } = useApp();

  // НЕ сбрасываем текущий пост при выходе с экрана
  // Draft пост сохраняется автоматически через useEffect в PostForm.jsx
  // Сброс происходит только после успешной публикации
  useEffect(() => {
    return () => {
      if (!isPublishing) {
        console.log('[Posts] Пропуск сброса поста - draft сохранён');
        // НЕ вызываем resetCurrentPost здесь
        // Draft пост остаётся в памяти для редактирования
      } else {
        console.log('[Posts] Пропуск сброса поста - публикация в процессе');
      }
    };
  }, [isPublishing]);

  return (
    <div className="posts-container">
      {/* Левая зона - PostForm */}
      <div className="posts-main">
        <PostForm />
      </div>

      {/* Правая зона - TaskPanel */}
      <div className="posts-sidebar">
        <TaskPanel />
      </div>
    </div>
  );
}

export default Posts;
