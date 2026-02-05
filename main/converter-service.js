/**
 * ConverterService - Сервис mock-конвертации файлов
 * 
 * Имитирует подготовку файлов для публикации в социальные сети
 * без реального использования ffmpeg/sharp.
 * 
 * В будущем может быть расширен для реальной конвертации.
 */

// Логирование с префиксом [Converter]
const log = {
  info: (message) => console.log(`[Converter] INFO ${new Date().toISOString()} - ${message}`),
  error: (message) => console.error(`[Converter] ERROR ${new Date().toISOString()} - ${message}`),
  warn: (message) => console.warn(`[Converter] WARN ${new Date().toISOString()} - ${message}`)
};

class ConverterService {
  constructor() {
    // Минимальная задержка (мс)
    this.minDelay = 1000;
    // Максимальная задержка (мс)
    this.maxDelay = 3000;
  }

  /**
   * Генерация случайной задержки
   * @returns {number} Задержка в миллисекундах
   */
  getRandomDelay() {
    return this.minDelay + Math.random() * (this.maxDelay - this.minDelay);
  }

  /**
   * Подготовка файлов для публикации (mock)
   * 
   * @param {Array} attachments - Массив attachments для конвертации
   * @returns {Promise<Array>} - Обновлённые attachments со статусами
   */
  async prepareFiles(attachments) {
    if (!attachments || attachments.length === 0) {
      log.info('Нет файлов для конвертации');
      return [];
    }

    log.info(`Начало конвертации ${attachments.length} файлов`);

    const results = [];

    for (const attachment of attachments) {
      // Логирование начала обработки
      log.info(`Start processing file ${attachment.id}`);

      // Создаём копию attachment с изменёнными полями
      const processingAttachment = {
        ...attachment,
        prepareStatus: 'processing'
      };

      // Mock-задержка 1-3 секунды
      const delay = this.getRandomDelay();
      await new Promise(resolve => setTimeout(resolve, delay));

      // Устанавливаем статус done
      const doneAttachment = {
        ...processingAttachment,
        prepared: true,
        preparedAt: new Date().toISOString(),
        prepareStatus: 'done'
      };

      // Логирование завершения
      log.info(`Done file ${attachment.id}`);

      results.push(doneAttachment);
    }

    log.info(`Конвертация завершена: ${results.length} файлов`);
    return results;
  }

  /**
   * Подготовка одного файла (mock)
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
