const express = require('express');
const cors = require('cors');
const axios = require('axios');
const crypto = require('crypto');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['*'],
  credentials: true
}));
app.use(express.json());
app.use(express.static('../frontend'));

// OK OAuth Configuration
const OK_CONFIG = {
  appId: process.env.OK_APP_ID,
  publicKey: process.env.OK_PUBLIC_KEY,
  secretKey: process.env.OK_SECRET_KEY,
  redirectUri: process.env.OK_REDIRECT_URI,
  authUrl: 'https://connect.ok.ru/oauth/authorize',
  tokenUrl: 'https://api.ok.ru/oauth/token.do',
  scope: 'VALUABLE_ACCESS;GROUP_CONTENT;LONG_ACCESS_TOKEN'
};

// VK ID Configuration
const VK_ID_CONFIG = {
  appId: process.env.VK_ID_APP_ID || process.env.VK_APP_ID,
  clientId: process.env.VK_ID_CLIENT_ID || process.env.VK_APP_ID,
  redirectUrl: process.env.VK_ID_REDIRECT_URI || process.env.OK_REDIRECT_URI,
  tokenUrl: 'https://id.vk.com/oauth2/auth',
  userInfoUrl: 'https://id.vk.com/oauth2/user_info'
};

// Логирование запросов (без секретов)
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// Эндпоинт для получения URL авторизации OK
app.get('/api/auth/ok/url', (req, res) => {
  try {
    // Проверяем, что OK_REDIRECT_URI настроен
    if (!OK_CONFIG.redirectUri) {
      console.error('OK_REDIRECT_URI не настроен в переменных окружения');
      return res.status(500).json({
        success: false,
        error: 'redirect_uri_not_configured'
      });
    }

    const state = crypto.randomBytes(16).toString('hex');
    
    const authUrl = `${OK_CONFIG.authUrl}?` + new URLSearchParams({
      client_id: OK_CONFIG.appId,
      response_type: 'code',
      redirect_uri: OK_CONFIG.redirectUri,
      scope: OK_CONFIG.scope,
      state: state
    });

    res.json({
      success: true,
      authUrl,
      state
    });
  } catch (error) {
    console.error('Error generating auth URL:', error.message);
    res.status(500).json({
      success: false,
      error: 'auth_url_generation_failed'
    });
  }
});

// OAuth callback от OK
app.get('/api/auth/ok/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      console.error('OK OAuth error:', error);
      return res.redirect('/?error=access_denied');
    }

    if (!code) {
      return res.redirect('/?error=no_code');
    }

    // Проверяем, что OK_REDIRECT_URI настроен
    if (!OK_CONFIG.redirectUri) {
      console.error('OK_REDIRECT_URI не настроен в переменных окружения');
      return res.redirect('/?error=redirect_uri_not_configured');
    }

    // Обмен code на токен
    const tokenResponse = await axios.post(OK_CONFIG.tokenUrl, null, {
      params: {
        code,
        client_id: OK_CONFIG.appId,
        client_secret: OK_CONFIG.secretKey,
        redirect_uri: OK_CONFIG.redirectUri,
        grant_type: 'authorization_code'
      },
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });

    const tokenData = tokenResponse.data;

    // Формируем результат
    const result = {
      provider: 'ok',
      userId: tokenData.user_id || 'unknown',
      accessToken: tokenData.access_token,
      sessionSecret: tokenData.session_secret_key || '',
      expiresAt: Date.now() + (tokenData.expires_in || 86400) * 1000
    };

    // Перенаправляем на frontend с результатом
    res.redirect(`/?success=true&payload=${encodeURIComponent(JSON.stringify(result))}`);

  } catch (error) {
    console.error('OK OAuth callback error:', error.message);
    if (error.response) {
      console.error('Response data:', error.response.data);
    }
    res.redirect('/?error=ok_oauth_failed');
  }
});

// Эндпоинт для проверки токена (опционально)
app.post('/api/auth/ok/verify', async (req, res) => {
  try {
    const { accessToken } = req.body;
    
    if (!accessToken) {
      return res.status(400).json({
        success: false,
        error: 'no_access_token'
      });
    }

    // Проверка токена через OK API
    const verifyUrl = `https://api.ok.ru/oauth/token.do`;
    const response = await axios.get(verifyUrl, {
      params: {
        access_token: accessToken
      }
    });

    res.json({
      success: true,
      valid: true,
      data: response.data
    });

  } catch (error) {
    console.error('Token verification error:', error.message);
    res.status(401).json({
      success: false,
      valid: false,
      error: 'token_invalid'
    });
  }
});

// ============================================
// VK ID Widget Endpoints для авторизации OK
// ============================================

// Эндпоинт для страницы с VK ID Widget
app.get('/ok-auth', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/ok-auth-widget.html'));
});

