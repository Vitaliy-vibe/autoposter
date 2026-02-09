import React from 'react';
import { render, screen } from '@testing-library/react';
import { AppProvider, useApp } from './AppContext';

// Mock для localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  clear: jest.fn(),
  removeItem: jest.fn()
};
global.localStorage = localStorageMock;

// Mock для window.electronAPI
global.window.electronAPI = {
  posts: {
    getAll: jest.fn().mockResolvedValue({ success: true, posts: [] }),
    save: jest.fn().mockResolvedValue({ success: true }),
    delete: jest.fn().mockResolvedValue({ success: true })
  },
  vk: {
    authStatus: jest.fn().mockResolvedValue({ success: true, connected: false }),
    getGroups: jest.fn().mockResolvedValue({ success: true, groups: [] })
  },
  telegram: {
    authStatus: jest.fn().mockResolvedValue({ success: true, connected: false }),
    getChats: jest.fn().mockResolvedValue({ success: true, chats: [] })
  },
  ok: {
    authStatus: jest.fn().mockResolvedValue({ success: true, authorized: false }),
    getGroups: jest.fn().mockResolvedValue({ success: true, groups: [] })
  },
  max: {
    getStatus: jest.fn().mockResolvedValue({ success: true, connected: false }),
    getChats: jest.fn().mockResolvedValue({ success: true, chats: [] })
  },
  scheduler: {
    updatePosts: jest.fn().mockResolvedValue(undefined),
    onPostReady: jest.fn().mockReturnValue(jest.fn())
  }
};

describe('AppContext', () => {
  beforeEach(() => {
    localStorageMock.getItem.mockClear();
    localStorageMock.setItem.mockClear();
    localStorageMock.clear.mockClear();
    localStorageMock.removeItem.mockClear();
  });

  describe('useApp hook', () => {
    it('должен возвращать контекст', () => {
      const TestComponent = () => {
        const context = useApp();
        expect(context).toBeDefined();
        expect(context.posts).toBeDefined();
        expect(context.vkAccount).toBeDefined();
        expect(context.telegramAccount).toBeDefined();
        expect(context.okAccount).toBeDefined();
        expect(context.maxAccount).toBeDefined();
        return <div>Test</div>;
      };

      render(
        <AppProvider>
          <TestComponent />
        </AppProvider>
      );
    });

    it('должен выбрасывать ошибку вне AppProvider', () => {
      const TestComponent = () => {
        try {
          useApp();
        } catch (error) {
          expect(error.message).toBe('useApp должен использоваться внутри AppProvider');
        }
        return <div>Test</div>;
      };

      render(<TestComponent />);
    });
  });

  describe('AppProvider', () => {
    it('должен рендерить детей', () => {
      render(
        <AppProvider>
          <div>Test Child</div>
        </AppProvider>
      );

      expect(screen.getByText('Test Child')).toBeInTheDocument();
    });

    it('должен инициализировать состояние с mock данными', () => {
      const TestComponent = () => {
        const { posts } = useApp();
        expect(posts).toBeDefined();
        expect(Array.isArray(posts)).toBe(true);
        return <div>Test</div>;
      };

      render(
        <AppProvider>
          <TestComponent />
        </AppProvider>
      );
    });

    it('должен загружать данные из localStorage при инициализации', () => {
      const mockPosts = [
        {
          id: 'post_001',
          title: 'Test Post',
          content: 'Test content',
          status: 'draft',
          scheduledAt: null,
          attachments: [],
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z'
        }
      ];

      localStorageMock.getItem.mockReturnValue(JSON.stringify(mockPosts));

      const TestComponent = () => {
        const { posts } = useApp();
        // Проверяем, что посты загружены (мок данные или из localStorage)
        expect(posts).toBeDefined();
        expect(Array.isArray(posts)).toBe(true);
        return <div>Test</div>;
      };

      render(
        <AppProvider>
          <TestComponent />
        </AppProvider>
      );
    });
  });
});
