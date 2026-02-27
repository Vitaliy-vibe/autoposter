const axios = require('axios');
const fs = require('fs');
const FormData = require('form-data');

/**
 * Безопасный логгер для маскирования чувствительных данных
 */
const log = {
  info: (message, data = {}) => {
    console.log(`[TELEGRAM PUBLISH INFO] ${new Date().toISOString()} - ${message}`, data);
  },
  error: (message, data = {}) => {
    console.error(`[TELEGRAM PUBLISH ERROR] ${new Date().toISOString()} - ${message}`, data);
  },
  warn: (message, data = {}) => {
    console.warn(`[TELEGRAM PUBLISH WARN] ${new Date().toISOString()} - ${message}`, data);
  }
};

class TelegramPublishService {
  /**
   * Публикация поста в Telegram
   * @param {Object} post
   * @returns {Promise<Object>}
   */
  async publishPost(post) {
    const postId = post.id;

    log.info('Начало публикации поста', {
      postId,
      contentLength: post.content?.length || 0,
      attachmentsCount: post.attachments?.length || 0,
      targetsCount: post.targets?.length || 0
    });

    try {
      const tokenData = await this.getToken();
      if (!tokenData || !tokenData.accessToken) {
        log.error('Токен Telegram бота не найден');
        return { success: false, error: 'Telegram bot token not found' };
      }

      log.info('Токен Telegram получен', {
        botId: tokenData.userId,
        hasAccessToken: !!tokenData.accessToken
      });

      const telegramTargets = (post.targets || []).filter(
        t => t.platform === 'telegram' || t.provider === 'telegram'
      );

      if (telegramTargets.length === 0) {
        log.warn('Нет Telegram targets для публикации');
        return { success: false, error: 'No Telegram targets specified' };
      }

      log.info('Найдены Telegram targets', {
        count: telegramTargets.length,
        targets: telegramTargets.map(t => ({
          id: t.id,
          type: t.type,
          chatId: t.chatId,
          targetId: t.targetId,
          externalId: t.externalId
        }))
      });

      const results = [];

      for (const target of telegramTargets) {
        const rawChatId = target.chatId ?? target.targetId ?? target.externalId;

        log.info('Обработка target', {
          targetId: target.id,
          type: target.type,
          rawChatId,
          rawChatIdType: typeof rawChatId
        });

        try {
          const chatId = this.normalizeChatId(rawChatId);

          // ✅ ВАЛИДАЦИЯ ATTACHMENTS ПЕРЕД ОТПРАВКОЙ
          const validAttachments = [];
          for (const att of (post.attachments || [])) {
            if (!att.path) {
              log.warn('[TG PUBLISH] Attachment без path', { attachmentId: att.id, type: att.type });
              continue;
            }
            
            if (!fs.existsSync(att.path)) {
              log.error('[TG PUBLISH] Файл не найден', { 
                path: att.path, 
                attachmentId: att.id,
                type: att.type 
              });
              continue;
            }

            // Проверка размера (макс. 50MB для Telegram)
            const stats = fs.statSync(att.path);
            const maxSize = 50 * 1024 * 1024; // 50 MB
            
            if (stats.size > maxSize) {
              log.error('[TG PUBLISH] Файл слишком большой', { 
                path: att.path, 
                size: stats.size,
                maxSize,
                attachmentId: att.id
              });
              continue;
            }

            validAttachments.push(att);
          }

          const payload = {
            text: post.content || '',
            images: validAttachments
              .filter(a => a.type === 'image')
              .map(a => ({ path: a.path, name: a.name }))
          };

          log.info('Подготовленный payload для Telegram', {
            chatId,
            textLength: payload.text.length,
            imagesCount: payload.images.length,
            images: payload.images.map(i => ({
              path: i.path,
              exists: i.path ? fs.existsSync(i.path) : false
            }))
          });

          const r = await this.publish({
            token: tokenData,
            chatId,
            payload
          });

          results.push({
            targetId: target.id,
            chatId,
            ...r
          });

          if (r.success) {
            log.info('Успешная публикация в Telegram target', {
              targetId: target.id,
              chatId
            });
          } else {
            log.error('Ошибка публикации в Telegram target', {
              targetId: target.id,
              chatId,
              error: r.error
            });
          }
        } catch (error) {
          log.error('Критическая ошибка при обработке target', {
            targetId: target.id,
            error: error.message,
            stack: error.stack
          });

          results.push({
            targetId: target.id,
            success: false,
            error: error.message
          });
        }
      }

      const success = results.filter(r => r.success).length;
      const failure = results.length - success;

      log.info('Итог публикации в Telegram', {
        postId,
        total: results.length,
        success,
        failure
      });

      return {
        success: success > 0,
        summary: { total: results.length, success, failure },
        results
      };
    } catch (error) {
      log.error('Глобальная ошибка publishPost', { postId, error: error.message, stack: error.stack });
      return { success: false, error: error.message };
    }
  }

  /**
   * Получение токена Telegram бота
   * @returns {Promise<Object|null>}
   */
  async getToken() {
    const databaseService = require('./database-service');
    try {
      const token = await databaseService.getToken('telegram');
      if (!token || !token.accessToken) {
        log.error('В БД нет токена Telegram');
        return null;
      }
      return token;
    } catch (error) {
      log.error('Ошибка при получении токена Telegram из БД', { error: error.message });
      return null;
    }
  }

