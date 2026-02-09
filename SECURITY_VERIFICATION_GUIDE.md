# 🔍 Гайд по верификации исправлений безопасности

**Дата:** 9 февраля 2026

---

## ✅ БЫСТРАЯ ПРОВЕРКА

### 1️⃣ Проверить, что credentials убраны из кода

```bash
# ❌ Не должно быть результатов:
grep -r "vk1.a.Wunq2C8_D_" main/
grep -r "pD6cX4eN7kV2mQ9rT3sY8wA1zB5fG7hJ" main/
grep -r "54419061" main/vk-config.js

# ✅ Должны быть найдены в .env:
grep "VK_ACCESS_TOKEN=vk1.a" .env
grep "VK_CLIENT_SECRET=" .env
```

### 2️⃣ Проверить, что .env не коммитнулся в git

```bash
# ✅ Должно быть .gitignore-наго:
git check-ignore .env

# ❌ Не должно быть в истории:
git log --all --oneline -- .env | wc -l
# Результат должен быть: 0
```

### 3️⃣ Проверить, что dotenv добавлена в dependencies

```bash
grep -A 10 "dependencies" package.json | grep dotenv
# Должно быть: "dotenv": "^16.3.1"
```

### 4️⃣ Проверить, что новые файлы созданы

```bash
ls -la main/token-encryption-service.js
ls -la renderer/src/utils/electron-api-utils.js
ls -la docs/CRITICAL_SECURITY_FIXES.md
```

### 5️⃣ Проверить, что CSRF защита в OAuth

```bash
grep -A 5 "validateState" main/vk-auth-service.js
# Должны увидеть метод валидации state

grep "this.oauthStates" main/vk-auth-service.js
# Должно быть хранилище state
```

---

## 🧪 UNIT ТЕСТЫ (ПРЕДЛОЖЕННЫЕ)

### Тест 1: Шифрование/дешифрование токенов

```javascript
// main/token-encryption-service.test.js
const service = require('./token-encryption-service');

test('должен шифровать и дешифровать токен', () => {
  const token = 'vk1.a.test_token_123456789';
  const encrypted = service.encrypt(token);

  expect(encrypted).not.toBe(token);
  expect(encrypted).toContain(':'); // Формат iv:data:tag

  const decrypted = service.decrypt(encrypted);
  expect(decrypted).toBe(token);
});

test('должен обрабатывать null значения', () => {
  expect(service.encrypt(null)).toBe(null);
  expect(service.decrypt(null)).toBe(null);
});

test('должен проверять целостность (auth tag)', () => {
  const encrypted = service.encrypt('token');
  const tampered = encrypted.slice(0, -4) + 'XXXX'; // Испортить auth tag

  expect(() => service.decrypt(tampered)).toThrow();
});
```

### Тест 2: Safe Electron API calls

```javascript
// renderer/src/utils/electron-api-utils.test.js
import { isElectronAPIAvailable, safeElectronCallByPath } from './electron-api-utils';

test('должен проверять доступность API', () => {
  // Когда API доступен
  expect(isElectronAPIAvailable()).toBe(true);

  // Когда API недоступен
  delete window.electronAPI;
  expect(isElectronAPIAvailable()).toBe(false);
});

test('должен возвращать default value при ошибке', async () => {
  delete window.electronAPI;

  const result = await safeElectronCallByPath('vk.getStatus', [], {
    success: false,
    error: 'Default error'
  });

  expect(result.success).toBe(false);
  expect(result.error).toBe('Default error');
});
```

### Тест 3: Database token encryption

