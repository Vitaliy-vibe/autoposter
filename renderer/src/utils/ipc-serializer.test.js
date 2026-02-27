import { serializePostForIPC } from './ipc-serializer';

const makePost = (overrides = {}) => ({
  id: 'post-001',
  title: 'Test Post',
  content: 'Hello world',
  status: 'draft',
  scheduledAt: null,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  attachments: [],
  targets: [],
  ...overrides
});

describe('serializePostForIPC', () => {
  describe('базовая сериализация', () => {
    it('сериализует минимальный пост', () => {
      const result = serializePostForIPC(makePost());
      expect(result.id).toBe('post-001');
      expect(result.title).toBe('Test Post');
      expect(result.content).toBe('Hello world');
      expect(result.status).toBe('draft');
      expect(result.attachments).toEqual([]);
      expect(result.targets).toEqual([]);
    });

    it('выбрасывает ошибку если пост не передан', () => {
      expect(() => serializePostForIPC(null)).toThrow('Post object is required');
      expect(() => serializePostForIPC(undefined)).toThrow('Post object is required');
    });

    it('результат можно сериализовать через JSON', () => {
      const result = serializePostForIPC(makePost());
      expect(() => JSON.stringify(result)).not.toThrow();
    });

    it('все поля результата являются примитивами или простыми массивами', () => {
      const result = serializePostForIPC(makePost());
      expect(typeof result.id).toBe('string');
      expect(typeof result.title).toBe('string');
      expect(typeof result.content).toBe('string');
      expect(typeof result.status).toBe('string');
      expect(Array.isArray(result.attachments)).toBe(true);
      expect(Array.isArray(result.targets)).toBe(true);
    });

    it('преобразует scheduledAt в число или null', () => {
      const withDate = makePost({ scheduledAt: '2024-06-01T12:00:00.000Z' });
      const result = serializePostForIPC(withDate);
      expect(typeof result.scheduledAt).toBe('number');

      const withNull = makePost({ scheduledAt: null });
      expect(serializePostForIPC(withNull).scheduledAt).toBeNull();
    });
  });

  describe('сериализация attachments', () => {
    it('сериализует image attachment', () => {
      const post = makePost({
        attachments: [{
          id: 'att-1',
          type: 'image',
          name: 'photo.jpg',
          path: '/home/user/photo.jpg',
          url: 'file:///home/user/photo.jpg',
          size: 1024,
          mimeType: 'image/jpeg',
          warnings: [],
          prepared: false,
          prepareStatus: 'idle'
        }]
      });
      const result = serializePostForIPC(post);
      expect(result.attachments).toHaveLength(1);
      const att = result.attachments[0];
      expect(att.id).toBe('att-1');
      expect(att.type).toBe('image');
      expect(att.path).toBe('/home/user/photo.jpg');
      expect(typeof att.size).toBe('number');
    });

    it('сериализует video attachment с duration', () => {
      const post = makePost({
        attachments: [{
          id: 'att-2',
          type: 'video',
          name: 'clip.mp4',
          path: '/home/user/clip.mp4',
          url: 'file:///home/user/clip.mp4',
          size: 5120,
          duration: 30,
          mimeType: 'video/mp4',
          warnings: [],
          prepared: false,
          prepareStatus: 'idle'
        }]
      });
      const result = serializePostForIPC(post);
      const att = result.attachments[0];
      expect(att.type).toBe('video');
      expect(att.duration).toBe(30);
    });

    it('обрабатывает attachment с null полями', () => {
      const post = makePost({
        attachments: [{
          id: 'att-3',
          type: 'image',
          name: 'photo.jpg',
          path: '/tmp/photo.jpg',
          size: 0,
          width: null,
          height: null,
          duration: null,
          mimeType: ''
        }]
      });
      const result = serializePostForIPC(post);
      const att = result.attachments[0];
      expect(att.width).toBeNull();
      expect(att.height).toBeNull();
      expect(att.duration).toBeNull();
    });
  });

  describe('сериализация targets — VK', () => {
    it('сериализует vk_user target', () => {
      const post = makePost({
        targets: [{
          id: 'vk_user_123',
          type: 'vk_user',
          platform: 'vk',
          provider: 'vk',
          name: 'Иван Иванов',
          ownerId: 123,
          active: true
        }]
      });
      const result = serializePostForIPC(post);
      const t = result.targets[0];
      expect(t.platform).toBe('vk');
      expect(t.type).toBe('vk_user');
      expect(typeof t.ownerId).toBe('number');
      expect(t.ownerId).toBe(123);
      expect(t.targetId).toBeNull();
      expect(t.chatId).toBeNull();
    });

    it('сериализует vk_group target с отрицательным ownerId', () => {
      const post = makePost({
        targets: [{
          id: 'vk_group_456',
          type: 'vk_group',
          platform: 'vk',
          provider: 'vk',
          name: 'Моя группа',
          ownerId: -456,
          active: true
        }]
      });
      const result = serializePostForIPC(post);
      const t = result.targets[0];
      expect(t.ownerId).toBe(-456);
    });
  });

  describe('сериализация targets — Telegram', () => {
    it('сериализует telegram_channel target', () => {
      const post = makePost({
        targets: [{
          id: 'tg_telegram_channel_-1001234',
          type: 'telegram_channel',
          platform: 'telegram',
          provider: 'telegram',
          name: 'Мой канал',
          targetId: -1001234,
          chatId: -1001234,
          active: true
        }]
      });
      const result = serializePostForIPC(post);
      const t = result.targets[0];
      expect(t.platform).toBe('telegram');
      expect(t.type).toBe('telegram_channel');
      expect(typeof t.chatId).toBe('number');
      expect(t.chatId).toBe(-1001234);
    });

    it('сериализует telegram_chat target', () => {
      const post = makePost({
        targets: [{
          id: 'tg_telegram_chat_-100999',
          type: 'telegram_chat',
          platform: 'telegram',
          provider: 'telegram',
          name: 'Группа',
          targetId: -100999,
          chatId: -100999,
          active: true
        }]
      });
      const result = serializePostForIPC(post);
      expect(result.targets[0].type).toBe('telegram_chat');
    });

    it('обрабатывает chatId как строку и конвертирует в число', () => {
      const post = makePost({
        targets: [{
          id: 'tg_1',
          type: 'telegram_channel',
          platform: 'telegram',
          provider: 'telegram',
          name: 'Ch',
          chatId: '-1001234567',
          active: true
        }]
      });
      const result = serializePostForIPC(post);
      expect(typeof result.targets[0].chatId).toBe('number');
      expect(result.targets[0].chatId).toBe(-1001234567);
    });
  });

  describe('сериализация targets — MAX', () => {
    it('сериализует max_chat target с chatId как строкой', () => {
      const post = makePost({
        targets: [{
          id: 'max_chat_789',
          type: 'max_chat',
          platform: 'max',
          provider: 'max',
          name: 'MAX чат',
          chatId: '789',
          active: true
        }]
      });
      const result = serializePostForIPC(post);
      const t = result.targets[0];
      expect(t.platform).toBe('max');
      expect(typeof t.chatId).toBe('string');
      expect(t.chatId).toBe('789');
    });

    it('сериализует max_bot target через externalId', () => {
      const post = makePost({
        targets: [{
          id: 'max_bot_42',
          type: 'max_bot',
          platform: 'max',
          provider: 'max',
          name: 'Бот',
          externalId: '42',
          active: true
        }]
      });
      const result = serializePostForIPC(post);
      const t = result.targets[0];
      expect(typeof t.chatId).toBe('string');
      expect(typeof t.externalId).toBe('string');
    });
  });

  describe('сериализация targets — OK', () => {
    it('сериализует ok_group target с targetId как строкой', () => {
      const post = makePost({
        targets: [{
          id: 'ok_group_321',
          type: 'ok_group',
          platform: 'ok',
          provider: 'ok',
          name: 'OK Группа',
          targetId: '321',
          active: true
        }]
      });
      const result = serializePostForIPC(post);
      const t = result.targets[0];
      expect(t.platform).toBe('ok');
      expect(typeof t.targetId).toBe('string');
      expect(t.targetId).toBe('321');
    });
  });

  describe('canPost нормализация', () => {
    it('использует canPost если задан', () => {
      const post = makePost({
        targets: [{
          id: 't1', type: 'vk_group', platform: 'vk',
          provider: 'vk', canPost: false, active: true
        }]
      });
      expect(serializePostForIPC(post).targets[0].canPost).toBe(false);
    });

    it('fallback на active если canPost не задан', () => {
      const post = makePost({
        targets: [{
          id: 't1', type: 'vk_group', platform: 'vk',
          provider: 'vk', active: true
        }]
      });
      expect(serializePostForIPC(post).targets[0].canPost).toBe(true);
    });
  });
});
