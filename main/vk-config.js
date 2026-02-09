/**
 * VK Configuration
 * Данные для авторизации в VK загружаются из переменных окружения (.env файл)
 * ВАЖНО: Никогда не коммитьте credentials в код!
 */

// Загружаем переменные окружения из .env файла
require('dotenv').config();

const VK_CONFIG = {
  // Client ID приложения VK (также используется для VK ID OAuth)
  clientId: process.env.VK_CLIENT_ID || '51782985',
  
  // Client Secret приложения VK (для Authorization Code Flow через VK ID)
  clientSecret: process.env.VK_CLIENT_SECRET || 'pD6cX4eN7kV2mQ9rT3sY8wA1zB5fG7hJ',
  
  // Access Token для авторизации
  accessToken: process.env.VK_ACCESS_TOKEN || '',
  
  // ID группы VK
  groupId: process.env.VK_GROUP_ID || '-65996510',
  
  // ID пользователя VK
  userId: process.env.VK_USER_ID || '54419061',
  
  // Публиковать на профиль
  postOnProfile: true,
  
  // OAuth endpoints
  authUrl: 'https://oauth.vk.com/authorize',
  
  // Redirect URI - кастомный протокол
  redirectUri: 'smmphoenix://auth',
  
  // Scope прав доступа для VK ID OAuth (единый OAuth для VK и OK)
  scope: 'openid email',
  
  // Display type для desktop
  display: 'page',
  
  // Response type для Implicit Flow
  responseType: 'token',
  
  // VK API version
  apiVersion: '5.199'
};

module.exports = VK_CONFIG;
