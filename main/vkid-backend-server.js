/**
 * VK ID Backend Server
 * 
 * Обрабатывает запросы от VK ID Widget для авторизации Одноклассников
 * 
 * ВАЖНО: Этот сервер должен быть запущен для работы авторизации OK
 * 
 * Endpoint: POST /api/auth/vkid/exchange
 * 
 * Документация VK ID:
 * https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/elements/widget-3-1/three-in-one-web
 */

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.VK_ID_BACKEND_PORT || process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Раздаём статические файлы из renderer/public
app.use(express.static(path.join(__dirname, '../renderer/public')));

/**
 * Логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[VK ID BACKEND] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[VK ID BACKEND ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[VK ID BACKEND WARN] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken', 'access_token', 'code', 'sessionSecret', 'client_secret'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Endpoint для обмена code на токен VK ID
 * 
 * POST /api/auth/vkid/exchange
 * 
 * Body:
 * {
 *   code: string,
 *   device_id: string,
 *   provider: 'ok'
 * }
 * 
 * Response:
 * {
 *   access_token: string,
 *   user: { id, first_name, last_name, email },
 *   expires_in: number
 * }
 */
app.post('/api/auth/vkid/exchange', async (req, res) => {
  const { code, device_id, provider } = req.body;

  log.info('Получен запрос на обмен кода', { 
    hasCode: !!code, 
    hasDeviceId: !!device_id,
    provider 
  });

  // Валидация входных данных
  if (!code || !device_id) {
    log.warn('Отсутствуют обязательные параметры', { hasCode: !!code, hasDeviceId: !!device_id });
    return res.status(400).json({ 
      error: 'Missing required parameters: code and device_id are required' 
    });
  }

  if (provider !== 'ok') {
    log.warn('Неподдерживаемый провайдер', { provider });
    return res.status(400).json({ 
      error: 'Unsupported provider. Only "ok" is supported.' 
    });
  }

  try {
    // Проверяем наличие необходимых переменных окружения
    const clientId = process.env.VK_ID_APP_ID;
    const clientSecret = process.env.VK_ID_CLIENT_SECRET;
    const redirectUri = process.env.VK_ID_REDIRECT_URI;

    if (!clientId || clientId === 'YOUR_VK_ID_APP_ID') {
      log.error('VK_ID_APP_ID не настроен');
      return res.status(500).json({ 
        error: 'VK_ID_APP_ID is not configured. Please set VK_ID_APP_ID in .env file.' 
      });
    }

    if (!clientSecret) {
      log.error('VK_ID_CLIENT_SECRET не настроен');
      return res.status(500).json({ 
        error: 'VK_ID_CLIENT_SECRET is not configured. Please set VK_ID_CLIENT_SECRET in .env file.' 
      });
    }

    if (!redirectUri) {
      log.error('VK_ID_REDIRECT_URI не настроен');
      return res.status(500).json({ 
        error: 'VK_ID_REDIRECT_URI is not configured. Please set VK_ID_REDIRECT_URI in .env file.' 
      });
    }

    log.info('Отправка запроса к VK API для обмена кода', { 
      clientId,
      redirectUri 
    });

    // Обмен кода на токен через VK API
    const vkApiResponse = await axios.post(
      'https://api.vk.com/method/auth.exchangeSilentAuthToken',
      {
        code,
        device_id,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
        params: {
          v: '5.131', // Версия VK API
        },
      }
    );

    log.info('Ответ от VK API получен', { 
      hasResponse: !!vkApiResponse.data,
      hasError: !!vkApiResponse.data.error 
    });

    // Проверяем наличие ошибки в ответе VK
    if (vkApiResponse.data.error) {
      log.error('VK API вернул ошибку', { 
        errorCode: vkApiResponse.data.error.error_code,
        errorMsg: vkApiResponse.data.error.error_msg 
      });
      return res.status(400).json({ 
        error: vkApiResponse.data.error.error_msg || 'VK API error' 
      });
    }

    const responseData = vkApiResponse.data.response;

    if (!responseData || !responseData.access_token) {
      log.error('Невалидный ответ от VK API', { responseData });
      return res.status(500).json({ 
        error: 'Invalid response from VK API: missing access_token' 
      });
    }

    log.info('Код успешно обменян на токен', { 
      hasAccessToken: !!responseData.access_token,
      hasUser: !!responseData.user 
    });

    // Возвращаем данные клиенту
    res.json({
      access_token: responseData.access_token,
      user: responseData.user || {},
      expires_in: responseData.expires_in || 3600,
      session_key: responseData.session_key || '', // Для OK API
    });

  } catch (error) {
    log.error('Ошибка при обмене кода на токен', { 
      message: error.message,
      response: error.response?.data 
    });

    // Если это ошибка axios с ответом от сервера
    if (error.response) {
      return res.status(error.response.status || 500).json({ 
        error: error.response.data?.error?.error_msg || error.response.data?.error || 'VK API error' 
      });
    }

    // Если это ошибка сети или другая ошибка
    res.status(500).json({ 
      error: error.message || 'Internal server error' 
    });
  }
});

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok',
    service: 'vk-id-backend',
    timestamp: new Date().toISOString()
  });
});

/**
 * Страница авторизации OK (для удобства)
 */
app.get('/ok-auth', (req, res) => {
  res.sendFile(path.join(__dirname, '../renderer/public/ok-auth-widget.html'));
});

/**
 * Callback endpoint для VK ID (redirect_uri)
 * 
 * GET /api/auth/vkid/callback
 * 
 * VK ID будет редиректить на этот URL после авторизации
 */
app.get('/api/auth/vkid/callback', (req, res) => {
  log.info('Получен callback от VK ID', { 
    hasCode: !!req.query.code,
    hasState: !!req.query.state 
  });

  // Редиректим на страницу с виджетом, которая обработает код
  res.redirect('/ok-auth');
});

// Обработка ошибок
app.use((err, req, res, next) => {
  log.error('Unhandled error', { error: err.message });
  res.status(500).json({ error: 'Internal server error' });
});

// Запуск сервера
const server = app.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('🚀 VK ID Backend Server запущен');
  console.log('='.repeat(60));
  console.log(`📍 Порт: ${PORT}`);
  console.log(`🔗 URL: http://localhost:${PORT}`);
  console.log(`📄 Страница авторизации: http://localhost:${PORT}/ok-auth`);
  console.log(`🔌 API Endpoint: http://localhost:${PORT}/api/auth/vkid/exchange`);
  console.log(`💚 Health: http://localhost:${PORT}/health`);
  console.log('='.repeat(60));
  console.log('⚠️  Убедитесь, что следующие переменные окружения настроены:');
  console.log(`   - VK_ID_APP_ID: ${process.env.VK_ID_APP_ID || 'НЕ НАСТРОЕНО'}`);
  console.log(`   - VK_ID_CLIENT_SECRET: ${process.env.VK_ID_CLIENT_SECRET ? 'НАСТРОЕНО' : 'НЕ НАСТРОЕНО'}`);
  console.log(`   - VK_ID_REDIRECT_URI: ${process.env.VK_ID_REDIRECT_URI || 'НЕ НАСТРОЕНО'}`);
  console.log('='.repeat(60));
});

// Graceful shutdown
process.on('SIGTERM', () => {
  log.info('Получен SIGTERM, остановка сервера...');
  server.close(() => {
    log.info('Сервер остановлен');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  log.info('Получен SIGINT, остановка сервера...');
  server.close(() => {
    log.info('Сервер остановлен');
    process.exit(0);
  });
});

module.exports = { app, server };