// Эндпоинт для получения конфигурации VK ID
app.get('/api/config/vkid', (req, res) => {
  try {
    if (!VK_ID_CONFIG.appId) {
      console.error('VK_ID_APP_ID не настроен в переменных окружения');
      return res.status(500).json({
        success: false,
        error: 'vk_id_app_id_not_configured'
      });
    }

    res.json({
      success: true,
      appId: VK_ID_CONFIG.appId
    });
  } catch (error) {
    console.error('Error getting VK ID config:', error.message);
    res.status(500).json({
      success: false,
      error: 'config_fetch_failed'
    });
  }
});

// Эндпоинт для обмена кода авторизации VK ID на токен OK
app.post('/api/auth/ok/vkid-exchange', async (req, res) => {
  try {
    const { code, state, codeVerifier, redirectUrl } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        error: 'no_code'
      });
    }

    if (!VK_ID_CONFIG.appId) {
      console.error('VK_ID_APP_ID не настроен в переменных окружения');
      return res.status(500).json({
        success: false,
        error: 'vk_id_app_id_not_configured'
      });
    }

    console.log('[VK ID Exchange] Обмен кода на токен...');
    
    // Обмен кода на токен через VK ID API
    const tokenResponse = await axios.post(VK_ID_CONFIG.tokenUrl, {
      code: code,
      code_verifier: codeVerifier,
      client_id: VK_ID_CONFIG.appId,
      redirect_uri: redirectUrl || VK_ID_CONFIG.redirectUrl,
      grant_type: 'authorization_code'
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    const tokenData = tokenResponse.data;
    console.log('[VK ID Exchange] Токен получен:', { 
      hasAccessToken: !!tokenData.access_token,
      hasUser: !!tokenData.user 
    });

    // Получаем информацию о пользователе
    let userInfo = null;
    if (tokenData.access_token) {
      try {
        const userResponse = await axios.post(VK_ID_CONFIG.userInfoUrl, {
          access_token: tokenData.access_token,
          client_id: VK_ID_CONFIG.appId
        }, {
          headers: {
            'Content-Type': 'application/json'
          }
        });

        userInfo = userResponse.data;
        console.log('[VK ID Exchange] Информация о пользователе получена:', {
          hasUser: !!userInfo.user,
          provider: userInfo.user?.provider
        });
      } catch (error) {
        console.error('[VK ID Exchange] Ошибка получения информации о пользователе:', error.message);
      }
    }

    // Проверяем, что авторизация выполнена через OK
    if (userInfo?.user?.provider !== 'ok') {
      console.error('[VK ID Exchange] Авторизация не через OK:', userInfo?.user?.provider);
      return res.status(400).json({
        success: false,
        error: 'not_ok_provider',
        message: 'Авторизация должна быть выполнена через Одноклассники'
      });
    }

    // Формируем результат в ожидаемом формате
    const result = {
      success: true,
      provider: 'ok',
      userId: userInfo?.user?.id?.toString() || tokenData.user_id?.toString() || 'unknown',
      accessToken: tokenData.access_token,
      sessionSecret: tokenData.session_secret_key || '',
      expiresAt: Math.floor(Date.now() / 1000) + (tokenData.expires_in || 3600),
      firstName: userInfo?.user?.first_name || userInfo?.user?.first_name || '',
      lastName: userInfo?.user?.last_name || userInfo?.user?.last_name || '',
      email: userInfo?.user?.email || ''
    };

    console.log('[VK ID Exchange] Авторизация OK успешна:', {
      userId: result.userId,
      firstName: result.firstName,
      lastName: result.lastName
    });

    res.json(result);

  } catch (error) {
    console.error('[VK ID Exchange] Ошибка обмена кода на токен:', error.message);
    if (error.response) {
      console.error('[VK ID Exchange] Response data:', error.response.data);
    }
    res.status(500).json({
      success: false,
      error: 'token_exchange_failed',
      message: error.message
    });
  }
});

// Запуск сервера
app.listen(PORT, () => {
  console.log('='.repeat(50));
  console.log('VK Mini App - OK Auth Bridge Backend');
  console.log('='.repeat(50));
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`OK App ID: ${OK_CONFIG.appId}`);
  console.log(`OK Redirect URI: ${OK_CONFIG.redirectUri || 'NOT CONFIGURED'}`);
  console.log('='.repeat(50));
  
  // Предупреждение, если OK_REDIRECT_URI не настроен
  if (!OK_CONFIG.redirectUri) {
    console.warn('⚠️  ВНИМАНИЕ: OK_REDIRECT_URI не настроен!');
    console.warn('⚠️  OAuth авторизация OK не будет работать!');
    console.warn('⚠️  Добавьте OK_REDIRECT_URI в .env файл');
  }
});

module.exports = app;
