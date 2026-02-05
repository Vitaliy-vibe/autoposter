/**
 * Тестовый скрипт для проверки структуры БД MAX бота
 * Прямая проверка SQLite базы данных
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const os = require('os');

async function testMaxBotStructure() {
  console.log('=== Тест структуры БД MAX бота ===\n');

  try {
    // Определяем путь к БД
    const userDataPath = process.env.APPDATA || 
                       (process.platform === 'darwin' ? process.env.HOME + '/Library/Application Support' :
                        process.platform === 'win32' ? process.env.APPDATA :
                        process.env.HOME + '/.local/share');
    
    const dbPath = path.join(userDataPath, 'smm-phoenix.db');
    console.log('Путь к БД:', dbPath);
    console.log();

    // Подключаемся к БД
    const db = new sqlite3.Database(dbPath);
    console.log('✓ Подключение к БД выполнено\n');

    // Проверяем структуру таблицы tokens
    console.log('Проверка структуры таблицы tokens:');
    db.all("PRAGMA table_info(tokens)", [], (err, columns) => {
      if (err) {
        console.error('✗ Ошибка при получении структуры:', err.message);
        return;
      }

      console.log('Колонки таблицы tokens:');
      columns.forEach(col => {
        console.log(`  - ${col.name} (${col.type})`);
      });
      console.log();

      // Проверяем наличие необходимых колонок
      const requiredColumns = ['type', 'can_publish', 'is_active', 'external_id'];
      const existingColumns = columns.map(col => col.name);
      
      console.log('Проверка необходимых колонок:');
      requiredColumns.forEach(col => {
        const exists = existingColumns.includes(col);
        console.log(`  ${exists ? '✓' : '✗'} ${col}`);
      });
      console.log();

      // Получаем данные MAX токена
      console.log('Данные MAX токена:');
      db.get("SELECT * FROM tokens WHERE platform = 'max'", [], (err, row) => {
        if (err) {
          console.error('✗ Ошибка при получении MAX токена:', err.message);
          db.close();
          return;
        }

        if (!row) {
          console.log('✗ MAX токен не найден в БД');
          console.log('\nСначала авторизуйтесь в MAX бота через UI');
          db.close();
          return;
        }

        console.log('  - platform:', row.platform);
        console.log('  - provider:', row.provider);
        console.log('  - type:', row.type);
        console.log('  - can_publish:', row.can_publish === 1 ? 'true' : 'false');
        console.log('  - is_active:', row.is_active === 1 ? 'true' : 'false');
        console.log('  - external_id:', row.external_id);
        console.log('  - userId:', row.userId);
        console.log('  - firstName:', row.firstName);
        console.log();

        // Проверяем, что MAX бот настроен как publishable
        if (row.type === 'bot' && row.can_publish === 1 && row.is_active === 1) {
          console.log('✓ MAX бот настроен как publishable канал публикации');
          console.log('  - type: bot');
          console.log('  - can_publish: true');
          console.log('  - is_active: true');
          console.log('  - external_id:', row.external_id);
        } else {
          console.log('✗ MAX бот не настроен как publishable канал публикации');
          console.log('  Требуемые значения:');
          console.log('    - type = bot');
          console.log('    - can_publish = 1 (true)');
          console.log('    - is_active = 1 (true)');
          console.log('  Фактические значения:');
          console.log('    - type =', row.type);
          console.log('    - can_publish =', row.can_publish);
          console.log('    - is_active =', row.is_active);
        }

        console.log('\n=== Тест завершён ===');
        db.close();
      });
    });
  } catch (error) {
    console.error('\n✗ Ошибка при тестировании:', error.message);
    console.error(error.stack);
  }
}

testMaxBotStructure();
