/**
 * Unified Scheduler Service - Объединенный планировщик для всех социальных сетей
 *
 * Цель: объединить все отдельные планировщики в один для уменьшения нагрузки на CPU
 * и улучшения управления задачами.
 */

const databaseService = require('./database-service');
const vkPublishService = require('./vk-publish-service');
const telegramPublishService = require('./telegram-publish-service');
const okPublishService = require('./ok-publish-service');
const maxPublishService = require('./max-publish-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[Unified Scheduler INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[Unified Scheduler ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[Unified Scheduler WARN] ${new Date().toISOString()} - ${message}`, safeData);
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

class UnifiedSchedulerService {
  constructor() {
    this.intervalId = null;
    this.checkInterval = 30000; // 30 секунд по умолчанию
    this.isRunning = false;
    this.mainWindow = null;
    this.databaseService = null;
    this.errorCount = 0;
    this.taskQueue = []; // Очередь задач
    this.activeTasks = new Set(); // Активные задачи
    this.maxConcurrentTasks = 3; // Максимум 3 одновременные задачи
    // ✅ ОПТИМИЗАЦИЯ: кэш для проверки файлов
    this.fileCheckCache = new Map();
    this.cacheTimeout = 60000; // 1 минута
  }

  /**
   * ✅ ОПТИМИЗАЦИЯ: Проверка файла с кэшированием (async)
   * @param {string} filePath - Путь к файлу
   * @returns {Promise<boolean>} - Существует ли файл
   */
  async checkFileExists(filePath) {
    const now = Date.now();
    const cached = this.fileCheckCache.get(filePath);

    // Если кэш актуален (< 1 минуты), используем его
    if (cached && (now - cached.checkedAt) < this.cacheTimeout) {
      return cached.exists;
    }

    // Иначе проверяем файл (async)
    const fs = require('fs');
    try {
      await fs.promises.access(filePath, fs.constants.F_OK);
      this.fileCheckCache.set(filePath, { exists: true, checkedAt: now });
      return true;
    } catch (error) {
      this.fileCheckCache.set(filePath, { exists: false, checkedAt: now });
      return false;
    }
  }

  /**
   * ✅ ОПТИМИЗАЦИЯ: Очистка устаревшего кэша
   */
  clearFileCheckCache() {
    const now = Date.now();
    for (const [filePath, cached] of this.fileCheckCache.entries()) {
      if (now - cached.checkedAt > this.cacheTimeout) {
        this.fileCheckCache.delete(filePath);
      }
    }
  }

  /**
   * ✅ ОПТИМИЗАЦИЯ: Очистка активных задач
   */
  clearActiveTasks() {
    this.activeTasks.clear();
  }

  /**
   * ✅ ОПТИМИЗАЦИЯ: Полная очистка при остановке
   */
  cleanup() {
    this.clearFileCheckCache();
    this.clearActiveTasks();
    this.taskQueue = [];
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
      log.info('Unified Scheduler service initialized');
    } catch (error) {
      log.error('Ошибка при инициализации unified scheduler', { error: error.message });
      throw error;
    }
  }

  /**
   * Обновление постов в планировщике (синхронизация с renderer)
   * @param {Array} posts - Массив постов для обновления
   * @returns {Promise<Object>} Результат обновления
   */
  async updatePosts(posts) {
    try {
      log.info(`Unified Scheduler: Получено ${posts.length} постов для синхронизации`);

      // Сохраняем каждый пост в БД
      for (const post of posts) {
        if (!post || !post.id) {
          log.warn(`Unified Scheduler: Пропущен пост без id`);
          continue;
        }

        // Проверяем, существует ли пост в БД
        const existingPost = await this.databaseService.getPost(post.id);

        if (existingPost) {
          // Обновляем существующий пост
          const updatedPost = {
            ...existingPost,
            status: post.status || existingPost.status,
            scheduledAt: post.scheduledAt || existingPost.scheduledAt,
            publishedAt: post.publishedAt || existingPost.publishedAt,
            updatedAt: new Date().toISOString(),
            // ✅ ВАЖНО: сохраняем targets из post
            targets: post.targets || existingPost.targets,
            attachments: post.attachments || existingPost.attachments
          };

          await this.databaseService.savePost(updatedPost);
          log.info(`Unified Scheduler: Пост ${post.id} обновлён`, {
            status: updatedPost.status,
            hasTargets: !!updatedPost.targets?.length
          });
        } else {
          // Создаём новый пост
          const newPost = {
            ...post,
            createdAt: post.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };

          await this.databaseService.savePost(newPost);
          log.info(`Unified Scheduler: Пост ${post.id} создан`, {
            status: newPost.status,
            hasTargets: !!newPost.targets?.length
          });
        }
      }

      return { success: true, updatedCount: posts.length };
    } catch (error) {
      log.error('Unified Scheduler: Ошибка при обновлении постов', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Запуск объединенного планировщика
   * @param {number} interval - Интервал проверки в миллисекундах
   */
  start(interval = 30000) {
    if (this.isRunning) {
      log.warn('Unified Scheduler already running');
      return;
    }

    this.checkInterval = interval;
    this.isRunning = true;

    // Проверяем посты сразу при запуске (async, не блокируем)
    this.checkPosts().catch(error => {
      log.error('Ошибка при начальной проверке постов', { error: error.message });
    });

    // Запускаем периодическую проверку
    this.intervalId = setInterval(() => {
      this.checkPosts().catch(error => {
        log.error('Ошибка при периодической проверке постов', { error: error.message });
      });
    }, this.checkInterval);

    log.info(`Unified Scheduler started (check interval: ${this.checkInterval}ms)`);
  }

  /**
   * Остановка планировщика
   */
  stop() {
    if (!this.isRunning) {
      log.warn('Unified Scheduler not running');
      return;
    }

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    // ✅ ОПТИМИЗАЦИЯ: Добавляем очистку при остановке
    this.cleanup();

    this.isRunning = false;
    log.info('Unified Scheduler stopped');
  }

  /**
   * Проверка постов на готовность к публикации
   */
  async checkPosts() {
    const now = new Date();
    const readyPosts = [];
    const skippedPosts = [];

    // ✅ ОПТИМИЗАЦИЯ: очищаем устаревший кэш
    this.clearFileCheckCache();

    log.info('Unified scheduler: Проверка постов...');

    try {
      // Получаем все запланированные посты из базы данных
      const scheduledPosts = await this.databaseService.getScheduledPosts();
      
      for (const post of scheduledPosts) {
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

          // Если время пришло, добавляем в очередь на публикацию
          if (scheduledTime <= now) {
            // Проверяем наличие файлов перед добавлением в очередь
            const attachments = post.attachments || [];
            const missingFiles = [];

            // ✅ ОПТИМИЗАЦИЯ: проверяем файлы параллельно
            const fileChecks = await Promise.all(
              attachments.map(async (attachment) => {
                if (!attachment.path) {
                  return {
                    attachmentId: attachment.id,
                    reason: 'path is missing'
                  };
                }

                // ✅ ОПТИМИЗАЦИЯ: используем кэшированную проверку (async)
                const exists = await this.checkFileExists(attachment.path);
                if (!exists) {
                  return {
                    attachmentId: attachment.id,
                    path: attachment.path,
                    reason: 'file not found'
                  };
                }

                return null;
              })
            );

            // Фильтруем null значения
            for (const check of fileChecks) {
              if (check) {
                missingFiles.push(check);
              }
            }

            // Если есть отсутствующие файлы, пропускаем пост
            if (missingFiles.length > 0) {
              log.error(`Пост ${post.id} содержит отсутствующие файлы`, {
                postId: post.id,
                missingFiles
              });
              skippedPosts.push(post);
              continue;
            }

            // Добавляем пост в очередь на публикацию
            readyPosts.push(post);
            log.info(`Пост добавлен в очередь на публикацию`, { postId: post.id });
          }
        } catch (error) {
          log.error(`Ошибка при проверке поста ${post.id}`, { error: error.message });
          this.errorCount++;
        }
      }

      // Обрабатываем готовые посты
      for (const post of readyPosts) {
        // Добавляем задачу в очередь
        this.taskQueue.push({
          postId: post.id,
          post: post,
          timestamp: Date.now()
        });
      }

      // Обрабатываем очередь задач
      await this.processTaskQueue();

      // Логируем результаты
      if (readyPosts.length > 0) {
        log.info(`Unified scheduler: Найдено ${readyPosts.length} готовых постов для публикации`);
      }
      
      if (skippedPosts.length > 0) {
        log.warn(`Unified scheduler: Пропущено ${skippedPosts.length} постов`, {
          skippedPosts: skippedPosts.map(p => ({ id: p.id, title: p.title }))
        });
      }

      if (readyPosts.length === 0 && skippedPosts.length === 0) {
        log.info('Unified scheduler: Нет готовых постов');
      }
    } catch (error) {
      log.error('Ошибка при проверке постов в unified scheduler', { error: error.message });
      this.errorCount++;
    }
  }

  /**
   * Обработка очереди задач
   */
  async processTaskQueue() {
    // Обрабатываем задачи, пока очередь не пуста и не достигнут лимит одновременных задач
    while (this.taskQueue.length > 0 && this.activeTasks.size < this.maxConcurrentTasks) {
      const task = this.taskQueue.shift();
      
      // Проверяем, не выполняется ли уже задача для этого поста
      if (this.activeTasks.has(task.postId)) {
        continue;
      }

      // Добавляем задачу в активные
      this.activeTasks.add(task.postId);

      // Запускаем публикацию в отдельном потоке
      this.executePublishTask(task)
        .catch(error => {
          log.error(`Ошибка при выполнении задачи публикации`, { 
            postId: task.postId, 
            error: error.message 
          });
        })
        .finally(() => {
          // Удаляем задачу из активных
          this.activeTasks.delete(task.postId);
        });
    }
  }

  /**
   * Выполнение задачи публикации
   */
  async executePublishTask(task) {
    try {
      const { postId, post } = task;
      
      log.info(`Начало публикации поста`, { postId });

      // Определяем целевые платформы из targets
      const targets = post.targets || [];
      const results = [];
      let allSuccess = true;

      for (const target of targets) {
        let result;

        switch (target.platform || target.provider) {
          case 'vk':
            result = await vkPublishService.publishPost(post);
            break;
          case 'telegram':
            result = await telegramPublishService.publishPost(post);
            break;
          case 'ok':
            result = await okPublishService.publishPost(post);
            break;
          case 'max':
            result = await maxPublishService.publishPost(post);
            break;
          default:
            result = { success: false, error: `Неизвестная платформа: ${target.platform}` };
        }

        results.push(result);
        
        if (!result.success) {
          allSuccess = false;
          log.error(`Ошибка публикации в ${target.platform || target.provider}`, { 
            postId, 
            error: result.error 
          });
        } else {
          log.info(`Успешная публикация в ${target.platform || target.provider}`, { postId });
        }
      }

      // Обновляем статус поста в зависимости от результата
      if (allSuccess) {
        const updatedPost = {
          ...post,
          status: 'published',
          publishedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        await this.databaseService.savePost(updatedPost);
        log.info(`Статус поста обновлён на published`, { postId });

        // Отправляем уведомление в UI
        this.notifyPostPublished(postId);
      } else {
        log.warn(`Частичная неудача при публикации поста`, { 
          postId, 
          resultsCount: results.length,
          failedCount: results.filter(r => !r.success).length
        });
      }
    } catch (error) {
      log.error(`Критическая ошибка при публикации поста`, { 
        postId: task.postId, 
        error: error.message 
      });
    }
  }

  /**
   * Уведомление о публикации поста
   */
  notifyPostPublished(postId) {
    // Отправляем событие в renderer process
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('scheduler:post-published', {
        postId: postId,
        status: 'published'
      });
    }

    log.info(`Notification sent for published post: ${postId}`);
  }

  /**
   * Получение статуса планировщика
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      checkInterval: this.checkInterval,
      queueSize: this.taskQueue.length,
      activeTasks: this.activeTasks.size,
      maxConcurrentTasks: this.maxConcurrentTasks,
      errorCount: this.errorCount
    };
  }

  /**
   * Сброс счётчика ошибок
   */
  resetErrorCount() {
    this.errorCount = 0;
    log.info('Счётчик ошибок unified scheduler сброшен');
  }

  /**
   * Удаление поста из планировщика и БД
   * @param {string} postId - ID поста для удаления
   * @returns {Promise<Object>} Результат удаления
   */
  async deletePost(postId) {
    try {
      log.info(`Unified Scheduler: Удаление поста ${postId}`);

      // Удаляем из очереди задач
      this.taskQueue = this.taskQueue.filter(task => task.postId !== postId);

      // Удаляем из активных задач
      this.activeTasks.delete(postId);

      // Удаляем из БД
      await this.databaseService.deletePost(postId);

      log.info(`Unified Scheduler: Пост ${postId} удалён`);

      return { success: true, postId };
    } catch (error) {
      log.error(`Unified Scheduler: Ошибка при удалении поста ${postId}`, { error: error.message });
      return { success: false, error: error.message };
    }
  }
}

// Создаем экземпляр сервиса
const unifiedSchedulerService = new UnifiedSchedulerService();

module.exports = unifiedSchedulerService;