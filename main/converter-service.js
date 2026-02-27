/**
 * ConverterService - Сервис конвертации файлов с использованием улучшенного процессора
 *
 * Использует улучшенный процессор медиафайлов с ограничением количества одновременных процессов
 * для предотвращения перегрузки системы.
 */

const { instance: enhancedMediaProcessorService } = require('./enhanced-media-processor-service');

// Логирование с префиксом [Converter]
const log = {
  info: (message) => console.log(`[Converter] INFO ${new Date().toISOString()} - ${message}`),
  error: (message) => console.error(`[Converter] ERROR ${new Date().toISOString()} - ${message}`),
  warn: (message) => console.warn(`[Converter] WARN ${new Date().toISOString()} - ${message}`)
};

class ConverterService {
  constructor() {
    // Минимальная задержка (мс) - теперь используется для эмуляции времени обработки
    this.minDelay = 500;
    // Максимальная задержка (мс)
    this.maxDelay = 1500;
  }

  /**
   * Генерация случайной задержки
   * @returns {number} Задержка в миллисекундах
   */
  getRandomDelay() {
    return this.minDelay + Math.random() * (this.maxDelay - this.minDelay);
  }

  /**
   * Подготовка файлов для публикации с использованием улучшенного процессора
   *
   * @param {Array} attachments - Массив attachments для конвертации
   * @returns {Promise<Array>} - Обновлённые attachments со статусами
   */
  async prepareFiles(attachments) {
    if (!attachments || attachments.length === 0) {
      log.info('Нет файлов для конвертации');
      return [];
    }

    log.info(`Начало конвертации ${attachments.length} файлов с использованием улучшенного процессора`);

    // Используем улучшенный процессор медиафайлов
    const processedAttachments = await enhancedMediaProcessorService.prepareAttachments(attachments);

    // Обновляем статусы для совместимости с существующим кодом
    const results = processedAttachments.map(attachment => ({
      ...attachment,
      prepared: true,
      preparedAt: new Date().toISOString(),
      prepareStatus: 'done'
    }));

    log.info(`Конвертация завершена: ${results.length} файлов`);
    return results;
  }

  /**
   * Подготовка одного файла
   *
   * @param {Object} attachment - Attachment для конвертации
   * @returns {Promise<Object>} - Обновлённый attachment
   */
  async prepareFile(attachment) {
    const result = await this.prepareFiles([attachment]);
    return result[0];
  }

  /**
   * Сброс статуса подготовки файла
   *
   * @param {Object} attachment - Attachment для сброса
   * @returns {Object} - Attachment со сброшенным статусом
   */
  resetAttachment(attachment) {
    return {
      ...attachment,
      prepared: false,
      preparedAt: null,
      prepareStatus: 'idle'
    };
  }

  /**
   * Сброс статусов подготовки для нескольких файлов
   *
   * @param {Array} attachments - Массив attachments для сброса
   * @returns {Array} - Attachments со сброшенными статусами
   */
  resetAttachments(attachments) {
    if (!attachments || attachments.length === 0) {
      return [];
    }

    log.info(`Сброс статусов для ${attachments.length} файлов`);
    return attachments.map(att => this.resetAttachment(att));
  }
}

// Экспорт singleton-экземпляра
module.exports = new ConverterService();
