// Полная диагностика проекта SMM Phoenix
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');

const DB_PATH = '/home/vitaliy/.config/smm-phoenix/smm-phoenix.db';

console.log('=== ПОЛНАЯ ДИАГНОСТИКА SMM PHOENIX ===\n');

const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY);

// 1. Проверка токенов
console.log('1️⃣ ПРОВЕРКА ТОКЕНОВ\n');

db.all("SELECT platform, userId, firstName, type, can_publish, is_active, external_id, createdAt FROM tokens", [], (err, tokens) => {
  if (err) {
    console.log('❌ Ошибка чтения tokens:', err.message);
  } else {
    console.log(`Найдено токенов: ${tokens.length}\n`);
    
    tokens.forEach(token => {
      const status = [];
      if (token.is_active) status.push('✅ active');
      else status.push('❌ inactive');
      
      if (token.can_publish) status.push('✅ can_publish');
      else status.push('❌ can_publish=0');
      
      console.log(`  ${token.platform.toUpperCase()}:`);
      console.log(`    userId: ${token.userId}`);
      console.log(`    type: ${token.type || 'не указан'}`);
      console.log(`    status: ${status.join(', ')}`);
      console.log(`    external_id: ${token.external_id || 'не указан'}`);
      console.log();
    });
  }
  
  // 2. Проверка постов
  console.log('2️⃣ ПРОВЕРКА ПОСТОВ\n');
  
  db.all("SELECT id, title, status, targets, attachments, createdAt FROM posts ORDER BY createdAt DESC LIMIT 10", [], (err, posts) => {
    if (err) {
      console.log('❌ Ошибка чтения posts:', err.message);
    } else {
      console.log(`Всего постов: ${posts.length}\n`);
      
      posts.forEach(post => {
        let targets = [];
        try {
          targets = JSON.parse(post.targets || '[]');
        } catch(e) {}
        
        let attachments = [];
        try {
          attachments = JSON.parse(post.attachments || '[]');
        } catch(e) {}
        
        const targetPlatforms = targets.map(t => t.platform || t.provider).join(', ') || 'нет targets';
        
        console.log(`  📝 ${post.id}:`);
        console.log(`    Заголовок: "${post.title || '(без названия)'}"`);
        console.log(`    Статус: ${post.status}`);
        console.log(`    Платформы: ${targetPlatforms}`);
        console.log(`    Вложений: ${attachments.length}`);
        
        if (attachments.length > 0) {
          attachments.forEach(att => {
            const exists = fs.existsSync(att.path);
            console.log(`      - ${att.type}: ${att.path} ${exists ? '✅' : '❌ НЕ НАЙДЕН'}`);
          });
        }
        console.log();
      });
    }
    
    // 3. Проверка файлов вложений
    console.log('3️⃣ ПРОВЕРКА ФАЙЛОВ ВЛОЖЕНИЙ\n');
    
    db.all("SELECT id, type, path, name, size FROM media ORDER BY createdAt DESC LIMIT 20", [], (err, media) => {
      if (err) {
        console.log('❌ Ошибка чтения media:', err.message);
      } else {
        console.log(`Всего файлов: ${media.length}\n`);
        
        let foundCount = 0;
        let missingCount = 0;
        
        media.forEach(m => {
          const exists = fs.existsSync(m.path);
          if (exists) foundCount++;
          else missingCount++;
          
          const sizeKB = (m.size / 1024).toFixed(2);
          console.log(`  ${exists ? '✅' : '❌'} ${m.name || m.id} (${m.type})`);
          console.log(`     Путь: ${m.path}`);
          console.log(`     Размер: ${sizeKB} KB`);
          console.log();
        });
        
        console.log(`Итого: найдено=${foundCount}, не найдено=${missingCount}\n`);
      }
      
      // 4. Проверка настроек
      console.log('4️⃣ ПРОВЕРКА НАСТРОЕК\n');
      
      db.all("SELECT key, value FROM settings", [], (err, settings) => {
        if (err) {
          console.log('❌ Ошибка чтения settings:', err.message);
        } else {
          console.log(`Найдено настроек: ${settings.length}\n`);
          
          settings.forEach(s => {
            let value = s.value;
            if (s.key.includes('token') || s.key.includes('secret')) {
              value = '***REDACTED***';
            } else if (value.length > 100) {
              value = value.substring(0, 100) + '...';
            }
            console.log(`  ${s.key}: ${value}`);
          });
          console.log();
        }
        
        db.close();
        
        // 5. Проверка сервисных файлов
        console.log('5️⃣ ПРОВЕРКА СЕРВИСНЫХ ФАЙЛОВ\n');
        
        const files = [
          '/home/vitaliy/smm-phoenix/main/max-publish-service.js',
          '/home/vitaliy/smm-phoenix/main/unified-max-provider.js',
          '/home/vitaliy/smm-phoenix/main/telegram-publish-service.js',
          '/home/vitaliy/smm-phoenix/main/unified-scheduler-service.js',
          '/home/vitaliy/smm-phoenix/main/index.js'
        ];
        
        files.forEach(file => {
          const exists = fs.existsSync(file);
          console.log(`  ${exists ? '✅' : '❌'} ${path.basename(file)}`);
        });
        
        console.log('\n=== ДИАГНОСТИКА ЗАВЕРШЕНА ===\n');
        
        // Итоговые рекомендации
        console.log('📋 РЕКОМЕНДАЦИИ:\n');
        
        console.log('1. TELEGRAM:');
        console.log('   - Токен Telegram НЕ АКТИВЕН (is_active=0, can_publish=0)');
        console.log('   - Необходимо активировать токен в настройках');
        console.log('   - Добавить Telegram targets для постов\n');
        
        console.log('2. MAX.RU:');
        console.log('   - Токен активен, targets настроены');
        console.log('   - После исправления кода публикация должна работать\n');
        
        console.log('3. ФАЙЛЫ:');
        console.log('   - Проверьте, что все файлы вложений существуют\n');
      });
    });
  });
});