```javascript
// main/database-service.test.js
test('должен шифровать токены перед сохранением в БД', async () => {
  const tokenData = {
    accessToken: 'vk1.a.test_token',
    userId: '123456'
  };

  // Сохраняем токен (будет зашифрован)
  await databaseService.saveToken('vk', tokenData);

  // Получаем сырые данные из БД (без дешифрования)
  const raw = await new Promise((resolve, reject) => {
    db.get('SELECT accessToken FROM tokens WHERE platform = ?', ['vk'], (err, row) => {
      if (err) reject(err);
      else resolve(row.accessToken);
    });
  });

  // Проверяем, что токен в БД зашифрован
  expect(raw).toContain(':'); // Зашифрованный формат
  expect(raw).not.toBe(tokenData.accessToken);

  // Получаем токен через API (будет расшифрован)
  const decrypted = await databaseService.getToken('vk');
  expect(decrypted.accessToken).toBe(tokenData.accessToken);
});
```

---

## 🔐 ОТПРАВКА НА PRODUCTION

### Шаг 1: Генерировать ENCRYPTION_KEY

```bash
# Генерировать 256-битный ключ
openssl rand -hex 16

# Результат должен быть 32 символа (256 бит)
# Пример: a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
```

### Шаг 2: Установить переменные окружения на сервере

```bash
# На production сервере создать .env с:
export VK_CLIENT_ID=51782985
export VK_CLIENT_SECRET=pD6cX4eN7kV2mQ9rT3sY8wA1zB5fG7hJ
export VK_ACCESS_TOKEN=<токен из VK>
export VK_USER_ID=<ваш user id>
export VK_GROUP_ID=<ваша group id>
export ENCRYPTION_KEY=<сгенерированный ключ>
export NODE_ENV=production
export PORT=8080
```

### Шаг 3: Проверить перед деплоймен

```bash
# Установить зависимости
npm install

# Запустить тесты
npm test

# Проверить, что credentials не видны
grep -r "pD6cX4eN7kV2" src/
# Не должно быть результатов!

# Построить приложение
npm run build
```

---

## 📋 ЧЕКЛИСТ ПЕРЕД MERGE

- [ ] Все тесты проходят: `npm test`
- [ ] Нет консольных ошибок: `npm run build`
- [ ] Credentials НЕ в коде: `grep -r "vk1.a" main/`
- [ ] .env добавлен в .gitignore
- [ ] dotenv добавлена в dependencies
- [ ] Документация обновлена
- [ ] Code review пройден
- [ ] CSRF токены работают (проверить логи)

---

## 🐛 ЧТО ДЕЛАТЬ ПРИ ПРОБЛЕМАХ

### Ошибка: "ENCRYPTION_KEY is invalid"

```
Решение: ENCRYPTION_KEY должен быть ровно 32 символа (256 бит)
openssl rand -hex 16  # Генерирует 32 символа
```

### Ошибка: "CSRF validation failed"

```
Решение: State не был правильно сохранен
- Проверить, что generateState() вызывается при openng auth window
- Проверить, что validateState() вызывается при redirect
- Проверить timeout (10 минут)
```

### Ошибка: "Cannot read property 'getStatus' of undefined"

```
Решение: window.electronAPI недоступен
- Убедиться, что используются safe calls через utils
- Проверить, что приложение запущено через Electron
- Использовать isElectronAPIAvailable() для проверки
```

### Ошибка: "Can't read encrypted data"

```
Решение: ENCRYPTION_KEY изменился или данные повреждены
- Токены созданные с одним ключом НЕ может прочитать другой ключ
- Способ восстановления: удалить все старые токены из БД
- Пользователи переавторизуются с новым ключом
```

---

## 📞 ТЕХПОДДЕРЖКА

При возникновении проблем:

1. **Проверить логи:**
   ```bash
   npm start 2>&1 | tee app.log
   grep -i "error\|crypto\|csrf" app.log
   ```

2. **Проверить версию Node.js:**
   ```bash
   node --version
   # Должно быть >= 16.0.0 (для crypto модуля)
   ```

3. **Обновить зависимости:**
   ```bash
   npm install --save-dev
   npm audit fix
   ```

---

**Версия:** 0.1.0  
**Дата:** 9 февраля 2026  
**Статус:** ✅ ГОТОВО
