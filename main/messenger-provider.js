/**
 * MessengerProvider - Базовый интерфейс для провайдеров мессенджеров
 * 
 * Определяет общий интерфейс для всех провайдеров (VK, Telegram, MAX)
 * 
 * Интерфейс провайдера:
 * - connect() - Подключение к мессенджеру
 * - sendMessage(chatId, payload) - Отправка сообщения
 * - onMessage(callback) - Подписка на входящие сообщения
 * - disconnect() - Отключение от мессенджера
 */

/**
 * Базовый класс для всех провайдеров мессенджеров
 */
class MessengerProvider {
  constructor() {
    this.connected = false;
    this.messageCallbacks = new Set();
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 5000; // 5 секунд
  }

  /**
   * Подключение к мессенджеру
   * @returns {Promise<Object>} Результат подключения
   */
  async connect() {
    throw new Error('connect() must be implemented by subclass');
  }

  /**
   * Отправка сообщения
   * @param {string} chatId - ID чата
   * @param {Object} payload - Payload сообщения
   * @returns {Promise<Object>} Результат отправки
   */
  async sendMessage(chatId, payload) {
    throw new Error('sendMessage() must be implemented by subclass');
  }

  /**
   * Подписка на входящие сообщения
   * @param {Function} callback - Callback для обработки сообщений
   */
  onMessage(callback) {
    if (typeof callback !== 'function') {
      throw new Error('Callback must be a function');
    }
    this.messageCallbacks.add(callback);
  }

  /**
   * Отписка от входящих сообщений
   * @param {Function} callback - Callback для удаления
   */
  offMessage(callback) {
    this.messageCallbacks.delete(callback);
  }

  /**
   * Уведомление всех подписчиков о новом сообщении
   * @param {Object} message - Входящее сообщение
   */
  notifyMessage(message) {
    for (const callback of this.messageCallbacks) {
      try {
        callback(message);
      } catch (error) {
        console.error('[MessengerProvider] Error in message callback:', error);
      }
    }
  }

  /**
   * Отключение от мессенджера
   * @returns {Promise<Object>} Результат отключения
   */
  async disconnect() {
    throw new Error('disconnect() must be implemented by subclass');
  }

  /**
   * Проверка статуса подключения
   * @returns {boolean} true если подключен
   */
  isConnected() {
    return this.connected;
  }

  /**
   * Получение статуса провайдера
   * @returns {Object} Статус провайдера
   */
  getStatus() {
    return {
      connected: this.connected,
      reconnectAttempts: this.reconnectAttempts,
      callbacksCount: this.messageCallbacks.size
    };
  }

  /**
   * Сброс счётчика попыток переподключения
   */
  resetReconnectAttempts() {
    this.reconnectAttempts = 0;
  }

  /**
   * Увеличение счётчика попыток переподключения
   */
  incrementReconnectAttempts() {
    this.reconnectAttempts++;
  }

  /**
   * Проверка, можно ли переподключиться
   * @returns {boolean} true если можно переподключиться
   */
  canReconnect() {
    return this.reconnectAttempts < this.maxReconnectAttempts;
  }

  /**
   * Очистка всех подписчиков
   */
  clearCallbacks() {
    this.messageCallbacks.clear();
  }
}

module.exports = MessengerProvider;
