/**
 * VK Mini App - OK Auth Bridge
 * Frontend логика для авторизации в Одноклассниках
 * Интеграция с VK Bridge для прохождения модерации
 */

class OKAuthApp {
  constructor() {
    this.screens = {
      loading: document.getElementById('loading-screen'),
      auth: document.getElementById('auth-screen'),
      success: document.getElementById('success-screen'),
      error: document.getElementById('error-screen')
    };

    this.buttons = {
      auth: document.getElementById('auth-button'),
      retry: document.getElementById('retry-button')
    };

    this.errorMessage = document.getElementById('error-message');
    this.authWindow = null;
    this.isVKBridgeAvailable = false;
    this.launchParams = null;
    this.clientVersion = null;
    this.appConfig = null;

    // Инициализируем VK Bridge СИНХРОННО (обязательно для модерации)
    this.initVKBridgeSync();

    // Инициализируем приложение
    this.init();
  }

  /**
   * Синхронная инициализация VK Bridge
   * Должна быть вызвана как можно скорее после загрузки страницы
   * Обязательно для прохождения модерации VK Mini Apps
   */
  initVKBridgeSync() {
    try {
      // Проверяем доступность VK Bridge
      if (typeof vkBridge !== 'undefined' && vkBridge) {
        this.isVKBridgeAvailable = true;
        console.log('[VK Bridge] Доступен');

        // Отправляем событие инициализации СИНХРОННО (обязательно для модерации)
        // Не используем await, чтобы событие было отправлено как можно скорее
        vkBridge.send('VKWebAppInit')
          .then((data) => {
            console.log('[VK Bridge] VKWebAppInit отправлен успешно:', data);
          })
          .catch((error) => {
            console.error('[VK Bridge] Ошибка отправки VKWebAppInit:', error);
            // Не отключаем VK Bridge при ошибке инициализации
          });

        // Подписываемся на события VK Bridge
        this.subscribeToVKBridgeEvents();

      } else {
        console.log('[VK Bridge] Недоступен, работаем в обычном режиме');
      }
    } catch (error) {
      console.error('[VK Bridge] Критическая ошибка инициализации:', error);
      this.isVKBridgeAvailable = false;
    }
  }

  /**
   * Подписка на события VK Bridge
   */
  subscribeToVKBridgeEvents() {
    if (!this.isVKBridgeAvailable) return;

    try {
      // Подписываемся на событие изменения конфигурации
      vkBridge.subscribe((e) => {
        console.log('[VK Bridge] Событие получено:', e.detail);

        switch (e.detail.type) {
          case 'VKWebAppViewHide':
            console.log('[VK Bridge] Окно скрыто');
            break;
          case 'VKWebAppViewRestore':
            console.log('[VK Bridge] Окно восстановлено');
            this.handleViewRestore();
            break;
          case 'VKWebAppConfigChanged':
            console.log('[VK Bridge] Конфигурация изменена:', e.detail.data);
            this.appConfig = e.detail.data;
            this.applyConfig();
            break;
        }
      });

      console.log('[VK Bridge] Подписка на события выполнена');
    } catch (error) {
      console.error('[VK Bridge] Ошибка подписки на события:', error);
    }
  }

  /**
   * Получение параметров запуска приложения
   */
  async getLaunchParams() {
    if (!this.isVKBridgeAvailable) return null;

    try {
      const data = await vkBridge.send('VKWebAppGetLaunchParams');
      console.log('[VK Bridge] Параметры запуска получены:', data);
      this.launchParams = data;
      return data;
    } catch (error) {
      console.error('[VK Bridge] Ошибка получения параметров запуска:', error);
      return null;
    }
  }

  /**
   * Получение версии клиента VK
   */
  async getClientVersion() {
    if (!this.isVKBridgeAvailable) return null;

    try {
      const data = await vkBridge.send('VKWebAppGetClientVersion');
      console.log('[VK Bridge] Версия клиента:', data);
      this.clientVersion = data;
      return data;
    } catch (error) {
      console.error('[VK Bridge] Ошибка получения версии клиента:', error);
      return null;
    }
  }

  /**
   * Получение конфигурации приложения
   */
  async getAppConfig() {
    if (!this.isVKBridgeAvailable) return null;

    try {
      const data = await vkBridge.send('VKWebAppGetConfig');
      console.log('[VK Bridge] Конфигурация получена:', data);
      this.appConfig = data;
      return data;
    } catch (error) {
      console.error('[VK Bridge] Ошибка получения конфигурации:', error);
      return null;
    }
  }

  /**
   * Изменение размера окна приложения
   */
  async resizeWindow(params) {
    if (!this.isVKBridgeAvailable) return false;

    try {
      const data = await vkBridge.send('VKWebAppResizeWindow', params);
      console.log('[VK Bridge] Размер окна изменен:', data);
      return true;
    } catch (error) {
      console.error('[VK Bridge] Ошибка изменения размера окна:', error);
      return false;
    }
  }

