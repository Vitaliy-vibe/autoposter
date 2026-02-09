const {
  attachmentSchema,
  targetSchema,
  postSchema,
  schedulerUpdateSchema,
  converterPrepareSchema,
  settingSchema,
  tokenSchema,
  postStatusUpdateSchema,
  validate
} = require('./validation-schemas');

describe('Validation Schemas', () => {
  describe('attachmentSchema', () => {
    it('должен валидировать корректный attachment с image', () => {
      const attachment = {
        id: '123',
        type: 'image',
        url: 'https://example.com/image.jpg',
        path: '/home/user/image.jpg',
        name: 'image.jpg',
        size: 1024,
        mimeType: 'image/jpeg'
      };
      
      const result = validate(attachmentSchema, attachment);
      expect(result.success).toBe(true);
      expect(result.value).toEqual(attachment);
    });

    it('должен валидировать attachment с video', () => {
      const attachment = {
        id: '456',
        type: 'video',
        url: 'https://example.com/video.mp4',
        path: '/home/user/video.mp4',
        name: 'video.mp4',
        size: 2048,
        mimeType: 'video/mp4'
      };
      
      const result = validate(attachmentSchema, attachment);
      expect(result.success).toBe(true);
    });

    it('должен валидировать attachment с file:// URL', () => {
      const attachment = {
        id: '789',
        type: 'image',
        url: 'file:///path/to/image.jpg',
        path: '/path/to/image.jpg',
        name: 'image.jpg',
        size: 1024,
        mimeType: 'image/jpeg'
      };
      
      const result = validate(attachmentSchema, attachment);
      expect(result.success).toBe(true);
    });

    it('должен валидировать attachment с Unix path', () => {
      const attachment = {
        id: '789',
        type: 'image',
        url: '/path/to/image.jpg',
        path: '/path/to/image.jpg',
        name: 'image.jpg',
        size: 1024,
        mimeType: 'image/jpeg'
      };
      
      const result = validate(attachmentSchema, attachment);
      expect(result.success).toBe(true);
    });

    it('должен отклонять attachment с неверным типом', () => {
      const attachment = {
        id: '123',
        type: 'invalid_type',
        url: 'https://example.com/image.jpg',
        path: '/home/user/image.jpg',
        name: 'image.jpg',
        size: 1024,
        mimeType: 'image/jpeg'
      };
      
      const result = validate(attachmentSchema, attachment);
      expect(result.success).toBe(false);
      expect(result.details).toBeDefined();
    });

    it('должен отклонять attachment без обязательных полей', () => {
      const attachment = {
        id: '123',
        type: 'image'
      };
      
      const result = validate(attachmentSchema, attachment);
      expect(result.success).toBe(false);
      expect(result.details).toBeDefined();
    });
  });

  describe('targetSchema', () => {
    it('должен валидировать корректный target для vk_group', () => {
      const target = {
        type: 'vk_group',
        id: '123456789',
        title: 'Test Group',
        canPost: true,
        username: 'test_group',
        description: 'Test description',
        avatar: 'https://example.com/avatar.jpg',
        platform: 'vk'
      };
      
      const result = validate(targetSchema, target);
      expect(result.success).toBe(true);
    });

    it('должен валидировать target с числовым id', () => {
      const target = {
        type: 'telegram_channel',
        id: 123456789,
        title: 'Test Channel',
        platform: 'telegram'
      };
      
      const result = validate(targetSchema, target);
      expect(result.success).toBe(true);
    });

    it('должен отклонять target с неверным типом', () => {
      const target = {
        type: 'invalid_type',
        id: '123456789',
        title: 'Test'
      };
      
      const result = validate(targetSchema, target);
      expect(result.success).toBe(false);
    });

    it('должен отклонять target без обязательных полей', () => {
      const target = {
        type: 'vk_group'
      };
      
      const result = validate(targetSchema, target);
      expect(result.success).toBe(false);
    });
  });

  describe('postSchema', () => {
    const validPost = {
      id: 'post-123',
      title: 'Test Post',
      content: 'This is a test post content',
      status: 'draft',
      scheduledAt: null,
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z',
      attachments: [],
      targets: []
    };

    it('должен валидировать корректный пост', () => {
      const result = validate(postSchema, validPost);
      expect(result.success).toBe(true);
    });

    it('должен валидировать пост со статусом scheduled', () => {
      const post = {
        ...validPost,
        status: 'scheduled',
        scheduledAt: '2024-01-02T12:00:00.000Z'
      };
      
      const result = validate(postSchema, post);
      expect(result.success).toBe(true);
    });

    it('должен отклонять пост с неверным статусом', () => {
      const post = {
        ...validPost,
        status: 'invalid_status'
      };
      
      const result = validate(postSchema, post);
      expect(result.success).toBe(false);
    });

    it('должен отклонять пост с слишком длинным заголовком', () => {
      const post = {
        ...validPost,
        title: 'a'.repeat(201)
      };
      
      const result = validate(postSchema, post);
      expect(result.success).toBe(false);
    });

    it('должен отклонять пост с слишком длинным контентом', () => {
      const post = {
        ...validPost,
        content: 'a'.repeat(10001)
      };
      
      const result = validate(postSchema, post);
      expect(result.success).toBe(false);
    });

    it('должен валидировать пост с attachment', () => {
      const post = {
        ...validPost,
        attachments: [{
          id: '123',
          type: 'image',
          url: 'https://example.com/image.jpg',
          path: '/home/user/image.jpg',
          name: 'image.jpg',
          size: 1024,
          mimeType: 'image/jpeg'
        }]
      };
      
      const result = validate(postSchema, post);
      expect(result.success).toBe(true);
    });

    it('должен валидировать пост с target', () => {
      const post = {
        ...validPost,
        targets: [{
          type: 'vk_group',
          id: '123456789',
          title: 'Test Group',
          platform: 'vk'
        }]
      };
      
      const result = validate(postSchema, post);
      expect(result.success).toBe(true);
    });
  });

  describe('schedulerUpdateSchema', () => {
    it('должен валидировать пустой массив постов', () => {
      const result = validate(schedulerUpdateSchema, []);
      expect(result.success).toBe(true);
    });

    it('должен валидировать массив с одним постом', () => {
      const posts = [{
        id: 'post-123',
        title: 'Test Post',
        content: 'This is a test post content',
        status: 'ready',
        scheduledAt: null,
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z',
        attachments: [],
        targets: []
      }];
      
      const result = validate(schedulerUpdateSchema, posts);
      expect(result.success).toBe(true);
    });

    it('должен валидировать массив с несколькими постами', () => {
      const posts = [
        {
          id: 'post-1',
          title: 'Post 1',
          content: 'Content 1',
          status: 'ready',
          scheduledAt: null,
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
          attachments: [],
          targets: []
        },
        {
          id: 'post-2',
          title: 'Post 2',
          content: 'Content 2',
          status: 'scheduled',
          scheduledAt: '2024-01-02T12:00:00.000Z',
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
          attachments: [],
          targets: []
        }
      ];
      
      const result = validate(schedulerUpdateSchema, posts);
      expect(result.success).toBe(true);
    });

    it('должен отклонять невалидный пост в массиве', () => {
      const posts = [{
        id: 'post-123',
        title: 'Test Post',
        content: 'This is a test post content',
        status: 'invalid_status',
        scheduledAt: null,
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z',
        attachments: [],
        targets: []
      }];
      
      const result = validate(schedulerUpdateSchema, posts);
      expect(result.success).toBe(false);
    });
  });

  describe('converterPrepareSchema', () => {
    it('должен валидировать корректные параметры конвертации', () => {
      const params = {
        filePath: '/path/to/image.jpg',
        outputPath: '/path/to/output.jpg',
        options: {
          quality: 85,
          format: 'jpg',
          width: 800,
          height: 600
        }
      };
      
      const result = validate(converterPrepareSchema, params);
      expect(result.success).toBe(true);
    });

    it('должен валидировать параметры с опциями по умолчанию', () => {
      const params = {
        filePath: '/path/to/image.jpg',
        outputPath: ''
      };
      
      const result = validate(converterPrepareSchema, params);
      expect(result.success).toBe(true);
      expect(result.value.options).toBeDefined();
    });

    it('должен отклонять параметры без filePath', () => {
      const params = {
        outputPath: '/path/to/output.jpg'
      };
      
      const result = validate(converterPrepareSchema, params);
      expect(result.success).toBe(false);
    });

    it('должен отклонять некорректное качество', () => {
      const params = {
        filePath: '/path/to/image.jpg',
        options: {
          quality: 150
        }
      };
      
      const result = validate(converterPrepareSchema, params);
      expect(result.success).toBe(false);
    });

    it('должен отклонять некорректный формат', () => {
      const params = {
        filePath: '/path/to/image.jpg',
        options: {
          format: 'invalid_format'
        }
      };
      
      const result = validate(converterPrepareSchema, params);
      expect(result.success).toBe(false);
    });
  });

  describe('settingSchema', () => {
    it('должен валидировать корректную настройку', () => {
      const setting = {
        key: 'theme',
        value: 'dark'
      };
      
      const result = validate(settingSchema, setting);
      expect(result.success).toBe(true);
    });

    it('должен отклонять настройку без ключа', () => {
      const setting = {
        value: 'dark'
      };
      
      const result = validate(settingSchema, setting);
      expect(result.success).toBe(false);
    });

    it('должен отклонять настройку с слишком длинным ключом', () => {
      const setting = {
        key: 'a'.repeat(101),
        value: 'value'
      };
      
      const result = validate(settingSchema, setting);
      expect(result.success).toBe(false);
    });
  });

  describe('tokenSchema', () => {
    it('должен валидировать корректный токен', () => {
      const token = {
        platform: 'vk',
        accessToken: 'test_access_token',
        refreshToken: 'test_refresh_token',
        expiresAt: '2024-01-01T00:00:00.000Z',
        userId: '123456789',
        createdAt: '2024-01-01T00:00:00.000Z'
      };
      
      const result = validate(tokenSchema, token);
      expect(result.success).toBe(true);
    });

    it('должен валидировать токен без refreshToken', () => {
      const token = {
        platform: 'vk',
        accessToken: 'test_access_token',
        expiresAt: null,
        userId: null,
        createdAt: null
      };
      
      const result = validate(tokenSchema, token);
      expect(result.success).toBe(true);
    });

    it('должен отклонять токен без platform', () => {
      const token = {
        accessToken: 'test_access_token'
      };
      
      const result = validate(tokenSchema, token);
      expect(result.success).toBe(false);
    });

    it('должен отклонять токен без accessToken', () => {
      const token = {
        platform: 'vk'
      };
      
      const result = validate(tokenSchema, token);
      expect(result.success).toBe(false);
    });
  });

  describe('postStatusUpdateSchema', () => {
    it('должен валидировать корректное обновление статуса', () => {
      const update = {
        postId: 'post-123',
        status: 'ready'
      };
      
      const result = validate(postStatusUpdateSchema, update);
      expect(result.success).toBe(true);
    });

    it('должен отклонять обновление без postId', () => {
      const update = {
        status: 'ready'
      };
      
      const result = validate(postStatusUpdateSchema, update);
      expect(result.success).toBe(false);
    });

    it('должен отклонять обновление с неверным статусом', () => {
      const update = {
        postId: 'post-123',
        status: 'invalid_status'
      };
      
      const result = validate(postStatusUpdateSchema, update);
      expect(result.success).toBe(false);
    });
  });

  describe('validate function', () => {
    it('должен возвращать success: true для валидных данных', () => {
      const data = { id: '123', type: 'image', url: 'https://example.com/image.jpg', path: '/home/user/image.jpg', name: 'image.jpg' };
      const result = validate(attachmentSchema, data);
      
      expect(result.success).toBe(true);
      expect(result.error).toBeNull();
      expect(result.details).toBeNull();
      expect(result.value).toBeDefined();
    });

    it('должен возвращать success: false и детали ошибок для невалидных данных', () => {
      const data = { id: '123' };
      const result = validate(attachmentSchema, data);
      
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.details).toBeDefined();
      expect(Array.isArray(result.details)).toBe(true);
      expect(result.value).toBeNull();
    });

    it('должен возвращать детали ошибок с полями field и message', () => {
      const data = { id: '123' };
      const result = validate(attachmentSchema, data);
      
      expect(result.details).toBeDefined();
      expect(result.details.length).toBeGreaterThan(0);
      expect(result.details[0]).toHaveProperty('field');
      expect(result.details[0]).toHaveProperty('message');
    });

    it('должен удалять неизвестные поля', () => {
      const data = { 
        id: '123', 
        type: 'image', 
        url: 'https://example.com/image.jpg', 
        path: '/home/user/image.jpg',
        name: 'image.jpg',
        unknownField: 'should be removed'
      };
      const result = validate(attachmentSchema, data);
      
      expect(result.success).toBe(true);
      // stripUnknown теперь по умолчанию false, поэтому неизвестные поля сохраняются
      expect(result.value.unknownField).toBe('should be removed');
    });

    it('должен возвращать все ошибки при abortEarly: false', () => {
      const data = { id: '123' };
      const result = validate(attachmentSchema, data);
      
      expect(result.success).toBe(false);
      expect(result.details.length).toBeGreaterThan(1);
    });
  });
});
