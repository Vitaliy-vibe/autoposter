#!/usr/bin/env node

/**
 * Скрипт для получения токена MAX из базы данных
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { app } = require('electron');

async function main() {
  try {
    // Получаем путь к базе данных
    const userDataPath = app.getPath('userData');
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

  } catch (error) {
    console.error('❌ Ошибка:', error.message);
    process.exit(1);
  }
}

main();
