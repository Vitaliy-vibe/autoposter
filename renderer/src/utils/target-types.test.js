import { TARGET_TYPES, ALL_TARGET_TYPES, PLATFORM_TARGET_TYPES } from './target-types';

describe('target-types', () => {
  describe('TARGET_TYPES', () => {
    it('содержит все VK типы', () => {
      expect(TARGET_TYPES.VK_USER).toBe('vk_user');
      expect(TARGET_TYPES.VK_GROUP).toBe('vk_group');
    });

    it('содержит правильные Telegram типы (совпадают с main process)', () => {
      expect(TARGET_TYPES.TELEGRAM_CHANNEL).toBe('telegram_channel');
      expect(TARGET_TYPES.TELEGRAM_CHAT).toBe('telegram_chat');
    });

    it('НЕ содержит устаревших типов tg_channel / tg_group', () => {
      const values = Object.values(TARGET_TYPES);
      expect(values).not.toContain('tg_channel');
      expect(values).not.toContain('tg_group');
    });

    it('содержит все OK типы', () => {
      expect(TARGET_TYPES.OK_USER).toBe('ok_user');
      expect(TARGET_TYPES.OK_GROUP).toBe('ok_group');
    });

    it('содержит все MAX типы', () => {
      expect(TARGET_TYPES.MAX_BOT).toBe('max_bot');
      expect(TARGET_TYPES.MAX_CHAT).toBe('max_chat');
      expect(TARGET_TYPES.MAX_GROUP).toBe('max_group');
    });
  });

  describe('ALL_TARGET_TYPES', () => {
    it('является массивом всех значений TARGET_TYPES', () => {
      expect(Array.isArray(ALL_TARGET_TYPES)).toBe(true);
      expect(ALL_TARGET_TYPES.length).toBe(Object.values(TARGET_TYPES).length);
    });

    it('содержит все типы из TARGET_TYPES', () => {
      Object.values(TARGET_TYPES).forEach(type => {
        expect(ALL_TARGET_TYPES).toContain(type);
      });
    });

    it('не содержит дублей', () => {
      const unique = new Set(ALL_TARGET_TYPES);
      expect(unique.size).toBe(ALL_TARGET_TYPES.length);
    });
  });

  describe('PLATFORM_TARGET_TYPES', () => {
    it('охватывает все четыре платформы', () => {
      expect(PLATFORM_TARGET_TYPES).toHaveProperty('vk');
      expect(PLATFORM_TARGET_TYPES).toHaveProperty('telegram');
      expect(PLATFORM_TARGET_TYPES).toHaveProperty('ok');
      expect(PLATFORM_TARGET_TYPES).toHaveProperty('max');
    });

    it('все типы платформ присутствуют в ALL_TARGET_TYPES', () => {
      Object.values(PLATFORM_TARGET_TYPES).flat().forEach(type => {
        expect(ALL_TARGET_TYPES).toContain(type);
      });
    });

    it('сумма типов по платформам равна ALL_TARGET_TYPES', () => {
      const total = Object.values(PLATFORM_TARGET_TYPES).reduce(
        (sum, arr) => sum + arr.length, 0
      );
      expect(total).toBe(ALL_TARGET_TYPES.length);
    });

    it('telegram использует telegram_channel и telegram_chat (не tg_*)', () => {
      expect(PLATFORM_TARGET_TYPES.telegram).toContain('telegram_channel');
      expect(PLATFORM_TARGET_TYPES.telegram).toContain('telegram_chat');
      expect(PLATFORM_TARGET_TYPES.telegram).not.toContain('tg_channel');
      expect(PLATFORM_TARGET_TYPES.telegram).not.toContain('tg_group');
    });
  });
});
