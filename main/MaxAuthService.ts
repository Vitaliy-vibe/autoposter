/**
 * MaxAuthService - Сервис для работы с MAX Bot API
 * 
 * ВАЖНО: MAX Bot API работает только в Node.js (server-to-server)
 * НЕЛЬЗЯ вызывать из renderer/browser
 * 
 * Документация:
 * - https://dev.max.ru/docs/chatbots/bots-coding/prepare
 * - https://dev.max.ru/docs/chatbots/bots-coding/library/js
 * 
 * Архитектура:
 * React UI → IPC → Electron Main (Node.js) → MAX Bot API
 */

import { Bot } from '@maxhub/max-bot-api';
const databaseService = require('./database-service');

/**
 * Результат валидации токена
 */
export interface TokenValidationResult {
  success: boolean;
  bot?: {
    id: string;
    name: string;
    username?: string;
  };
  error?: string;
}

/**
 * Результат статуса авторизации
 */
export interface AuthStatus {
  authorized: boolean;
  botId: string | null;
  botName: string | null;
  error: string | null;
  platform: 'max';
}

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message: string, data: Record<string, unknown> = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[MAX AUTH SERVICE] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message: string, data: Record<string, unknown> = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[MAX AUTH SERVICE] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message: string, data: Record<string, unknown> = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[MAX AUTH SERVICE] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data: Record<string, unknown>): Record<string, unknown> {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken'];
  const sanitized: Record<string, unknown> = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

/**
 * Сервис авторизации MAX Bot API
 */
export class MaxAuthService {
  private bot: Bot | null = null;
  private readonly API_TIMEOUT = 30000; // 30 секунд

  /**
   * Создание экземпляра бота MAX
   * @param token - Токен бота
   * @returns Экземпляр Bot из @maxhub/max-bot-api
   */
  private createBot(token: string): Bot {
    log.info('Создание экземпляра бота MAX');
    return new Bot(token);
  }

  /**
   * Валидация токена через MAX Bot API
   * Использует bot.api.getMyInfo() для проверки токена
   *
   * @param token - Токен бота для проверки
   * @returns Promise<TokenValidationResult>
   */
  async validateToken(token: string): Promise<TokenValidationResult> {
    log.info('Начало валидации токена MAX');

    if (!token || typeof token !== 'string') {
      const error = 'Некорректный токен бота';
      log.error(error, { hasToken: !!token });
      return { success: false, error };
    }

    try {
      // Создаём экземпляр бота
      const bot = this.createBot(token);
      
      // Используем Promise с таймаутом
      const getMyInfoPromise = bot.api.getMyInfo();
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Timeout при запросе к MAX API')), this.API_TIMEOUT);
      });

      // Вызываем getMyInfo() с таймаутом
      const info: any = await Promise.race([getMyInfoPromise, timeoutPromise]);

      // Логируем RAW ответ для анализа структуры
      console.log('================ MAX getMyInfo RAW (TS) ================');
      console.log(info);
      console.log(JSON.stringify(info, null, 2));
      console.log('========================================================');

      // Проверяем результат
      if (!info) {
        const error = 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.';
        log.error(error, { hasInfo: !!info });
        return { success: false, error };
      }

      // Реальный формат MAX API: info.user.id, info.user.username
      // Используем any для обхода проверки типов, так как реальная структура API отличается от типов библиотеки
      const botId = info?.user?.id;
      const botName = info?.user?.username;

      console.log('[MAX AUTH TS] validateToken: parsed', { botId, botName, rawKeys: Object.keys(info) });

      // ЖЁСТКИЙ КОНТРОЛЬ: success: true ТОЛЬКО ЕСЛИ botId и botName валидны
      if (!botId || (typeof botId !== 'string' && typeof botId !== 'number')) {
        const error = 'MAX identity validation failed: botId is missing or invalid. Available fields: ' + Object.keys(info).join(', ');
        log.error('[MAX AUTH] Token validation failed: botId missing', { rawResponse: info });
        return { success: false, error };
      }

      if (!botName || typeof botName !== 'string' || botName.trim() === '') {
        const error = 'MAX identity validation failed: botName is missing or empty';
        log.error('[MAX AUTH] Token validation failed: botName missing or empty', { rawResponse: info });
        return { success: false, error };
      }

      log.info('Токен MAX валиден', {
        botId: String(botId),
        botName: botName
      });

      return {
        success: true,
        bot: {
          id: String(botId),
          name: botName,
          username: botName
        }
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Определяем тип ошибки
      if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
        log.error('Токен MAX недействителен', { error: errorMessage });
        return { success: false, error: 'Неверный токен авторизации' };
      }
      
      if (errorMessage.includes('Timeout')) {
        log.error('Таймаут при запросе к MAX API', { error: errorMessage });
        return { success: false, error: 'Превышено время ожидания ответа от MAX API' };
      }
      
      if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ENOTFOUND')) {
        log.error('Ошибка соединения с MAX API', { error: errorMessage });
        return { success: false, error: 'Не удалось соединиться с MAX API. Проверьте подключение к интернету.' };
      }

      log.error('Неизвестная ошибка при валидации токена', { error: errorMessage });
      return { success: false, error: `Ошибка валидации токена: ${errorMessage}` };
    }
  }

  /**
   * Сохранение токена бота MAX с валидацией
   * 
   * @param token - Токен бота
   * @param botName - Имя бота (опционально)
   * @returns Promise<{ success: boolean, botId?: string, botName?: string, error?: string }>
   */
  async saveToken(token: string, botName: string | null = null): Promise<{
    success: boolean;
    botId?: string;
    botName?: string;
    error?: string;
  }> {
    log.info('Сохранение токена бота MAX');

    // Валидируем токен через API
    const validation = await this.validateToken(token);

    if (!validation.success || !validation.bot) {
      log.error('Валидация токена не прошла', { error: validation.error });
      return { success: false, error: validation.error };
    }

    try {
      const tokenData = {
        accessToken: token,
        refreshToken: null,
        expiresAt: null, // Токен бота бессрочный
        userId: validation.bot.id,
        firstName: botName || validation.bot.name,
        lastName: null,
        provider: 'max',
        createdAt: new Date().toISOString()
      };

      await databaseService.saveToken('max', tokenData);

      log.info('Токен бота MAX успешно сохранён', {
        userId: tokenData.userId,
        botName: tokenData.firstName
      });

      return {
        success: true,
        botId: tokenData.userId,
        botName: tokenData.firstName
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при сохранении токена бота', { error: errorMessage });
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Получение токена бота MAX из БД
   * @returns Promise<TokenData | null>
   */
  async getToken(): Promise<{
    accessToken: string;
    userId: string;
    firstName: string;
  } | null> {
    try {
      const token = await databaseService.getToken('max');
      if (!token || !token.accessToken) {
        log.warn('Токен бота MAX не найден');
        return null;
      }
      return {
        accessToken: token.accessToken,
        userId: token.userId,
        firstName: token.firstName
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при получении токена бота MAX', { error: errorMessage });
      return null;
    }
  }

  /**
   * Проверка авторизации бота
   * @returns Promise<boolean>
   */
  async isAuthorized(): Promise<boolean> {
    try {
      const token = await this.getToken();
      return token !== null && token.accessToken !== null;
    } catch (error) {
      log.error('Ошибка при проверке авторизации бота', { error });
      return false;
    }
  }

  /**
   * Получение информации о боте
   * @returns Promise<{ id: string; name: string } | null>
   */
  async getBotInfo(): Promise<{ id: string; name: string } | null> {
    try {
      const token = await this.getToken();

      if (!token || !token.accessToken) {
        log.error('Токен бота не найден');
        return null;
      }

      const bot = this.createBot(token.accessToken);
      const info: any = await Promise.race([
        bot.api.getMyInfo(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Timeout')), this.API_TIMEOUT)
        )
      ]);

      // Логируем RAW ответ
      console.log('================ MAX getBotInfo RAW (TS) ================');
      console.log(info);
      console.log(JSON.stringify(info, null, 2));
      console.log('==========================================================');

      if (!info) {
        log.error('Не удалось получить информацию о боте');
        return null;
      }

      // Реальный формат MAX API: info.user.id, info.user.username
      const botId = info?.user?.id;
      const botName = info?.user?.username;

      console.log('[MAX AUTH TS] getBotInfo: parsed', { botId, botName, rawKeys: Object.keys(info) });

      // ЖЁСТКИЙ КОНТРОЛЬ: возвращаем null если botId или botName не валидны
      if (!botId || (typeof botId !== 'string' && typeof botId !== 'number')) {
        log.error('[MAX AUTH] botId не найден или имеет неверный тип в ответе getMyInfo', { rawResponse: info });
        return null;
      }

      if (!botName || typeof botName !== 'string' || botName.trim() === '') {
        log.error('[MAX AUTH] botName не найден или пуст в ответе getMyInfo', { rawResponse: info });
        return null;
      }

      return {
        id: String(botId),
        name: botName
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при получении информации о боте', { error: errorMessage });
      return null;
    }
  }

  /**
   * Получение статуса авторизации с валидацией токена
   * @returns Promise<AuthStatus>
   */
  async getStatus(): Promise<AuthStatus> {
    try {
      const isAuth = await this.isAuthorized();

      if (!isAuth) {
        return {
          authorized: false,
          botId: null,
          botName: null,
          error: null,
          platform: 'max'
        };
      }

      // Дополнительно валидируем токен
      const botInfo = await this.getBotInfo();

      if (!botInfo) {
        return {
          authorized: false,
          botId: null,
          botName: null,
          error: 'Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.',
          platform: 'max'
        };
      }

      return {
        authorized: true,
        botId: botInfo.id,
        botName: botInfo.name,
        error: null,
        platform: 'max'
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при получении статуса бота', { error: errorMessage });
      return {
        authorized: false,
        botId: null,
        botName: null,
        error: errorMessage,
        platform: 'max'
      };
    }
  }

  /**
   * Удаление токена бота (выход)
   * @returns Promise<{ success: boolean; error?: string }>
   */
  async logout(): Promise<{ success: boolean; error?: string }> {
    try {
      await databaseService.deleteToken('max');
      log.info('Токен бота MAX удалён');
      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      log.error('Ошибка при удалении токена бота', { error: errorMessage });
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Получение экземпляра бота для использования в других сервисах
   * @returns Promise<Bot | null>
   */
  async getBotInstance(): Promise<Bot | null> {
    try {
      const token = await this.getToken();

      if (!token || !token.accessToken) {
        return null;
      }

      if (!this.bot) {
        this.bot = this.createBot(token.accessToken);
      }

      return this.bot;
    } catch (error) {
      log.error('Ошибка при создании экземпляра бота', { error });
      return null;
    }
  }

  /**
   * Сброс кэшированного экземпляра бота
   */
  resetBotInstance(): void {
    this.bot = null;
    log.info('Экземпляр бота сброшен');
  }
}

// Экспортируем singleton-экземпляр
export const maxAuthService = new MaxAuthService();