  /**
   * Настройки вида приложения
   */
  async setViewSettings(params) {
    if (!this.isVKBridgeAvailable) return false;

    try {
      const data = await vkBridge.send('VKWebAppSetViewSettings', params);
      console.log('[VK Bridge] Настройки вида применены:', data);
      return true;
    } catch (error) {
      console.error('[VK Bridge] Ошибка настройки вида:', error);
      return false;
    }
  }

  /**
   * Применение конфигурации
   */
  applyConfig() {
    if (!this.appConfig) return;

    // Применяем тему из конфигурации
    if (this.appConfig.scheme) {
      document.documentElement.setAttribute('scheme', this.appConfig.scheme);
      console.log('[VK Bridge] Тема применена:', this.appConfig.scheme);
    }

    // Применяем тип аппаратной платформы
    if (this.appConfig.app_type) {
      document.body.setAttribute('data-app-type', this.appConfig.app_type);
    }
  }

  /**
   * Обработка восстановления окна
   */
  handleViewRestore() {
    // Перерисовываем текущий экран при восстановлении
    const currentScreen = document.querySelector('.screen:not(.hidden)');
    if (currentScreen) {
      console.log('[VK Bridge] Перерисовка экрана:', currentScreen.id);
    }
  }

  init() {
    // Асинхронно получаем данные от VK Bridge
    this.loadVKBridgeData();

    // Проверяем URL на наличие параметров (callback от OAuth)
    this.checkCallback();

    // Привязываем обработчики событий
    this.buttons.auth.addEventListener('click', () => this.startAuth());
    this.buttons.retry.addEventListener('click', () => this.showScreen('auth'));

    // Если нет параметров, показываем экран авторизации
    if (!this.hasCallbackParams()) {
      this.showScreen('auth');
    }
  }

  /**
   * Асинхронная загрузка данных от VK Bridge
   */
  async loadVKBridgeData() {
    if (!this.isVKBridgeAvailable) return;

    try {
      // Получаем параметры запуска
      await this.getLaunchParams();

      // Получаем версию клиента
      await this.getClientVersion();

      // Получаем конфигурацию
      await this.getAppConfig();

      // Применяем конфигурацию
      this.applyConfig();

      // Настраиваем вид приложения
      await this.setViewSettings({
        status_bar_style: 'light',
        action_bar_style: 'light'
      });

      // Изменяем размер окна под контент
      await this.adjustWindowSize();

    } catch (error) {
      console.error('[VK Bridge] Ошибка загрузки данных:', error);
    }
  }

  /**
   * Автоматическое изменение размера окна под контент
   */
  async adjustWindowSize() {
    if (!this.isVKBridgeAvailable) return;

    try {
      const height = document.body.scrollHeight;
      await this.resizeWindow({ height });
      console.log('[VK Bridge] Размер окна настроен:', height);
    } catch (error) {
      console.error('[VK Bridge] Ошибка настройки размера окна:', error);
    }
  }

