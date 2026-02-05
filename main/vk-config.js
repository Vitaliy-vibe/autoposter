/**
 * VK Configuration
 * Данные для авторизации в VK
 */

const VK_CONFIG = {
  // Client ID приложения VK (также используется для VK ID OAuth)
  clientId: '51782985',
  
  // Client Secret приложения VK (для Authorization Code Flow через VK ID)
  clientSecret: 'pD6cX4eN7kV2mQ9rT3sY8wA1zB5fG7hJ',
  
  // Access Token для авторизации
  accessToken: 'vk1.a.Wunq2C8_D_kAmWQYUOByKtINQnpbQaINmt9tQkrn7-M4OKf6UuXAudVP16-_qOTfTtwOFQtmylQ96bCBVMo208v2cV9dloSGcpu1mg3dI3cohaWmYEUtLiAeKD_Z8Lswk-vh3g-lFPSzHNV47hWe5ffFj0K__nR5L2VXOxftsDk9ZFXXtgXeewAbr3srDOfvetuAyoUizXBZQ6qFAc_NjA',
  
  // ID группы VK
  groupId: '-65996510',
  
  // ID пользователя VK
  userId: '54419061',
  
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
