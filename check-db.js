// Диагностика БД
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPaths = [
  '/home/vitaliy/.local/share/smm-phoenix.db',
  '/home/vitaliy/.config/smm-phoenix/smm-phoenix.db'
];

async function checkDatabase(dbPath) {
  console.log(`\n=== Проверка БД: ${dbPath} ===`);
  
  return new Promise((resolve) => {
    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
      if (err) {
        console.log('❌ БД не найдена или недоступна');
        resolve(false);
        return;
      }
      
      console.log('✅ БД подключена');
      
      // Проверяем таблицы
      db.all("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name", [], (err, rows) => {
        if (err) {
          console.log('❌ Ошибка получения таблиц:', err.message);
          db.close();
          resolve(false);
          return;
        }
        
        console.log('📊 Таблицы:', rows.map(r => r.name).join(', ') || 'нет таблиц');
        
        // Проверяем токены
        db.all("SELECT platform, userId, firstName, type, can_publish, is_active, external_id FROM tokens", [], (err, rows) => {
          if (err) {
            console.log('❌ Ошибка чтения tokens:', err.message);
          } else {
            console.log(`\n📝 Токены (${rows.length}):`);
            rows.forEach(row => {
              console.log(`  - ${row.platform}: userId=${row.userId}, type=${row.type}, can_publish=${row.can_publish}, is_active=${row.is_active}`);
            });
          }
          
          // Проверяем посты
          db.all("SELECT id, title, status, targets FROM posts ORDER BY createdAt DESC LIMIT 5", [], (err, rows) => {
            if (err) {
              console.log('❌ Ошибка чтения posts:', err.message);
            } else {
              console.log(`\n📝 Последние посты (${rows.length}):`);
              rows.forEach(row => {
                let targets = '[]';
                try {
                  targets = JSON.parse(row.targets || '[]');
                } catch(e) {}
                console.log(`  - ${row.id}: "${row.title}", status=${row.status}, targets=${JSON.stringify(targets)}`);
              });
            }
            
            db.close();
            resolve(true);
          });
        });
      });
    });
  });
}

async function main() {
  console.log('=== ДИАГНОСТИКА БАЗЫ ДАННЫХ ===\n');
  
  for (const dbPath of dbPaths) {
    await checkDatabase(dbPath);
  }
  
  console.log('\n=== ДИАГНОСТИКА ЗАВЕРШЕНА ===');
}

main().catch(console.error);
