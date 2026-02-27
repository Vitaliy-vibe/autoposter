const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { app } = require('electron');
const tokenEncryptionService = require('./token-encryption-service');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.log(`[SMM Phoenix DB INFO] ${new Date().toISOString()} - ${message}`, safeData);
  },
  error: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.error(`[SMM Phoenix DB ERROR] ${new Date().toISOString()} - ${message}`, safeData);
  },
  warn: (message, data = {}) => {
    const safeData = sanitizeData(data);
    console.warn(`[SMM Phoenix DB WARN] ${new Date().toISOString()} - ${message}`, safeData);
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

/**
 * Сервис для работы с базой данных SQLite
 */
class DatabaseService {
  constructor() {
    this.db = null;
  }

  /**
   * Инициализация базы данных и создание таблиц
   */
  initialize() {
    return new Promise((resolve, reject) => {
      try {
        const userDataPath = app.getPath('userData');
        const dbPath = path.join(userDataPath, 'smm-phoenix.db');
        
        log.info(`Инициализация базы данных: ${dbPath}`);
        
        this.db = new sqlite3.Database(dbPath, (err) => {
          if (err) {
            log.error('Ошибка при открытии базы данных', { error: err.message });
            reject(err);
            return;
          }
          
          // Создаём таблицы
          this.createTables().then(() => {
            // Запускаем миграции для обновления схемы
            this.runMigrations().then(() => {
              // Создаём индексы
              this.createIndexes().then(() => {
                log.info('База данных инициализирована успешно');
                resolve(true);
              }).catch(reject);
            }).catch(reject);
          }).catch(reject);
        });
      } catch (error) {
        log.error('Ошибка при инициализации базы данных', { error: error.message });
        reject(error);
      }
    });
  }

  /**
   * Создание таблиц
   */
  createTables() {
    return new Promise((resolve, reject) => {
      // Таблица постов
      this.db.run(`
        CREATE TABLE IF NOT EXISTS posts (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('draft', 'scheduled', 'ready', 'published')),
          scheduledAt TEXT,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          attachments TEXT DEFAULT '[]'
        )
      `, (err) => {
        if (err) {
          log.error('Ошибка при создании таблицы posts', { error: err.message });
          reject(err);
          return;
        }

        // Таблица настроек
        this.db.run(`
          CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
          )
        `, (err) => {
          if (err) {
            log.error('Ошибка при создании таблицы settings', { error: err.message });
            reject(err);
            return;
          }

          // Таблица токенов
          this.db.run(`
            CREATE TABLE IF NOT EXISTS tokens (
              platform TEXT PRIMARY KEY,
              accessToken TEXT NOT NULL,
              refreshToken TEXT,
              sessionSecret TEXT,
              expiresAt INTEGER,
              userId TEXT,
              createdAt INTEGER,
              firstName TEXT,
              lastName TEXT,
              provider TEXT
            )
          `, (err) => {
            if (err) {
              log.error('Ошибка при создании таблицы tokens', { error: err.message });
              reject(err);
              return;
            }

            // Таблица медиафайлов
            this.db.run(`
              CREATE TABLE IF NOT EXISTS media (
                id TEXT PRIMARY KEY,
                type TEXT NOT NULL CHECK(type IN ('image', 'video')),
                path TEXT NOT NULL,
                mime TEXT NOT NULL,
                size INTEGER NOT NULL,
                createdAt INTEGER NOT NULL,
                name TEXT,
                width INTEGER,
                height INTEGER,
                duration INTEGER,
                warnings TEXT DEFAULT '[]'
              )
            `, (err) => {
              if (err) {
                log.error('Ошибка при создании таблицы media', { error: err.message });
                reject(err);
                return;
              }

              log.info('Таблицы созданы');
              resolve();
            });
          });
        });
      });
    });
  }

  /**
   * Создание индексов для оптимизации запросов
   */
  createIndexes() {
    return new Promise((resolve, reject) => {
      // Индекс для быстрого поиска по статусу
      this.db.run(`
        CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status)
      `, (err) => {
        if (err) {
          log.error('Ошибка при создании индекса idx_posts_status', { error: err.message });
          reject(err);
          return;
        }

        // Индекс для быстрого поиска по времени публикации
        this.db.run(`
          CREATE INDEX IF NOT EXISTS idx_posts_scheduledAt ON posts(scheduledAt)
        `, (err) => {
          if (err) {
            log.error('Ошибка при создании индекса idx_posts_scheduledAt', { error: err.message });
            reject(err);
            return;
          }

          // Индекс для быстрого поиска по типу медиа
          this.db.run(`
            CREATE INDEX IF NOT EXISTS idx_media_type ON media(type)
          `, (err) => {
            if (err) {
              log.error('Ошибка при создании индекса idx_media_type', { error: err.message });
              reject(err);
              return;
            }

            log.info('Индексы созданы');
            resolve();
          });
        });
      });
    });
  }

  /**
   * Миграции для обновления схемы базы данных
   */
  runMigrations() {
    return new Promise((resolve, reject) => {
      // Проверяем и добавляем колонки в таблицу tokens
      this.db.all("PRAGMA table_info(tokens)", [], (err, columns) => {
        if (err) {
          log.error('Ошибка при получении информации о таблице tokens', { error: err.message });
          reject(err);
          return;
        }

        const columnNames = columns.map(col => col.name);
        const migrations = [];

        // Проверяем колонку userId
        if (!columnNames.includes('userId')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN userId TEXT');
          log.info('Миграция: добавление колонки userId');
        }
 
        // Проверяем колонку firstName
        if (!columnNames.includes('firstName')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN firstName TEXT');
          log.info('Миграция: добавление колонки firstName');
        }
 
        // Проверяем колонку lastName
        if (!columnNames.includes('lastName')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN lastName TEXT');
          log.info('Миграция: добавление колонки lastName');
        }
 
        // Проверяем колонку createdAt
        if (!columnNames.includes('createdAt')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN createdAt TEXT');
          log.info('Миграция: добавление колонки createdAt');
        }

        // Проверяем колонку provider
        if (!columnNames.includes('provider')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN provider TEXT');
          log.info('Миграция: добавление колонки provider');
        }

        // Проверяем колонку sessionSecret
        if (!columnNames.includes('sessionSecret')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN sessionSecret TEXT');
          log.info('Миграция: добавление колонки sessionSecret');
        }

        // Проверяем колонку type
        if (!columnNames.includes('type')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN type TEXT');
          log.info('Миграция: добавление колонки type');
        }

        // Проверяем колонку can_publish
        if (!columnNames.includes('can_publish')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN can_publish INTEGER DEFAULT 0');
          log.info('Миграция: добавление колонки can_publish');
        }

        // Проверяем колонку is_active
        if (!columnNames.includes('is_active')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN is_active INTEGER DEFAULT 0');
          log.info('Миграция: добавление колонки is_active');
        }

        // Проверяем колонку external_id
        if (!columnNames.includes('external_id')) {
          migrations.push('ALTER TABLE tokens ADD COLUMN external_id TEXT');
          log.info('Миграция: добавление колонки external_id');
        }

        // Выполняем миграции для таблицы tokens
        const runTokenMigrations = () => {
          if (migrations.length === 0) {
            log.info('Миграции таблицы tokens не требуются: все колонки уже существуют');
            runPostsMigrations();
            return;
          }

          let migrationIndex = 0;
          
          const runNextMigration = () => {
            if (migrationIndex >= migrations.length) {
              log.info('Миграции таблицы tokens завершены');
              runPostsMigrations();
              return;
            }

            this.db.run(migrations[migrationIndex], (err) => {
              if (err) {
                log.error(`Ошибка при выполнении миграции ${migrationIndex}`, { error: err.message });
                reject(err);
                return;
              }
              migrationIndex++;
              runNextMigration();
            });
          };

          runNextMigration();
        };

        // Проверяем и добавляем колонки в таблицу posts
        const runPostsMigrations = () => {
          this.db.all("PRAGMA table_info(posts)", [], (err, columns) => {
            if (err) {
              log.error('Ошибка при получении информации о таблице posts', { error: err.message });
              reject(err);
              return;
            }

            const postColumnNames = columns.map(col => col.name);
            const postMigrations = [];

            // Проверяем колонку isPublishing
            if (!postColumnNames.includes('isPublishing')) {
              postMigrations.push('ALTER TABLE posts ADD COLUMN isPublishing INTEGER DEFAULT 0');
              log.info('Миграция: добавление колонки isPublishing');
            }

            // Проверяем колонку publishedAt
            if (!postColumnNames.includes('publishedAt')) {
              postMigrations.push('ALTER TABLE posts ADD COLUMN publishedAt TEXT');
              log.info('Миграция: добавление колонки publishedAt');
            }

            // Проверяем колонку targets
            if (!postColumnNames.includes('targets')) {
              postMigrations.push('ALTER TABLE posts ADD COLUMN targets TEXT DEFAULT "[]"');
              log.info('Миграция: добавление колонки targets');
            }

            if (postMigrations.length === 0) {
              log.info('Миграции таблицы posts не требуются: все колонки уже существуют');
              resolve();
              return;
            }

            let migrationIndex = 0;
            
            const runNextMigration = () => {
              if (migrationIndex >= postMigrations.length) {
                log.info('Все миграции завершены');
                resolve();
                return;
              }

              this.db.run(postMigrations[migrationIndex], (err) => {
                if (err) {
                  log.error(`Ошибка при выполнении миграции ${migrationIndex}`, { error: err.message });
                  reject(err);
                  return;
                }
                migrationIndex++;
                runNextMigration();
              });
            };

            runNextMigration();
          });
        };

        // Проверяем и создаём таблицу media (если её нет)
        const runMediaMigrations = () => {
          this.db.all("SELECT name FROM sqlite_master WHERE type='table' AND name='media'", [], (err, rows) => {
            if (err) {
              log.error('Ошибка при проверке таблицы media', { error: err.message });
              reject(err);
              return;
            }

            if (rows.length === 0) {
              // Таблица media не существует, создаём её
              this.db.run(`
                CREATE TABLE media (
                  id TEXT PRIMARY KEY,
                  type TEXT NOT NULL CHECK(type IN ('image', 'video')),
                  path TEXT NOT NULL,
                  mime TEXT NOT NULL,
                  size INTEGER NOT NULL,
                  createdAt INTEGER NOT NULL,
                  name TEXT,
                  width INTEGER,
                  height INTEGER,
                  duration INTEGER,
                  warnings TEXT DEFAULT '[]'
                )
              `, (err) => {
                if (err) {
                  log.error('Ошибка при создании таблицы media', { error: err.message });
                  reject(err);
                  return;
                }
                
                log.info('Миграция: таблица media создана');
                resolve();
              });
            } else {
              // Таблица media уже существует
              log.info('Миграции таблицы media не требуются: таблица уже существует');
              resolve();
            }
          });
        };

        runTokenMigrations();
      });
    });
  }

  /**
   * Сохранение или обновление поста
   */
  savePost(post) {
    return new Promise((resolve, reject) => {
      const now = new Date().toISOString();
      const createdAt = post.createdAt || now;
      const updatedAt = post.updatedAt || now;
      
      this.db.run(`
        INSERT INTO posts (id, title, content, status, scheduledAt, createdAt, updatedAt, attachments, isPublishing, publishedAt, targets)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          content = excluded.content,
          status = excluded.status,
          scheduledAt = excluded.scheduledAt,
          updatedAt = excluded.updatedAt,
          attachments = excluded.attachments,
          isPublishing = excluded.isPublishing,
          publishedAt = excluded.publishedAt,
          targets = excluded.targets
      `, [
        post.id,
        post.title || '',
        post.content || '',
        post.status || 'draft',
        post.scheduledAt || null,
        createdAt,
        updatedAt,
        JSON.stringify(post.attachments || []),
        post.isPublishing ? 1 : 0,
        post.publishedAt || null,
        JSON.stringify(post.targets || [])
      ], function(err) {
        if (err) {
          log.error('Ошибка при сохранении поста', { error: err.message, postId: post.id });
          reject(err);
          return;
        }

        log.info(`Пост сохранён: ${post.id}`, { changes: this.changes });
        resolve({ changes: this.changes });
      });
    });
  }

  /**
   * Получение поста по ID
   */
  getPost(id) {
    return new Promise((resolve, reject) => {
      this.db.get('SELECT * FROM posts WHERE id = ?', [id], (err, row) => {
        if (err) {
          log.error('Ошибка при получении поста', { error: err.message, postId: id });
          reject(err);
          return;
        }
        
        if (row) {
          resolve({
            id: row.id,
            title: row.title,
            content: row.content,
            status: row.status,
            scheduledAt: row.scheduledAt,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
            attachments: JSON.parse(row.attachments || '[]'),
            isPublishing: row.isPublishing === 1,
            publishedAt: row.publishedAt,
            targets: row.targets ? JSON.parse(row.targets) : []
          });
        } else {
          resolve(null);
        }
      });
    });
  }

  /**
   * Получение всех постов
   */
  getAllPosts() {
    return new Promise((resolve, reject) => {
      this.db.all('SELECT * FROM posts ORDER BY createdAt DESC', [], (err, rows) => {
        if (err) {
          log.error('Ошибка при получении всех постов', { error: err.message });
          reject(err);
          return;
        }
        
        const posts = rows.map(row => ({
          id: row.id,
          title: row.title,
          content: row.content,
          status: row.status,
          scheduledAt: row.scheduledAt,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          attachments: JSON.parse(row.attachments || '[]'),
          isPublishing: row.isPublishing === 1,
          publishedAt: row.publishedAt,
          targets: row.targets ? JSON.parse(row.targets) : []
        }));
        resolve(posts);
      });
    });
  }

  /**
   * Удаление поста
   */
  deletePost(id) {
    return new Promise((resolve, reject) => {
      this.db.run('DELETE FROM posts WHERE id = ?', [id], function(err) {
        if (err) {
          log.error('Ошибка при удалении поста', { error: err.message, postId: id });
          reject(err);
          return;
        }
        
        log.info(`Пост удалён: ${id}`, { changes: this.changes });
        resolve({ changes: this.changes });
      });
    });
  }

  /**
   * Получение запланированных постов
   */
  getScheduledPosts() {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT * FROM posts
        WHERE status = 'scheduled'
        ORDER BY scheduledAt ASC
      `, [], (err, rows) => {
        if (err) {
          log.error('Ошибка при получении запланированных постов', { error: err.message });
          reject(err);
          return;
        }
        
        const posts = rows.map(row => ({
          id: row.id,
          title: row.title,
          content: row.content,
          status: row.status,
          scheduledAt: row.scheduledAt,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          attachments: JSON.parse(row.attachments || '[]'),
          isPublishing: row.isPublishing === 1,
          publishedAt: row.publishedAt,
          targets: row.targets ? JSON.parse(row.targets) : []
        }));
        resolve(posts);
      });
    });
  }

  /**
   * Получение готовых к публикации постов (status = 'ready')
   */
  getReadyPosts() {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT * FROM posts
        WHERE status = 'ready'
        ORDER BY createdAt ASC
      `, [], (err, rows) => {
        if (err) {
          log.error('Ошибка при получении готовых постов', { error: err.message });
          reject(err);
          return;
        }

        const posts = rows.map(row => ({
          id: row.id,
          title: row.title,
          content: row.content,
          status: row.status,
          scheduledAt: row.scheduledAt,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          attachments: JSON.parse(row.attachments || '[]'),
          isPublishing: row.isPublishing === 1,
          publishedAt: row.publishedAt,
          targets: row.targets ? JSON.parse(row.targets) : []
        }));
        resolve(posts);
      });
    });
  }

  /**
   * Получение готовых к публикации постов для конкретной платформы
   * @param {string} platform - Платформа ('vk', 'telegram', 'ok', 'max')
   */
  getReadyPostsForPlatform(platform) {
    return new Promise((resolve, reject) => {
      // ✅ ОПТИМИЗАЦИЯ: используем JSON_EXTRACT для более быстрого поиска
      // SQLite поддерживает JSON функции с версии 3.38.0
      this.db.all(`
        SELECT * FROM posts
        WHERE status = 'ready'
        AND (
          targets LIKE ? OR
          json_extract(targets, '$[0].platform') = ? OR
          json_extract(targets, '$[1].platform') = ? OR
          json_extract(targets, '$[2].platform') = ? OR
          json_extract(targets, '$[3].platform') = ?
        )
        ORDER BY createdAt ASC
      `, [`%${platform}%`, platform, platform, platform, platform, platform], (err, rows) => {
        if (err) {
          // Если JSON функции не поддерживаются, возвращаемся к LIKE
          log.warn('JSON функции не поддерживаются, используем LIKE', { error: err.message });
          this.db.all(`
            SELECT * FROM posts
            WHERE status = 'ready'
            AND targets LIKE ?
            ORDER BY createdAt ASC
          `, [`%${platform}%`], (err, rows) => {
            if (err) {
              log.error('Ошибка при получении готовых постов для платформы', { error: err.message, platform });
              reject(err);
              return;
            }

            const posts = rows.map(row => ({
              id: row.id,
              title: row.title,
              content: row.content,
              status: row.status,
              scheduledAt: row.scheduledAt,
              createdAt: row.createdAt,
              updatedAt: row.updatedAt,
              attachments: JSON.parse(row.attachments || '[]'),
              isPublishing: row.isPublishing ===1,
              publishedAt: row.publishedAt,
              targets: row.targets ? JSON.parse(row.targets) : []
            }));
            resolve(posts);
          });
          return;
        }

        if (err) {
          log.error('Ошибка при получении готовых постов для платформы', { error: err.message, platform });
          reject(err);
          return;
        }

        const posts = rows.map(row => ({
          id: row.id,
          title: row.title,
          content: row.content,
          status: row.status,
          scheduledAt: row.scheduledAt,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          attachments: JSON.parse(row.attachments || '[]'),
          isPublishing: row.isPublishing === 1,
          publishedAt: row.publishedAt,
          targets: row.targets ? JSON.parse(row.targets) : []
        }));
        resolve(posts);
      });
    });
  }

  /**
   * Сохранение настройки
   */
  saveSetting(key, value) {
    return new Promise((resolve, reject) => {
      this.db.run(`
        INSERT INTO settings (key, value)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET
          value = ?
      `, [key, String(value), String(value)], function(err) {
        if (err) {
          log.error('Ошибка при сохранении настройки', { error: err.message, key });
          reject(err);
          return;
        }
        
        log.info(`Настройка сохранена: ${key}`, { changes: this.changes });
        resolve({ changes: this.changes });
      });
    });
  }

  /**
   * Получение настройки
   */
  getSetting(key) {
    return new Promise((resolve, reject) => {
      this.db.get('SELECT value FROM settings WHERE key = ?', [key], (err, row) => {
        if (err) {
          log.error('Ошибка при получении настройки', { error: err.message, key });
          reject(err);
          return;
        }
        
        resolve(row ? row.value : null);
      });
    });
  }

  /**
   * Сохранение токена (с шифрованием чувствительных полей)
   */
  saveToken(platform, tokenData) {
    return new Promise((resolve, reject) => {
      // Шифруем чувствительные поля перед сохранением в БД
      const encryptedTokenData = tokenEncryptionService.encryptToken(tokenData);

      this.db.run(`
        INSERT INTO tokens (platform, accessToken, refreshToken, sessionSecret, expiresAt, userId, createdAt, firstName, lastName, provider, type, can_publish, is_active, external_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(platform) DO UPDATE SET
          accessToken = ?,
          refreshToken = ?,
          sessionSecret = ?,
          expiresAt = ?,
          userId = ?,
          createdAt = ?,
          firstName = ?,
          lastName = ?,
          provider = ?,
          type = ?,
          can_publish = ?,
          is_active = ?,
          external_id = ?
      `, [
        platform,
        encryptedTokenData.accessToken,
        encryptedTokenData.refreshToken || null,
        encryptedTokenData.sessionSecret || null,
        tokenData.expiresAt || null,
        tokenData.userId || null,
        tokenData.createdAt || Date.now(),
        tokenData.firstName || null,
        tokenData.lastName || null,
        tokenData.provider || null,
        tokenData.type || null,
        tokenData.can_publish !== undefined ? (tokenData.can_publish ? 1 : 0) : 0,
        tokenData.is_active !== undefined ? (tokenData.is_active ? 1 : 0) : 0,
        tokenData.external_id || null,
        encryptedTokenData.accessToken,
        encryptedTokenData.refreshToken || null,
        encryptedTokenData.sessionSecret || null,
        tokenData.expiresAt || null,
        tokenData.userId || null,
        tokenData.createdAt || Date.now(),
        tokenData.firstName || null,
        tokenData.lastName || null,
        tokenData.provider || null,
        tokenData.type || null,
        tokenData.can_publish !== undefined ? (tokenData.can_publish ? 1 : 0) : 0,
        tokenData.is_active !== undefined ? (tokenData.is_active ? 1 : 0) : 0,
        tokenData.external_id || null
      ], function(err) {
        if (err) {
          log.error('Ошибка при сохранении токена', { error: err.message, platform });
          reject(err);
          return;
        }

        log.info(`Токен сохранён для: ${platform} (с шифрованием)`, { changes: this.changes });
        resolve({ changes: this.changes });
      });
    });
  }

  /**
   * Получение токена (с расшифровкой чувствительных полей)
   */
  getToken(platform) {
    return new Promise((resolve, reject) => {
      this.db.get('SELECT * FROM tokens WHERE platform = ?', [platform], (err, row) => {
        if (err) {
          log.error('Ошибка при получении токена', { error: err.message, platform });
          reject(err);
          return;
        }

        if (row) {
          // Расшифровываем чувствительные поля после загрузки из БД
          const decryptedToken = tokenEncryptionService.decryptToken(row);

          resolve({
            platform: decryptedToken.platform,
            accessToken: decryptedToken.accessToken,
            refreshToken: decryptedToken.refreshToken,
            sessionSecret: decryptedToken.sessionSecret,
            expiresAt: decryptedToken.expiresAt,
            userId: decryptedToken.userId,
            createdAt: decryptedToken.createdAt,
            firstName: decryptedToken.firstName || null,
            lastName: decryptedToken.lastName || null,
            provider: decryptedToken.provider || null,
            type: decryptedToken.type || null,
            can_publish: decryptedToken.can_publish === 1,
            is_active: decryptedToken.is_active === 1,
            external_id: decryptedToken.external_id || null
          });
        } else {
          resolve(null);
        }
      });
    });
  }

  /**
   * Удаление токена
   */
  deleteToken(platform) {
    return new Promise((resolve, reject) => {
      this.db.run('DELETE FROM tokens WHERE platform = ?', [platform], function(err) {
        if (err) {
          log.error('Ошибка при удалении токена', { error: err.message, platform });
          reject(err);
          return;
        }
        
        log.info(`Токен удалён для: ${platform}`, { changes: this.changes });
        resolve({ changes: this.changes });
      });
    });
  }

  /**
   * Получение всех publishable аккаунтов
   * Возвращает аккаунты с can_publish = true и is_active = true
   */
  getPublishableAccounts() {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT * FROM tokens
        WHERE can_publish = 1 AND is_active = 1
        ORDER BY platform ASC
      `, [], (err, rows) => {
        if (err) {
          log.error('Ошибка при получении publishable аккаунтов', { error: err.message });
          reject(err);
          return;
        }
        
        const accounts = rows.map(row => ({
          platform: row.platform,
          accessToken: row.accessToken,
          refreshToken: row.refreshToken,
          sessionSecret: row.sessionSecret,
          expiresAt: row.expiresAt,
          userId: row.userId,
          createdAt: row.createdAt,
          firstName: row.firstName || null,
          lastName: row.lastName || null,
          provider: row.provider || null,
          type: row.type || null,
          can_publish: row.can_publish === 1,
          is_active: row.is_active === 1,
          external_id: row.external_id || null
        }));
        resolve(accounts);
      });
    });
  }

  /**
   * Сохранение медиафайла
   */
  saveMedia(mediaItem) {
    return new Promise((resolve, reject) => {
      this.db.run(`
        INSERT INTO media (id, type, path, mime, size, createdAt, name, width, height, duration, warnings)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          type = ?,
          path = ?,
          mime = ?,
          size = ?,
          createdAt = ?,
          name = ?,
          width = ?,
          height = ?,
          duration = ?,
          warnings = ?
      `, [
        mediaItem.id,
        mediaItem.type,
        mediaItem.path,
        mediaItem.mime,
        mediaItem.size,
        mediaItem.createdAt,
        mediaItem.name || null,
        mediaItem.width || null,
        mediaItem.height || null,
        mediaItem.duration || null,
        JSON.stringify(mediaItem.warnings || []),
        mediaItem.type,
        mediaItem.path,
        mediaItem.mime,
        mediaItem.size,
        mediaItem.createdAt,
        mediaItem.name || null,
        mediaItem.width || null,
        mediaItem.height || null,
        mediaItem.duration || null,
        JSON.stringify(mediaItem.warnings || [])
      ], function(err) {
        if (err) {
          log.error('Ошибка при сохранении медиафайла', { error: err.message, mediaId: mediaItem.id });
          reject(err);
          return;
        }
        
        log.info(`Медиафайл сохранён: ${mediaItem.id}`, { changes: this.changes });
        resolve({ changes: this.changes });
      });
    });
  }

  /**
   * Получение медиафайла по ID
   */
  getMedia(id) {
    return new Promise((resolve, reject) => {
      this.db.get('SELECT * FROM media WHERE id = ?', [id], (err, row) => {
        if (err) {
          log.error('Ошибка при получении медиафайла', { error: err.message, mediaId: id });
          reject(err);
          return;
        }
        
        if (row) {
          resolve({
            success: true,
            media: {
              id: row.id,
              type: row.type,
              path: row.path,
              mime: row.mime,
              size: row.size,
              createdAt: row.createdAt,
              name: row.name,
              width: row.width,
              height: row.height,
              duration: row.duration,
              warnings: JSON.parse(row.warnings || '[]')
            }
          });
        } else {
          resolve({ success: false, media: null });
        }
      });
    });
  }

  /**
   * Получение всех медиафайлов
   */
  getAllMedia() {
    return new Promise((resolve, reject) => {
      this.db.all('SELECT * FROM media ORDER BY createdAt DESC', [], (err, rows) => {
        if (err) {
          log.error('Ошибка при получении всех медиафайлов', { error: err.message });
          reject(err);
          return;
        }
        
        const media = rows.map(row => ({
          id: row.id,
          type: row.type,
          path: row.path,
          mime: row.mime,
          size: row.size,
          createdAt: row.createdAt,
          name: row.name,
          width: row.width,
          height: row.height,
          duration: row.duration,
          warnings: JSON.parse(row.warnings || '[]')
        }));
        resolve({ success: true, media });
      });
    });
  }

  /**
   * Удаление медиафайла
   */
  deleteMedia(id) {
    return new Promise((resolve, reject) => {
      this.db.run('DELETE FROM media WHERE id = ?', [id], function(err) {
        if (err) {
          log.error('Ошибка при удалении медиафайла', { error: err.message, mediaId: id });
          reject(err);
          return;
        }
        
        log.info(`Медиафайл удалён: ${id}`, { changes: this.changes });
        resolve({ changes: this.changes });
      });
    });
  }

  /**
   * Закрытие соединения с базой данных
   */
  close() {
    return new Promise((resolve, reject) => {
      if (this.db) {
        this.db.close((err) => {
          if (err) {
            log.error('Ошибка при закрытии базы данных', { error: err.message });
            reject(err);
            return;
          }
          
          this.db = null;
          log.info('Соединение с базой данных закрыто');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }
}

module.exports = new DatabaseService();
