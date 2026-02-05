# MAX Bot Troubleshooting Guide

## Проблема: Авторизация MAX бота не работает

### Симптомы

В логах renderer процесса видно:
```
[MaxAuthStatus] Попытка сохранения токена бота...
[MaxAuthStatus] Результат сохранения токена: {success: true, botId: null, botName: 'MAX Bot'}
```

При этом в логах main процесса нет сообщений от MAX Bot сервиса.

### Причины

1. **Приложение не было перезапущено** после внесения изменений в код
2. **Кэшированная версия кода** используется в памяти

### Решение

#### Шаг 1: Перезапустите приложение

1. **Остановите приложение:**
   - Нажмите `Ctrl+C` в терминале, где запущено приложение
   - Или закройте окно приложения

2. **Запустите приложение снова:**
   ```bash
   npm start
   ```

#### Шаг 2: Попробуйте сохранить токен снова

1. Откройте приложение
2. Перейдите в раздел "Настройки"
3. В секции "MAX Бот" нажмите "Ввести токен"
4. Введите токен бота
5. Нажмите "Сохранить"

#### Шаг 3: Проверьте логи

**В терминале (main process)** ищите следующие логи:

**Успешная авторизация:**
```
[MAX BOT INFO] Сохранение токена бота MAX
[MAX BOT INFO] Валидация токена через API MAX
[MAX BOT INFO] Запрос к API MAX: GET /me
[MAX BOT INFO] Ответ от API MAX { status: 200, ok: true, hasData: true, hasId: true }
[MAX BOT INFO] Информация о боте получена { botId: '1234567890', botName: 'My Bot' }
[MAX BOT INFO] Токен бота MAX успешно сохранён { botId: '1234567890', botName: 'My Bot' }
[SMM Phoenix INFO] Сохранение токена MAX бота
[SMM Phoenix INFO] Токен MAX бота сохранён успешно { botId: '1234567890' }
```

**Неверный токен:**
```
[MAX BOT INFO] Сохранение токена бота MAX
[MAX BOT INFO] Валидация токена через API MAX
[MAX BOT INFO] Запрос к API MAX: GET /me
[MAX BOT ERROR] Ошибка при получении информации о боте { status: 401, error: {...} }
[MAX BOT ERROR] Не удалось получить информацию о боте. Проверьте токен и доступность API MAX.
```

**В консоли браузера (renderer process):**
```
[MaxAuthStatus] Попытка сохранения токена бота...
[MaxAuthStatus] Результат сохранения токена: {success: true, botId: '1234567890', botName: 'My Bot'}
```

### Диагностика проблем

#### Если логи MAX BOT не появляются

1. Проверьте, что файл [`main/max-bot-service.js`](main/max-bot-service.js) был изменен
2. Убедитесь, что приложение было перезапущено
3. Проверьте, что нет ошибок при запуске приложения

#### Если API MAX возвращает ошибку

**Ошибка 401 Unauthorized:**
- Проверьте, что токен скопирован правильно
- Получите новый токен на платформе MAX для партнёров

**Ошибка 403 Forbidden:**
- Убедитесь, что бот имеет доступ к API
- Проверьте настройки бота на платформе MAX

**Ошибка 404 Not Found:**
- Проверьте, что API endpoint корректный: `https://platform-api.max.ru/me`
- API может быть временно недоступен

**Ошибка 500 Internal Server Error:**
- API MAX может быть временно недоступен
- Попробуйте позже (автоматический retry сработает до 3 раз)

#### Если сеть недоступна

1. Проверьте подключение к интернету
2. Проверьте, что `https://platform-api.max.ru` доступен:
   ```bash
   curl -I https://platform-api.max.ru/me
   ```
3. Проверьте настройки прокси или firewall

### Дополнительная информация

**Формат токена MAX бота:**
```
AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw
```

**Где получить токен:**
1. Перейдите на платформу MAX для партнёров: https://business.max.ru/self
2. Создайте или выберите существующего бота
3. В разделе "Интеграция" → "Получить токен" скопируйте токен бота

**Документация:**
- [`docs/MAX_BOT_INTEGRATION.md`](docs/MAX_BOT_INTEGRATION.md) - Полная документация по интеграции
- [`docs/MAX_BOT_FIX_REPORT.md`](docs/MAX_BOT_FIX_REPORT.md) - Отчет об исправлениях

### Если проблема сохраняется

1. Соберите полные логи:
   - Логи из терминала (main process)
   - Логи из консоли браузера (renderer process)
   - Скриншоты с сообщениями об ошибках

2. Проверьте версию приложения:
   ```bash
   npm list smm-phoenix
   ```

3. Проверьте зависимости:
   ```bash
   npm install
   ```

4. Попробуйте пересобрать приложение:
   ```bash
   npm run build
   npm start
   ```

### Изменения в коде

Были внесены следующие изменения для исправления проблемы:

1. **[`main/max-bot-service.js`](main/max-bot-service.js)**
   - Функция `saveBotToken()` - добавлена проверка `botId` перед возвратом `success: true`
   - Функция `validateToken()` - улучшена обработка ошибок
   - Функция `getBotInfo()` - добавлено детальное логирование

2. **[`renderer/src/components/Settings.js`](renderer/src/components/Settings.js)**
   - Добавлено состояние для чекбоксов
   - Добавлены обработчики `onChange` для исправления предупреждения React

### Связанные файлы

- [`main/max-bot-service.js`](main/max-bot-service.js) - Сервис MAX бота
- [`main/index.js`](main/index.js) - IPC обработчики для MAX API
- [`renderer/src/components/MaxAuthStatus.js`](renderer/src/components/MaxAuthStatus.js) - Компонент авторизации
- [`renderer/src/components/Settings.js`](renderer/src/components/Settings.js) - Компонент настроек
