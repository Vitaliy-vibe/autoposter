#!/usr/bin/env node

/**
 * Скрипт для получения токена MAX из базы данных (без Electron)
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const os = require('os');

async function main() {
  try {
    // Получаем путь к базе данных (Linux)
    let userDataPath;
    
    if (process.platform === 'linux') {
      userDataPath = path.join(os.homedir(), '.config', 'smm-phoenix');
    } else if (process.platform === 'darwin') {
      userDataPath = path.join(os.homedir(), 'Library', 'Application Support', 'smm-phoenix');
    } else if (process.platform === 'win32') {
      userDataPath = path.join(os.homedir(), 'AppData', 'Roaming', 'smm-phoenix');
    } else {
      userDataPath = path.join(os.homedir(), '.smm-phoenix');
    }
    
    const dbPath = path.join(userDataPath, 'smm-phoenix.db');
    
    console.log('Путь к базе данных:', dbPath);
    console.log('');

    const db = new sqlite3.Database(dbPath);

    const token = await new Promise((resolve, reject) => {
      db.get('SELECT * FROM tokens WHERE platform = ?', ['max'], (err, row) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(row);
      });
    });

    db.close();

    if (!token) {
      console.log('❌ Токен MAX не найден в базе данных');
      process.exit(1);
    }

    console.log('✅ Токен MAX найден:');
    console.log('');
    console.log('Platform:', token.platform);
    console.log('User ID:', token.userId);
    console.log('First Name:', token.firstName);
    console.log('Last Name:', token.lastName);
    console.log('Provider:', token.provider);
    console.log('Created At:', token.createdAt);
    console.log('');
    console.log('Токен (для использования в debug-max-token.js):');
    console.log(token.accessToken);
    console.log('');
    console.log('Команда для запуска debug:');
    console.log(`MAX_BOT_TOKEN="${token.accessToken}" node scripts/debug-max-token.js`);

  } catch (error) {
    console.error('❌ Ошибка:', error.message);
    process.exit(1);
  }
}

main();
