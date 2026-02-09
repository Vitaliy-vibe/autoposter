/**
 * Scheduler Service
 *
 * Сервис для планирования и проверки постов в main process.
 * Работает независимо от UI и продолжает работать в фоне.
 */

const { ipcMain } = require('electron');
const databaseService = require('./database-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[Scheduler INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[Scheduler ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[Scheduler WARN] ${new Date().toISOString()} - ${message}`, safeData);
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

class SchedulerService {
  constructor() {
    this.posts = [];
    this.intervalId = null;
    this.checkInterval = 30000; // 30 секунд по умолчанию
    this.isRunning = false;
    this.mainWindow = null;
    this.databaseService = null;
    this.errorCount = 0;
  }

  /**
   * Инициализация сервиса
   * @param {BrowserWindow} mainWindow - Главное окно приложения
   * @param {Object} databaseService - Сервис базы данных
   */
  async initialize(mainWindow, databaseService) {
    this.mainWindow = mainWindow;
    this.databaseService = databaseService;
    
    try {
      await this.loadPostsFromDatabase();
      log.info('Scheduler service initialized', { postsCount: this.posts.length });
    } catch (error) {
      log.error('Ошибка при инициализации scheduler', { error: error.message });
      throw error;
    }
  }

  /**
   * Загрузка постов из базы данных
   */
  async loadPostsFromDatabase() {
    try {
      const scheduledPosts = await this.databaseService.getScheduledPosts();
      const now = new Date();
      const missedPosts = [];

      // Проверяем пропущенные публикации
      for (const post of scheduledPosts) {
        if (post.scheduledAt) {
          const scheduledTime = new Date(post.scheduledAt);
          
          // Если время публикации прошло, помечаем как готовый
          if (scheduledTime <= now) {
            post.status = 'ready';
            post.updatedAt = new Date().toISOString();
            await this.databaseService.savePost(post);
            missedPosts.push(post);
            log.warn(`Обнаружен пропущенный пост: ${post.id}`, { scheduledAt: post.scheduledAt });
          }
        }
      }

      this.posts = scheduledPosts;

      // Отправляем уведомления для пропущенных постов
      for (const post of missedPosts) {
        this.notifyPostReady(post);
      }

      log.info(`Посты загружены из БД`, {
        total: scheduledPosts.length,
        missed: missedPosts.length
      });
    } catch (error) {
      log.error('Ошибка при загрузке постов из БД', { error: error.message });
      throw error;
    }
  }

  /**
   * Запуск планировщика
   * @param {number} interval - Интервал проверки в миллисекундах
   */
  start(interval = 30000) {
    if (this.isRunning) {
      log.warn('Scheduler already running');
      return;
    }

    this.checkInterval = interval;
    this.isRunning = true;
    
    // Проверяем посты сразу при запуске
    this.checkPosts();
    
    // Запускаем периодическую проверку
    this.intervalId = setInterval(() => {
      this.checkPosts();
    }, this.checkInterval);

    log.info(`Scheduler started (check interval: ${this.checkInterval}ms)`);
  }

  /**
   * Остановка планировщика
   */
  stop() {
    if (!this.isRunning) {
      log.warn('Scheduler not running');
      return;
    }

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    this.isRunning = false;
    log.info('Scheduler stopped');
  }

  /**
   * Обновление списка постов
   * @param {Array} posts - Массив постов
   */
  async updatePosts(posts) {
    try {
      this.posts = posts;
      
      // Сохраняем все посты в БД
      for (const post of posts) {
        await this.databaseService.savePost(post);
      }
      
      log.info(`Посты обновлены`, { postsCount: posts.length });
    } catch (error) {
      log.error('Ошибка при обновлении постов', { error: error.message });
      throw error;
    }
  }

  /**
   * Обновление статуса поста
   * @param {string} postId - ID поста
   * @param {string} status - Новый статус
   */
  async updatePostStatus(postId, status) {
    try {
      const post = this.posts.find(p => p.id === postId);
      if (post) {
        post.status = status;
        post.updatedAt = new Date().toISOString();
        await this.databaseService.savePost(post);
        log.info(`Статус поста обновлён`, { postId, status });
      }
    } catch (error) {
      log.error('Ошибка при обновлении статуса поста', { error: error.message, postId, status });
      throw error;
    }
  }

  /**
   * Проверка постов на готовность к публикации
   */
  checkPosts() {
    const now = new Date();
    const readyPosts = [];

    log.info('Проверка постов...');

    for (const post of this.posts) {
      try {
        // Проверяем только запланированные посты
        if (post.status !== 'scheduled') {
          continue;
        }

        // Проверяем время публикации
        if (!post.scheduledAt) {
          continue;
        }

        const scheduledTime = new Date(post.scheduledAt);

        // Если время пришло, помечаем пост как готовый
        if (scheduledTime <= now) {
          // ЯВНАЯ ВАЛИДАЦИЯ: проверяем, что все файлы существуют
          const attachments = post.attachments || [];
          const missingFiles = [];

          for (const attachment of attachments) {
            // Проверяем наличие path
            if (!attachment.path) {
              missingFiles.push({
                attachmentId: attachment.id,
                reason: 'path is missing'
              });
              continue;
            }

            // Проверяем существование файла
            const fs = require('fs');
            if (!fs.existsSync(attachment.path)) {
              missingFiles.push({
                attachmentId: attachment.id,
                path: attachment.path,
                reason: 'file not found'
              });
            }
          }

          // Если есть отсутствующие файлы, логируем ошибку и пропускаем пост
          if (missingFiles.length > 0) {
            log.error(`Пост ${post.id} содержит отсутствующие файлы`, {
              postId: post.id,
              missingFiles
            });
            // Не помечаем пост как готовый, если файлы отсутствуют
            continue;
          }

          readyPosts.push(post);
          log.info(`Пост готов к публикации`, { postId: post.id });
        }
      } catch (error) {
        log.error(`Ошибка при проверке поста ${post.id}`, { error: error.message });
        this.errorCount++;
        // Продолжаем проверку других постов
      }
    }

    // Отправляем события для готовых постов
    for (const post of readyPosts) {
      try {
        this.notifyPostReady(post);
      } catch (error) {
        log.error(`Ошибка при отправке уведомления для поста ${post.id}`, { error: error.message });
        this.errorCount++;
      }
    }

    if (readyPosts.length === 0) {
      log.info('Нет готовых постов');
    }
  }

  /**
   * Уведомление о готовности поста
   * @param {Object} post - Пост
   */
  notifyPostReady(post) {
    // Отправляем событие в renderer process
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('scheduler:post-ready', {
        postId: post.id,
        status: 'ready'
      });
    }

    log.info(`Notification sent for post: ${post.id}`);
  }

  /**
   * Получение статуса планировщика
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      checkInterval: this.checkInterval,
      postsCount: this.posts.length,
      errorCount: this.errorCount
    };
  }

  /**
   * Сброс счётчика ошибок
   */
  resetErrorCount() {
    this.errorCount = 0;
    log.info('Счётчик ошибок сброшен');
  }

  /**
   * Удаление запланированного поста
   * @param {string} postId - ID поста для удаления
   * @returns {Promise<Object>} - Результат операции { success, error }
   */
  async deleteScheduledPost(postId) {
    try {
      log.info(`Удаление запланированного поста: ${postId}`);

      // Проверяем существование поста
      const postIndex = this.posts.findIndex(p => p.id === postId);
      if (postIndex === -1) {
        log.warn(`Пост ${postId} не найден в планировщике`);
        return { success: false, error: 'Post not found' };
      }

      const post = this.posts[postIndex];

      // Проверяем статус поста - можно удалять только scheduled или pending
      if (post.status !== 'scheduled' && post.status !== 'pending') {
        log.warn(`Пост ${postId} имеет статус ${post.status}, удаление запрещено`);
        return { success: false, error: 'Cannot delete post with status ' + post.status };
      }

      // Удаляем пост из in-memory очереди
      this.posts.splice(postIndex, 1);

      // Удаляем пост из базы данных
      if (this.databaseService) {
        await this.databaseService.deletePost(postId);
        log.info(`Пост ${postId} удалён из базы данных`);
      }

      log.info(`Запланированный пост ${postId} успешно удалён`);
      return { success: true };
    } catch (error) {
      log.error(`Ошибка при удалении поста ${postId}`, { error: error.message });
      return { success: false, error: error.message };
    }
  }
}

// Создаем экземпляр сервиса
const schedulerService = new SchedulerService();

module.exports = schedulerService;
