import React from 'react';
import { render, screen, act } from '@testing-library/react';
import Posts from './Posts';
import { AppProvider } from '../context/AppContext';
import { MediaStoreProvider } from '../context/MediaStoreContext';
import { ToastProvider } from '../context/ToastContext';

// Mock для localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  clear: jest.fn(),
};
global.localStorage = localStorageMock;

// Mock для window.electronAPI
global.window.electronAPI = {
  converter: {
    prepare: jest.fn().mockResolvedValue({
      success: true,
      attachments: []
    })
  },
  scheduler: {
    updatePosts: jest.fn().mockResolvedValue(undefined),
    onPostReady: jest.fn().mockReturnValue(jest.fn())
  },
  dialog: {
    selectFiles: jest.fn().mockResolvedValue({
      canceled: false,
      filePaths: []
    })
  },
  mediaStore: {
    getAll: jest.fn().mockResolvedValue({
      success: true,
      media: []
    }),
    add: jest.fn().mockResolvedValue({
      success: true,
      media: { id: 'test', type: 'image', path: '/test.jpg', size: 1024, name: 'test.jpg' }
    }),
    remove: jest.fn().mockResolvedValue({ success: true })
  }
};

describe('Posts Component', () => {
  beforeEach(() => {
    localStorageMock.getItem.mockClear();
    localStorageMock.setItem.mockClear();
    localStorageMock.getItem.mockReturnValue(null);
  });

  it('renders without crashing', async () => {
    await act(async () => {
      render(
        <AppProvider>
          <MediaStoreProvider>
            <ToastProvider>
              <Posts />
            </ToastProvider>
          </MediaStoreProvider>
        </AppProvider>
      );
    });
    // Проверяем, что компонент рендерится (PostForm или TaskPanel)
    expect(document.querySelector('.posts-container')).toBeInTheDocument();
  });

  it('renders PostForm component', async () => {
    await act(async () => {
      render(
        <AppProvider>
          <MediaStoreProvider>
            <ToastProvider>
              <Posts />
            </ToastProvider>
          </MediaStoreProvider>
        </AppProvider>
      );
    });
    expect(document.querySelector('.post-form')).toBeInTheDocument();
  });

  it('renders TaskPanel component', async () => {
    await act(async () => {
      render(
        <AppProvider>
          <MediaStoreProvider>
            <ToastProvider>
              <Posts />
            </ToastProvider>
          </MediaStoreProvider>
        </AppProvider>
      );
    });
    expect(document.querySelector('.task-panel')).toBeInTheDocument();
  });
});