  /**
   * Публикация в конкретный chatId
   * @param {Object} params
   * @returns {Promise<Object>}
   */
  async publish({ token, chatId, payload }) {
    if (!token?.accessToken) {
      throw new Error('Telegram bot token is missing');
    }
    if (!chatId) {
      throw new Error('Telegram chatId is missing');
    }

    log.info('Вызов publish()', {
      chatId,
      hasImages: payload.images?.length > 0,
      imagesCount: payload.images?.length || 0,
      textLength: payload.text?.length || 0
    });

    try {
      const normalizedChatId = this.normalizeChatId(chatId);

      if (payload.images && payload.images.length > 0) {
        return await this.sendMediaGroup(
          token.accessToken,
          normalizedChatId,
          payload
        );
      }

      return await this.sendMessage(
        token.accessToken,
        normalizedChatId,
        payload.text || ''
      );
    } catch (error) {
      log.error('Ошибка в publish()', { error: error.message, stack: error.stack });

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Нормализация chatId
   * @param {string|number} chatId
   * @returns {string}
   */
  normalizeChatId(chatId) {
    // ✅ ИСПРАВЛЕНИЕ БАГ #1: Telegram chatId должны оставаться СТРОКАМИ
    // Это предотвращает потерю точности для больших ID (например, -1001234567890)
    if (chatId === null || chatId === undefined) {
      throw new Error('chatId is null or undefined');
    }
    
    // Возвращаем строку для сохранения точности
    return String(chatId).trim();
  }


  /**
   * Отправка текстового сообщения
   * @param {string} botToken
   * @param {string} chatId
   * @param {string} text
   * @returns {Promise<Object>}
   */
  async sendMessage(botToken, chatId, text) {
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

    log.info('Отправка sendMessage', {
      chatId,
      textLength: text?.length || 0,
      url: url.replace(botToken, '***') // ✅ Скрываем токен
    });

    try {
      const response = await axios.post(url, {
        chat_id: chatId,
        text: text || ''
      }, {
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json'
        },
        proxy: false // ✅ Отключаем прокси
      });

      if (!response.data.ok) {
        const description = response.data.description || 'Telegram API error';
        log.error('Telegram sendMessage вернул ok=false', {
          chatId,
          description,
          raw: response.data
        });
        throw new Error(description);
      }

      return {
        success: true,
        messageId: response.data.result.message_id
      };
    } catch (error) {
      const apiData = error.response?.data;
      log.error('Telegram API error в sendMessage', {
        chatId,
        error: error.message,
        apiData
      });

      return {
        success: false,
        error: apiData?.description || error.message
      };
    }
  }

  /**
   * Отправка media group (фото + текст)
   * @param {string} botToken
   * @param {string} chatId
   * @param {Object} payload
   * @returns {Promise<Object>}
   */
  async sendMediaGroup(botToken, chatId, payload) {
    const url = `https://api.telegram.org/bot${botToken}/sendMediaGroup`;

    log.info('Отправка sendMediaGroup', {
      chatId,
      imagesCount: payload.images?.length || 0,
      url: url.replace(botToken, '***') // ✅ Скрываем токен
    });

    try {
      const form = new FormData();
      form.append('chat_id', String(chatId));

      // ✅ Создаем массив media и фильтруем null значения
      const mediaJson = payload.images
        .map((image, index) => {
          const fieldName = `photo${index}`;
          const filePath = image.path;

          const exists = filePath ? fs.existsSync(filePath) : false;

          log.info('Обработка изображения для media group', {
            index,
            fieldName,
            filePath,
            exists
          });

          if (filePath && exists) {
            form.append(fieldName, fs.createReadStream(filePath), image.name || 'image.jpg');
            return {
              type: 'photo',
              media: `attach://${fieldName}`,
              caption: index === 0 ? (payload.text || '') : undefined
            };
          }

          // ✅ УЛУЧШЕННАЯ ОБРАБОТКА ОШИБОК
          log.error('Файл изображения не найден', {
            index,
            filePath,
            hasUrl: !!image.url
          });

          // ❌ НЕ ИСПОЛЬЗОВАТЬ fallback на undefined - возвращаем null
          return null;
        })
        .filter(m => m !== null); // ✅ УДАЛЯЕМ null значения

      // ✅ ЕСЛИ ВСЕ ФАЙЛЫ НЕ НАЙДЕНЫ - отправляем только текст
      if (mediaJson.length === 0) {
        log.error('[TG] Все файлы не найдены, отправляем только текст', { chatId });
        return await this.sendMessage(botToken, chatId, payload.text || '');
      }

      // ✅ Если осталось меньше изображений, чем планировалось
      if (mediaJson.length < payload.images.length) {
        log.warn('[TG] Отправлено не все изображения', {
          requested: payload.images.length,
          sent: mediaJson.length
        });
      }

      form.append('media', JSON.stringify(mediaJson));

      log.info('Отправка FormData в Telegram', {
        chatId,
        mediaCount: mediaJson.length,
        headers: form.getHeaders()
      });

      const response = await axios.post(url, form, {
        headers: form.getHeaders(),
        timeout: 60000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        proxy: false // ✅ Отключаем прокси
      });

      if (!response.data.ok) {
        const description = response.data.description || 'Telegram API error';
        log.error('Telegram sendMediaGroup вернул ok=false', {
          chatId,
          description,
          raw: response.data
        });
        throw new Error(description);
      }

      return {
        success: true,
        messageIds: response.data.result.map(m => m.message_id)
      };
    } catch (error) {
      const apiData = error.response?.data;
      log.error('Telegram media error в sendMediaGroup', {
        chatId,
        error: error.message,
        apiData: typeof apiData === 'string' ? apiData.substring(0, 500) : apiData,
        stack: error.stack
      });

      return {
        success: false,
        error: apiData?.description || error.message
      };
    }
  }
}

module.exports = new TelegramPublishService();
