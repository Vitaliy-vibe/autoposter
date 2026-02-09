/**
 * Скрипт для обновления VK userId в базе данных
 * Обновляет userId с 54419080 на 54419061
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const os = require('os');

const OLD_USER_ID = '54419080';
const NEW_USER_ID = '54419061';

console.log('='.repeat(60));
console.log('Скрипт обновления VK userId в базе данных');
console.log('='.repeat(60));
console.log(`Старый userId: ${OLD_USER_ID}`);
console.log(`Новый userId: ${NEW_USER_ID}`);
console.log('='.repeat(60));

// Получаем путь к базе данных (для Linux)
// Путь к userData в Electron для Linux: ~/.config/smm-phoenix
const platform = os.platform();
let userDataPath;

if (platform === 'linux') {
  userDataPath = path.join(os.homedir(), '.config', 'smm-phoenix');
} else if (platform === 'darwin') {
  userDataPath = path.join(os.homedir(), 'Library', 'Application Support', 'smm-phoenix');
} else if (platform === 'win32') {
  userDataPath = path.join(os.homedir(), 'AppData', 'Roaming', 'smm-phoenix');
} else {
  userDataPath = path.join(os.homedir(), '.smm-phoenix');
}

const dbPath = path.join(userDataPath, 'smm-phoenix.db');

console.log(`Путь к базе данных: ${dbPath}`);
console.log('');

// Создаем подключение к базе данных
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Ошибка при открытии базы данных:', err.message);
    process.exit(1);
  }
  console.log('Подключение к базе данных установлено');
  console.log('');
});

// Функция для обновления userId
function updateUserId() {
  return new Promise((resolve, reject) => {
    // Сначала проверяем, есть ли записи со старым userId
    db.all('SELECT * FROM tokens WHERE userId = ?', [OLD_USER_ID], (err, rows) => {
      if (err) {
        console.error('Ошибка при поиске записей:', err.message);
        reject(err);
        return;
      }

      if (rows.length === 0) {
        console.log(`Записей со старым userId (${OLD_USER_ID}) не найдено`);
        resolve({ updated: 0, found: 0 });
        return;
      }

      console.log(`Найдено записей со старым userId: ${rows.length}`);
      rows.forEach(row => {
        console.log(`  - Platform: ${row.platform}, userId: ${row.userId}`);
      });
      console.log('');

      // Обновляем userId
      db.run('UPDATE tokens SET userId = ? WHERE userId = ?', [NEW_USER_ID, OLD_USER_ID], function(err) {
        if (err) {
          console.error('Ошибка при обновлении userId:', err.message);
          reject(err);
          return;
        }

        console.log(`Обновлено записей: ${this.changes}`);
        resolve({ updated: this.changes, found: rows.length });
      });
    });
  });
}

// Функция для проверки результата
function verifyUpdate() {
  return new Promise((resolve, reject) => {
    db.all('SELECT * FROM tokens', [], (err, rows) => {
      if (err) {
        console.error('Ошибка при проверке:', err.message);
        reject(err);
        return;
      }

      console.log('');
      console.log('Текущее состояние таблицы tokens:');
      console.log('='.repeat(60));
      rows.forEach(row => {
        console.log(`Platform: ${row.platform}`);
        console.log(`  userId: ${row.userId}`);
        console.log(`  firstName: ${row.firstName}`);
        console.log(`  lastName: ${row.lastName}`);
        console.log(`  provider: ${row.provider}`);
        console.log('');
      });

      // Проверяем, остались ли записи со старым userId
      const oldUserIdCount = rows.filter(row => row.userId === OLD_USER_ID).length;
      const newUserIdCount = rows.filter(row => row.userId === NEW_USER_ID).length;

      console.log('='.repeat(60));
      console.log('Результаты проверки:');
      console.log(`  Записей со старым userId (${OLD_USER_ID}): ${oldUserIdCount}`);
      console.log(`  Записей с новым userId (${NEW_USER_ID}): ${newUserIdCount}`);
      console.log('='.repeat(60));

      resolve({ oldUserIdCount, newUserIdCount });
    });
  });
}

// Основной процесс
async function main() {
  try {
    // Обновляем userId
    const result = await updateUserId();
    
    // Проверяем результат
    await verifyUpdate();
    
    // Закрываем подключение
    db.close((err) => {
      if (err) {
        console.error('Ошибка при закрытии базы данных:', err.message);
        process.exit(1);
      }
      console.log('');
      console.log('База данных закрыта');
      console.log('='.repeat(60));
      console.log('Скрипт завершен успешно!');
      console.log('='.repeat(60));
      process.exit(0);
    });
  } catch (error) {
    console.error('Ошибка:', error.message);
    db.close();
    process.exit(1);
  }
}

// Запускаем скрипт
main();
