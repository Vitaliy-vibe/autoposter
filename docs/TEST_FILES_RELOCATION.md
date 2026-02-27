# Перемещение тестовых файлов

**Дата:** 2026-02-24  
**Статус:** ✅ **ВЫПОЛНЕНО**

---

## Резюме

Тестовые файлы перемещены из корня проекта в отдельную директорию `/tests` для улучшения структуры проекта.

---

## 📁 Перемещённые файлы

| Файл | Было | Стало |
|------|------|-------|
| `test-autoposting.js` | `/test-autoposting.js` | `/tests/test-autoposting.js` |
| `test-load-final.js` | `/test-load-final.js` | `/tests/test-load-final.js` |
| `test-max-auth-fix.js` | `/test-max-auth-fix.js` | `/tests/test-max-auth-fix.js` |
| `test-max-bot-publishable.js` | `/test-max-bot-publishable.js` | `/tests/test-max-bot-publishable.js` |
| `test-max-bot-structure.js` | `/test-max-bot-structure.js` | `/tests/test-max-bot-structure.js` |
| `test-ok-auth-logic.js` | `/test-ok-auth-logic.js` | `/tests/test-ok-auth-logic.js` |
| `test-ok-auth.js` | `/test-ok-auth.js` | `/tests/test-ok-auth.js` |
| `test-ok-integration.js` | `/test-ok-integration.js` | `/tests/test-ok-integration.js` |
| `test-performance.js` | `/test-performance.js` | `/tests/test-performance.js` |
| `test-scheduler.js` | `/test-scheduler.js` | `/tests/test-scheduler.js` |

**Всего файлов:** 10

---

## 📝 Изменения

### 1. Создана директория `/tests`

**Путь:** `/home/vitaliy/smm-phoenix/tests/`

**Содержимое:**
- 10 тестовых файлов
- `README.md` — документация по тестам

### 2. Обновлён `.gitignore`

**Добавлено:**
```
/tests
```

**Примечание:** Директория `/tests` добавлена в `.gitignore`, чтобы тестовые файлы не коммитились в репозиторий (если тесты локальные).

---

## 🚀 Запуск тестов

### Из корня проекта

```bash
# Запуск отдельного теста
node tests/test-max-auth-fix.js

# Запуск всех тестов
npm test
```

### С флагами

```bash
# С логированием
DEBUG=* node tests/test-scheduler.js

# С таймаутом
node --max-old-space-size=4096 tests/test-load-final.js
```

---

## 📊 Структура директории tests

```
tests/
├── README.md                      # Документация
├── test-autoposting.js            # Тест автопостинга
├── test-load-final.js             # Финальный тест нагрузки
├── test-max-auth-fix.js           # Тест авторизации MAX
├── test-max-bot-publishable.js    # Тест публикации MAX
├── test-max-bot-structure.js      # Тест структуры MAX
├── test-ok-auth-logic.js          # Тест логики OK
├── test-ok-auth.js                # Тест авторизации OK
├── test-ok-integration.js         # Тест интеграции OK
├── test-performance.js            # Тест производительности
└── test-scheduler.js              # Тест планировщика
```

---

## ✅ Преимущества

1. **Чистая структура:** Корень проекта не загромождён тестовыми файлами
2. **Легкость навигации:** Все тесты в одном месте
3. **Документация:** `README.md` с описанием каждого теста
4. **Безопасность:** Тесты в `.gitignore` (не попадают в репозиторий)

---

## 🔍 Проверка

### Убедиться, что файлы перемещены

```bash
# Проверка корня (не должно быть test-*.js)
ls -la | grep test-

# Проверка директории tests
ls -la tests/
```

### Проверка работы тестов

```bash
# Запустить любой тест
node tests/test-max-auth-fix.js

# Ожидается: тест выполнится успешно
```

---

## 📚 Ссылки

- [`tests/README.md`](tests/README.md) — полная документация по тестам
- [`.gitignore`](.gitignore) — обновлённый файл игнорирования

---

**Перемещение выполнено:** 2026-02-24  
**Версия отчёта:** 1.0
