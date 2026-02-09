import React from 'react';
import './Dashboard.css';

/**
 * SVG иконки для статистики
 */
const Icons = {
  posts: (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M14 2V8H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 13H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 17H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M10 9H9H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  scheduled: (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 2V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 2V6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M3 10H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  published: (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M22 11.08V12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C13.6486 2 15.2062 2.41667 16.5996 3.16667" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M22 4L12 14.01L9 11.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  social: (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M2 12H22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 2V22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="12" cy="12" r="4" fill="currentColor"/>
    </svg>
  )
};

function Dashboard() {
  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h2>Дашборд</h2>
        <p className="dashboard-subtitle">Обзор вашего приложения</p>
      </div>
 
      <div className="dashboard-stats">
        <div className="stat-card">
          <div className="stat-icon">{Icons.posts}</div>
          <div className="stat-info">
            <h3>Посты</h3>
            <p className="stat-value">0</p>
          </div>
        </div>
 
        <div className="stat-card">
          <div className="stat-icon">{Icons.scheduled}</div>
          <div className="stat-info">
            <h3>Запланировано</h3>
            <p className="stat-value">0</p>
          </div>
        </div>
 
        <div className="stat-card">
          <div className="stat-icon">{Icons.published}</div>
          <div className="stat-info">
            <h3>Опубликовано</h3>
            <p className="stat-value">0</p>
          </div>
        </div>
 
        <div className="stat-card">
          <div className="stat-icon">{Icons.social}</div>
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
