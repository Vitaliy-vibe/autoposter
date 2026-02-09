/**
 * Утилита для определения платформы запуска приложения
 * Поддерживает: VK Mini App, Одноклассники, браузер, Electron
 */

export const PlatformType = {
  VK_MINI_APP: 'vk_mini_app',
  OK_MINI_APP: 'ok_mini_app',
  BROWSER: 'browser',
  ELECTRON: 'electron'
};

/**
 * Определяет текущую платформу запуска
 * @returns {string} Тип платформы из PlatformType
 */
export function getPlatform() {
  // Проверка на VK Mini App
  if (window.VK && window.VK._iframeTransport) {
    return PlatformType.VK_MINI_APP;
  }

  // Проверка через URL параметры (для VK Mini Apps)
  const urlParams = new URLSearchParams(window.location.search);
  if ((urlParams.has('vk_access_token_settings') || 
       urlParams.has('vk_app_id') || 
       urlParams.has('vk_user_id'))) {
    return PlatformType.VK_MINI_APP;
  }

  // Проверка на Одноклассники Mini App
  if (window.FAPI) {
    return PlatformType.OK_MINI_APP;
  }

  // Проверка через URL параметры (для ОК Mini Apps)
  if ((urlParams.has('logged_user_id') || 
       urlParams.has('application_key') || 
       urlParams.has('api_server'))) {
    return PlatformType.OK_MINI_APP;
  }

  // Проверка на Electron
  if (window.electronAPI || 
      (window.process && window.process.type === 'renderer')) {
    return PlatformType.ELECTRON;
  }

  // По умолчанию - обычный браузер
  return PlatformType.BROWSER;
}

/**
 * Проверяет, запущено ли приложение в VK Mini App
 * @returns {boolean}
 */
export function isVkMiniApp() {
  return getPlatform() === PlatformType.VK_MINI_APP;
}

/**
 * Проверяет, запущено ли приложение в Одноклассниках Mini App
 * @returns {boolean}
 */
export function isOkMiniApp() {
  return getPlatform() === PlatformType.OK_MINI_APP;
}

/**
 * Проверяет, запущено ли приложение в браузере
 * @returns {boolean}
 */
export function isBrowser() {
  return getPlatform() === PlatformType.BROWSER;
}

/**
 * Проверяет, запущено ли приложение в Electron
 * @returns {boolean}
 */
export function isElectron() {
  return getPlatform() === PlatformType.ELECTRON;
}

/**
 * Проверяет, доступен ли VK Bridge
 * @returns {boolean}
 */
export function isVkBridgeAvailable() {
  return typeof window.vkBridge !== 'undefined';
}

/**
 * Получает информацию о платформе для логирования
 * @returns {Object} Объект с информацией о платформе
 */
export function getPlatformInfo() {
  const platform = getPlatform();
  const urlParams = new URLSearchParams(window.location.search);
  
  return {
    platform,
    isVkMiniApp: isVkMiniApp(),
    isOkMiniApp: isOkMiniApp(),
    isBrowser: isBrowser(),
    isElectron: isElectron(),
    isVkBridgeAvailable: isVkBridgeAvailable(),
    urlParams: Object.fromEntries(urlParams.entries()),
    userAgent: navigator.userAgent,
    timestamp: new Date().toISOString()
  };
}