  hasCallbackParams() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.has('success') || urlParams.has('error');
  }

  checkCallback() {
    const urlParams = new URLSearchParams(window.location.search);
    const success = urlParams.get('success');
    const error = urlParams.get('error');
    const payload = urlParams.get('payload');

    if (success === 'true' && payload) {
      try {
        const result = JSON.parse(decodeURIComponent(payload));
        this.handleAuthSuccess(result);
      } catch (e) {
        const errorCode = 'internal_error';
        const errorMessage = 'Ошибка обработки данных';
        this.showError(errorMessage, errorCode);
      }
    } else if (error) {
      const errorCode = this.getErrorCode(error);
      const errorMessage = this.getErrorMessage(error);
      this.showError(errorMessage, errorCode);
    }
  }

  async startAuth() {
    try {
      this.setButtonLoading(true);

      // Запрашиваем URL авторизации у backend
      const response = await fetch('/api/auth/ok/url');
      const data = await response.json();

      if (!data.success) {
        throw new Error('Не удалось получить URL авторизации');
      }

      // Открываем окно авторизации OK
      this.openAuthWindow(data.authUrl);

    } catch (error) {
      console.error('Auth start error:', error);
      const errorCode = 'internal_error';
      const errorMessage = 'Не удалось начать авторизацию';
      this.showError(errorMessage, errorCode);
    } finally {
      this.setButtonLoading(false);
    }
  }

  openAuthWindow(authUrl) {
    // Если VK Bridge доступен, используем VKWebAppOpenExternalURL
    if (this.isVKBridgeAvailable) {
      try {
        vkBridge.send('VKWebAppOpenExternalURL', { url: authUrl })
          .then((data) => {
            console.log('[VK Bridge] Внешний URL открыт:', data);
          })
          .catch((error) => {
            console.error('[VK Bridge] Ошибка открытия внешнего URL:', error);
            // Fallback на обычный способ
            this.openAuthWindowFallback(authUrl);
          });
      } catch (error) {
        console.error('[VK Bridge] Критическая ошибка:', error);
        this.openAuthWindowFallback(authUrl);
      }
    } else {
      // Fallback на обычный способ
      this.openAuthWindowFallback(authUrl);
    }
  }

  openAuthWindowFallback(authUrl) {
    // Открываем окно авторизации
    this.authWindow = window.open(
      authUrl,
      'ok-auth',
      'width=600,height=700,left=100,top=100'
    );

    if (!this.authWindow) {
      const errorCode = 'access_denied';
      const errorMessage = 'Не удалось открыть окно авторизации. Проверьте блокировку всплывающих окон.';
      this.showError(errorMessage, errorCode);
      return;
    }

    // Показываем экран загрузки
    this.showScreen('loading');

    // Проверяем состояние окна каждые 500ms
    const checkInterval = setInterval(() => {
      if (this.authWindow.closed) {
        clearInterval(checkInterval);
        // Окно закрыто, но callback не сработал
        // Возможно, пользователь закрыл окно
        this.showScreen('auth');
      }
    }, 500);

    // Таймаут на 5 минут
    setTimeout(() => {
      if (this.authWindow && !this.authWindow.closed) {
        this.authWindow.close();
        clearInterval(checkInterval);
        const errorCode = 'oauth_failed';
        const errorMessage = 'Время авторизации истекло';
        this.showError(errorMessage, errorCode);
      }
    }, 5 * 60 * 1000);
  }

  handleAuthSuccess(result) {
    // Проверяем структуру результата
    if (!this.validateResult(result)) {
      const errorCode = 'internal_error';
      const errorMessage = 'Неверный формат данных авторизации';
      this.showError(errorMessage, errorCode);
      return;
    }

    // Показываем экран успеха
    this.showScreen('success');

    // Отправляем результат в родительское окно (SMM Phoenix)
    this.sendResultToParent(result);

    // Fallback: пробуем отправить через custom scheme (deep link)
    this.sendResultViaCustomScheme(result);
  }

  validateResult(result) {
    return (
      result &&
      typeof result === 'object' &&
      result.provider === 'ok' &&
      result.userId &&
      result.accessToken &&
      result.sessionSecret &&
      result.expiresAt
    );
  }

  sendResultToParent(result) {
    try {
      // Формируем сообщение в строгом формате для SMM Phoenix
      const message = {
        type: "OK_AUTH_SUCCESS",
        version: 1,
        payload: {
          provider: "ok",
          userId: result.userId,
          accessToken: result.accessToken,
          sessionSecret: result.sessionSecret,
          expiresAt: result.expiresAt
        }
      };

      console.log('[VK Bridge] Отправка результата авторизации:', message);

      // Способ 1: VK Bridge (если доступен)
      if (this.isVKBridgeAvailable) {
        try {
          vkBridge.send('VKWebAppSendToClient', {
            app_id: parseInt(result.userId) || 0,
            data: message
          })
          .then((data) => {
            console.log('[VK Bridge] Результат отправлен успешно:', data);
          })
          .catch((error) => {
            console.error('[VK Bridge] Ошибка отправки результата:', error);
          });
        } catch (error) {
          console.error('[VK Bridge] Критическая ошибка отправки результата:', error);
        }
      }

      // Способ 2: postMessage (для iframe)
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(message, '*');
        console.log('[VK Bridge] Результат отправлен через postMessage:', message);
      }

      // Способ 3: Сохраняем в localStorage для cross-tab коммуникации
      try {
        localStorage.setItem('ok_auth_result', JSON.stringify(message));
        localStorage.setItem('ok_auth_timestamp', Date.now().toString());
        console.log('[VK Bridge] Результат сохранен в localStorage');
      } catch (error) {
        console.error('[VK Bridge] Ошибка сохранения в localStorage:', error);
      }

    } catch (error) {
      console.error('[VK Bridge] Критическая ошибка отправки результата:', error);
    }
  }

  sendResultViaCustomScheme(result) {
    try {
      // Fallback: custom scheme redirect (deep link)
      const payload = btoa(JSON.stringify(result));
      const url = `smmphoenix://ok-auth?payload=${payload}`;
      
      // Перенаправляем через iframe для поддержки в разных контекстах
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = url;
      document.body.appendChild(iframe);
      
      // Удаляем iframe через 100ms
      setTimeout(() => {
        document.body.removeChild(iframe);
      }, 100);

      console.log('Result sent via custom scheme (fallback)');
    } catch (error) {
      console.error('Error sending via custom scheme:', error);
    }
  }

  sendErrorToParent(errorCode, errorMessage) {
    try {
      // Формируем сообщение об ошибке в строгом формате для SMM Phoenix
      const message = {
        type: "OK_AUTH_ERROR",
        version: 1,
        error: {
          code: errorCode,
          message: errorMessage
        }
      };

      console.log('[VK Bridge] Отправка ошибки авторизации:', message);

      // Способ 1: VK Bridge (если доступен)
      if (this.isVKBridgeAvailable) {
        try {
          vkBridge.send('VKWebAppSendToClient', {
            app_id: 0,
            data: message
          })
          .then((data) => {
            console.log('[VK Bridge] Ошибка отправлена успешно:', data);
          })
          .catch((error) => {
            console.error('[VK Bridge] Ошибка отправки ошибки:', error);
          });
        } catch (error) {
          console.error('[VK Bridge] Критическая ошибка отправки ошибки:', error);
        }
      }

      // Способ 2: postMessage (для iframe)
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(message, '*');
        console.log('[VK Bridge] Ошибка отправлена через postMessage:', message);
      }

      // Способ 3: Сохраняем в localStorage для cross-tab коммуникации
      try {
        localStorage.setItem('ok_auth_error', JSON.stringify(message));
        localStorage.setItem('ok_auth_error_timestamp', Date.now().toString());
        console.log('[VK Bridge] Ошибка сохранена в localStorage');
      } catch (error) {
        console.error('[VK Bridge] Ошибка сохранения в localStorage:', error);
      }

    } catch (error) {
      console.error('[VK Bridge] Критическая ошибка отправки ошибки:', error);
    }
  }

  showError(message, errorCode = 'internal_error') {
    this.errorMessage.textContent = message;
    this.showScreen('error');
    
    // Отправляем ошибку в родительское окно (SMM Phoenix)
    this.sendErrorToParent(errorCode, message);
  }

  getErrorMessage(errorCode) {
    const errorMessages = {
      'access_denied': 'Авторизация отменена пользователем',
      'no_code': 'Не получен код авторизации',
      'ok_oauth_failed': 'Ошибка авторизации в Одноклассниках',
      'token_invalid': 'Недействительный токен',
      'oauth_failed': 'Ошибка OAuth авторизации',
      'internal_error': 'Внутренняя ошибка приложения'
    };

    return errorMessages[errorCode] || 'Произошла неизвестная ошибка';
  }

  getErrorCode(originalCode) {
    // Преобразуем коды ошибок в формат, ожидаемый SMM Phoenix
    const codeMapping = {
      'access_denied': 'access_denied',
      'no_code': 'oauth_failed',
      'ok_oauth_failed': 'oauth_failed',
      'token_invalid': 'oauth_failed',
      'default': 'internal_error'
    };

    return codeMapping[originalCode] || codeMapping['default'];
  }

  showScreen(screenName) {
    // Скрываем все экраны
    Object.values(this.screens).forEach(screen => {
      screen.classList.add('hidden');
    });

    // Показываем нужный экран
    if (this.screens[screenName]) {
      this.screens[screenName].classList.remove('hidden');

      // Автоматически изменяем размер окна под новый экран
      this.adjustWindowSize();
    }
  }

  /**
   * Закрытие приложения через VK Bridge
   */
  async closeApp() {
    if (!this.isVKBridgeAvailable) {
      // Если VK Bridge недоступен, просто закрываем окно
      window.close();
      return;
    }

    try {
      await vkBridge.send('VKWebAppClose');
      console.log('[VK Bridge] Приложение закрыто');
    } catch (error) {
      console.error('[VK Bridge] Ошибка закрытия приложения:', error);
      // Fallback: закрываем окно
      window.close();
    }
  }

  /**
   * Скроллирование к элементу
   */
  async scrollToElement(elementId) {
    if (!this.isVKBridgeAvailable) {
      // Fallback на обычный скролл
      const element = document.getElementById(elementId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    try {
      const element = document.getElementById(elementId);
      if (element) {
        const rect = element.getBoundingClientRect();
        await vkBridge.send('VKWebAppScroll', {
          top: rect.top + window.pageYOffset,
          speed: 'smooth'
        });
        console.log('[VK Bridge] Скролл выполнен:', elementId);
      }
    } catch (error) {
      console.error('[VK Bridge] Ошибка скролла:', error);
      // Fallback на обычный скролл
      const element = document.getElementById(elementId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }

  setButtonLoading(loading) {
    this.buttons.auth.disabled = loading;
    this.buttons.auth.textContent = loading ? 'Загрузка...' : 'Разрешить доступ';
  }
}

// Инициализация приложения
document.addEventListener('DOMContentLoaded', () => {
  new OKAuthApp();
});
