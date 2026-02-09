/**
 * Telegram Scheduler Service
 *
 * Сервис для автоматической публикации постов Telegram в main process.
 * Работает в фоне, публикует посты со статусом 'ready'.
 * Использует setInterval для периодической проверки.
 */

const telegramPublishService = require('./telegram-publish-service');
const databaseService = require('./database-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[TELEGRAM SCHEDULER] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[TELEGRAM SCHEDULER] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[TELEGRAM SCHEDULER] ${new Date().toISOString()} - ${message}`, safeData);
  }
};

/**
 * Маскирование чувствительных данных
 */
function sanitizeData(data) {
  const sensitiveKeys = ['token', 'password', 'secret', 'accessToken', 'refreshToken'];
  const sanitized = { ...data };

  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    }
  }

  return sanitized;
}

class TelegramSchedulerService {
  constructor() {
    this.intervalId = null;
    this.checkInterval = 45000; // 45 секунд по умолчанию (30-60 секунд)
    this.isRunning = false;
    this.publishingPosts = new Set(); // Set postId для отслеживания активных публикаций
  }

  /**
   * Запуск планировщика Telegram
   * @param {number} interval - Интервал проверки в миллисекундах (опционально)
   */
  start(interval) {
    if (this.isRunning) {
      log.warn('Telegram Scheduler already running');
      return;
    }

    if (interval) {
      this.checkInterval = interval;
    }

    this.isRunning = true;

    // Проверяем посты сразу при запуске
    this.checkAndPublishPosts();

    // Запускаем периодическую проверку
    this.intervalId = setInterval(() => {
      this.checkAndPublishPosts();
    }, this.checkInterval);

    log.info(`Telegram Scheduler started (check interval: ${this.checkInterval}ms)`);
  }

  /**
   * Остановка планировщика Telegram
   */
  stop() {
    if (!this.isRunning) {
      log.warn('Telegram Scheduler not running');
      return;
    }

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    this.isRunning = false;
    this.publishingPosts.clear();
    log.info('Telegram Scheduler stopped');
  }

  /**
   * Проверка и публикация готовых постов
   */
  async checkAndPublishPosts() {
    log.info('tick');

    try {
      // Получаем все посты со статусом 'ready'
      const readyPosts = await databaseService.getReadyPosts();

      if (readyPosts.length === 0) {
        log.info('ready posts: 0');
        return;
      }

      log.info(`ready posts: ${readyPosts.length}`, {
        postIds: readyPosts.map(p => ({ id: p.id, contentLength: p.content?.length || 0, targetsCount: p.targets?.length || 0 }))
      });

      // Публикуем каждый готовый пост
      for (const post of readyPosts) {
        log.info(`Планировщик пытается опубликовать пост`, {
          postId: post.id,
          contentLength: post.content?.length || 0,
          targetsCount: post.targets?.length || 0,
          status: post.status
        });
        await this.publishPost(post);
      }
    } catch (error) {
      log.error('Error checking posts', { error: error.message });
    }
  }

  /**
   * Публикация отдельного поста
   * @param {Object} post - Пост для публикации
   */
  async publishPost(post) {
    const postId = post.id;

    log.info(`Планировщик Telegram начал публикацию поста`, {
      postId,
      contentLength: post.content?.length || 0,
      attachmentsCount: post.attachments?.length || 0,
      targetsCount: post.targets?.length || 0,
      status: post.status
    });

    // Проверяем, не публикуется ли уже этот пост
    if (this.publishingPosts.has(postId)) {
      log.warn(`Post ${postId} is already being published`);
      return;
    }

    // Проверяем флаг isPublishing в базе данных
    if (post.isPublishing) {
      log.warn(`Post ${postId} has isPublishing flag set`);
      return;
    }

    // Устанавливаем флаг isPublishing
    try {
      post.isPublishing = true;
      await databaseService.savePost(post);
      this.publishingPosts.add(postId);
    } catch (error) {
      log.error(`Error setting isPublishing flag for post ${postId}`, { error: error.message });
      return;
    }

    log.info(`publishing post: ${postId}`);

    try {
      // Публикуем через telegramPublishService
      const result = await telegramPublishService.publishPost(post);

      if (result.success) {
        log.info(`success: ${postId}`);
        // Статус уже обновлён в telegramPublishService.publishPost()
      } else {
        log.error(`error: ${postId} ${result.error || 'Unknown error'}`);
        // При ошибке сбрасываем флаг isPublishing, оставляем статус 'ready'
        post.isPublishing = false;
        await databaseService.savePost(post);
      }
    } catch (error) {
      log.error(`error: ${postId} ${error.message}`);
      // При ошибке сбрасываем флаг isPublishing, оставляем статус 'ready'
      try {
        post.isPublishing = false;
        await databaseService.savePost(post);
      } catch (saveError) {
        log.error(`Error resetting isPublishing flag for post ${postId}`, { error: saveError.message });
      }
    } finally {
      this.publishingPosts.delete(postId);
      log.info(`Планировщик Telegram завершил попытку публикации поста`, { postId });
    }
  }

  /**
   * Получение статуса планировщика Telegram
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      checkInterval: this.checkInterval,
      publishingPostsCount: this.publishingPosts.size
    };
  }
}

// Создаем экземпляр сервиса
const telegramSchedulerService = new TelegramSchedulerService();

module.exports = telegramSchedulerService;
