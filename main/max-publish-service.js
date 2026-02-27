const fs = require('fs');
const FormData = require('form-data');
const axios = require('axios');
const maxAuthService = require('./max-auth-service');
const databaseService = require('./database-service');
const { instance: mediaProcessorService } = require('./media-processor-service');

// ✅ ОТКЛЮЧАЕМ ПРОКСИ для прямых запросов
const httpsAgent = new (require('https').Agent)({
  rejectUnauthorized: true
});

class MaxPublishService {
  constructor() {
    this.apiBase = 'https://platform-api.max.ru';
  }

  /**
   * Получение токена бота MAX
   */
  async getBotToken() {
    try {
      const token = await maxAuthService.getToken();

      if (!token || !token.accessToken || !token.userId) {
        console.error('[MAX] ❌ Токен бота отсутствует или неполный');
        return null;
      }

      return token;
    } catch (e) {
      console.error('[MAX] ❌ Ошибка получения токена:', e.message);
      return null;
    }
  }

  /**
   * Публикация поста
   */
  async publishPost(post) {
    console.log('[MAX] ▶ Публикация поста', post.id);

    const token = await this.getBotToken();
    if (!token) return { success: false, error: 'MAX token missing' };

    const targets = (post.targets || []).filter(t => t.platform === 'max');
    if (targets.length === 0) return { success: false, error: 'No MAX targets' };

    const results = [];

    for (const target of targets) {
      const chatId = target.externalId || target.chatId;
      const type = target.type;

      const r = await this.publishToTarget(post, chatId, type, token);
      results.push({ targetId: chatId, type, ...r });
    }

    const success = results.filter(r => r.success).length;
    const failure = results.length - success;

    return {
      success: success > 0,
      summary: { total: results.length, success, failure },
      results
    };
  }

  /**
   * Публикация в конкретный target
   */
  async publishToTarget(post, chatId, type, token) {
    try {
      const attachments = await mediaProcessorService.prepareAttachments(post.attachments || []);
      const payload = await this.prepareMessage(post, attachments);

      // ✅ ИСПОЛЬЗУЕМ ПРАВИЛЬНЫЙ МЕТОД для всех типов targets
      const result = await this.sendViaMessagesAPI(chatId, payload, token);

      await mediaProcessorService.cleanup(attachments);

      return { success: true, messageId: result.message_id || result.id };
    } catch (e) {
      console.error('[MAX] ❌ Ошибка отправки:', e.message);
      return { success: false, error: e.message };
    }
  }

  /**
   * Подготовка payload
   */
  async prepareMessage(post, attachments) {
    const payload = { text: post.content || '' };

    if (attachments.length === 0) {
      console.log('[MAX] Нет attachments, только текст');
      return payload;
    }

    payload.attachments = [];
    let missingFiles = 0;
    let uploadFailures = 0;

    for (const a of attachments) {
      if (!a.path) {
        console.error('[MAX] Attachment без path', { attachmentId: a.id, type: a.type });
        missingFiles++;
        continue;
      }

      if (!fs.existsSync(a.path)) {
        console.error('[MAX] Файл не найден', { path: a.path, attachmentId: a.id, type: a.type });
        missingFiles++;
        continue;
      }

      const uploaded = await this.uploadFile(a);
      if (uploaded) {
        payload.attachments.push(uploaded);
      } else {
        uploadFailures++;
      }
    }

    // ✅ ЛОГИРОВАНИЕ РЕЗУЛЬТАТОВ
    console.log('[MAX] Результаты подготовки attachments', {
      total: attachments.length,
      uploaded: payload.attachments.length,
      missingFiles,
      uploadFailures
    });

    return payload;
  }

  /**
   * Загрузка файла через MAX Upload API
   * Согласно документации: POST /uploads
   */
  async uploadFile(attachment) {
    try {
      const token = await this.getBotToken();
      if (!token) throw new Error('No MAX token');

      console.log('[MAX UPLOAD] Начало загрузки файла:', {
        path: attachment.path,
        name: attachment.name,
        type: attachment.type,
        apiBase: this.apiBase,
        userId: token.userId
      });

      const form = new FormData();
      const fileStream = fs.createReadStream(attachment.path);
      form.append('file', fileStream, attachment.name || 'file');

      // ✅ ПРАВИЛЬНЫЙ ENDPOINT: POST /uploads
      const uploadUrl = `${this.apiBase}/uploads`;
      console.log('[MAX UPLOAD] Отправка запроса:', {
        url: uploadUrl,
        hasToken: !!token.accessToken,
        tokenLength: token.accessToken?.length
      });

      const resp = await axios.post(uploadUrl, form, {
        headers: {
          ...form.getHeaders(),
          Authorization: token.accessToken,
          'Accept': 'application/json'
        },
        timeout: 30000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        httpsAgent: httpsAgent, // ✅ Игнорируем системный прокси
        proxy: false // ✅ Отключаем прокси
      });

      console.log('[MAX UPLOAD] Ответ сервера:', {
        status: resp.status,
        statusText: resp.statusText,
        hasData: !!resp.data
      });

      const data = resp.data;

      // MAX возвращает { file_id: "...", url: "..." }
      if (data.file_id) {
        console.log('[MAX UPLOAD] Файл загружен, file_id:', data.file_id);
        return {
          type: attachment.type,
          payload: { file_id: data.file_id }
        };
      }

      if (data.url) {
        console.log('[MAX UPLOAD] Файл загружен, url:', data.url);
        return {
          type: attachment.type,
          payload: { url: data.url }
        };
      }

      log.error('[MAX] Upload failed: no file_id or url in response', { data });
      throw new Error('Upload failed: no file_id or url');
    } catch (e) {
      console.error('[MAX] ❌ Ошибка загрузки файла:', e.message);
      if (e.code) {
        console.error('[MAX] Error code:', e.code);
      }
      if (e.response) {
        console.error('[MAX] Response status:', e.response.status);
        console.error('[MAX] Response data:', e.response.data);
        console.error('[MAX] Response headers:', e.response.headers);
      }
      if (e.request) {
        console.error('[MAX] Request:', e.request);
      }
      return null;
    }
  }

  /**
   * Отправка через MAX Messages API
   * Согласно документации: POST /messages?chat_id={chat_id}
   */
  async sendViaMessagesAPI(chatId, payload, token) {
    try {
      // ✅ ПРАВИЛЬНЫЙ ENDPOINT: POST /messages?chat_id={chat_id}
      const url = `${this.apiBase}/messages?chat_id=${encodeURIComponent(String(chatId))}`;

      const resp = await axios.post(url, payload, {
        headers: {
          Authorization: token.accessToken, // ✅ БЕЗ "Bearer"
          'Content-Type': 'application/json'
        },
        timeout: 15000
      });

      // MAX API возвращает { ok: true, result: {...} } или { ok: false, message: "..." }
      if (resp.data.ok === false && resp.data.message) {
        throw new Error(resp.data.message);
      }

      return resp.data.result || resp.data;
    } catch (e) {
      console.error('[MAX MESSAGES API ERROR]', e.response?.data || e.message);
      throw e;
    }
  }
}

module.exports = new MaxPublishService();
