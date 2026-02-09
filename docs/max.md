# MAX Bot API Интеграция

## Обзор

SMM Phoenix поддерживает интеграцию с MAX Bot API для автоматической публикации постов в чаты и группы MAX.

## Где получить MAX Bot Token

1. Перейдите на платформу MAX для партнёров: https://partners.max.ru/
2. Авторизуйтесь в системе
3. Создайте нового бота или выберите существующего
4. Скопируйте **Bot Token** из настроек бота

## Проверка валидности токена

### Через npm скрипт (рекомендуется)

```bash
npm run test:max <MAX_BOT_TOKEN>
```

Пример:
```bash
npm run test:max abc123def456...
```

Этот скрипт выполнит:
- Валидацию токена через `getMyInfo()`
- Проверку структуры ответа API
- Dry-run публикации (без отправки)
- Проверку готовности Scheduler

### Через интерфейс приложения

1. Откройте **Настройки** → **Социальные сети**
2. Нажмите **Ввести токен** в блоке MAX Бот
3. Введите токен бота
4. Нажмите **Сохранить**

Приложение автоматически проверит валидность токена и отобразит результат.

## Типичные ошибки

### botId not found

**Ошибка:** `MAX auth failed: botId not found in getMyInfo response`

**Причины:**
- Токен недействителен
- Токен от другого бота
- Изменение структуры ответа MAX API

**Решение:**
- Проверьте токен в панели MAX
- Получите новый токен
- Запустите `npm run test:max <TOKEN>` для диагностики

### invalid token

**Ошибка:** `Неверный токен авторизации` (401 Unauthorized)

**Причины:**
- Токен скопирован с ошибкой
- Токен был отозван
- Токен истёк (для MAX токены бессрочные, но могут быть отозваны)

**Решение:**
- Проверьте правильность копирования токена
- Получите новый токен в панели MAX

### wrong API method

**Ошибка:** `Failed to get events: 404 Not Found` или подобная

**Причины:**
- Неправильный URL API
- Изменение API MAX
- Несовместимость версии библиотеки

**Решение:**
- Проверьте версию `@maxhub/max-bot-api` в `package.json`
- Обновите библиотеку: `npm install @maxhub/max-bot-api@latest`
- Проверьте документацию MAX API: https://dev.max.ru/docs/chatbots/bots-coding/library/js

### botName not found or empty

**Ошибка:** `MAX identity validation failed: botName is missing or empty`

**Причины:**
- Бот не имеет имени
- Структура ответа MAX API изменилась
- Проблема с данными бота в MAX

**Решение:**
- Проверьте настройки бота в панели MAX
- Убедитесь, что у бота задано имя
- Запустите `npm run test:max <TOKEN>` для диагностики

## Архитектура интеграции

### Компоненты

1. **max-auth-service** - сервис авторизации
   - Валидация токена через `getMyInfo()`
   - Сохранение токена в БД
   - Получение статуса авторизации

2. **unified-max-provider** - единый провайдер для всех операций MAX
   - Подключение к MAX API
   - Long Polling для входящих сообщений
   - Публикация постов

3. **max-scheduler-service** - планировщик публикации
   - Периодическая проверка готовых постов
   - Автоматическая публикация
   - Проверка готовности перед запуском

4. **MaxAuthStatus** - UI компонент
   - Отображение статуса авторизации
   - Ввод и сохранение токена
   - Управление Provider

### Контракты API

#### MAX getMyInfo() response (реальная ПЛАСКАЯ структура)

```javascript
{
  "user_id": 177376216,
  "username": "crazyautoposts",
  "name": "MAX Бот",
  "is_bot": true
}
```

**ВАЖНО:** Это реальная ПЛАСКАЯ структура ответа MAX API. НЕЛЬЗЯ использовать `me.user.id` или `me.user.username`. НУЖНО использовать: `me.user_id` → `botId`, `me.username || me.name` → `botName`.

#### Авторизация

**Запрос:** `maxAuthService.saveToken(token, botName)`

**Успешный ответ:**
```javascript
{
  success: true,
  botId: "177376216",
  botName: "crazyautoposts"
}
```

**Ошибка:**
```javascript
{
  success: false,
  error: "Описание ошибки"
}
```

#### Статус авторизации

**Запрос:** `maxAuthService.getStatus()`

**Успешный ответ:**
```javascript
{
  authorized: true,
  botId: "177376216",
  botName: "crazyautoposts",
  error: null,
  platform: "max"
}
```

**Не авторизован:**
```javascript
{
  authorized: false,
  botId: null,
  botName: null,
  error: null,
  platform: "max"
}
```

#### Публикация поста

**Формат поста:**
```javascript
{
  id: "post-123",
  content: "Текст поста",
  attachments: [
    {
      type: "image",
      path: "/path/to/image.jpg"
    }
  ],
  targets: [
    {
      type: "max_chat",
      chatId: "chat-id-123"
    }
  ],
  status: "ready"
}
```

## Жёсткий контроль авторизации (Anti-False-Success)

`success: true` возвращается **ТОЛЬКО ЕСЛИ**:

- `botId` — string или number
- `botName` — non-empty string

**Запрещено:**
- `success` без `botId`
- Fallback значения типа `"MAX Bot"`
- Угадывание полей без явного комментария

## UI/UX Контракт

### Правильное поведение UI

- ✅ MAX считается подключённым, если: `success === true && botId !== null`
- ❌ Любая ошибка → красный статус + текст ошибки
- ❌ Никакого Long Polling / Scheduler старта без валидного `botId`

### Статусы в UI

| Статус | Условие | Цвет |
|--------|----------|------|
| Авторизован | `authorized === true && botId !== null` | Зелёный |
| Не авторизован | `authorized === false` | Серый |
| Ошибка | `error !== null` | Красный |
| Загрузка | `loading === true` | Синий (спиннер) |

## Scheduler: Проверка готовности к публикации

### Чек-лист готовности

- ✅ MAX Scheduler стартует **после** авторизации
- ✅ В логах есть: `[MAX SCHEDULER] ready posts: N`
- ✅ Нет ошибок формата: `post.title is required`

### Если MAX использует иной формат поста

Адаптировать mapper в `unified-max-provider.js`, а не валидатор.

## Диагностика проблем

### Проверка логов

Приложение логирует все операции MAX:

```bash
# Логи авторизации
[MAX AUTH SERVICE] ...

# Логи провайдера
[MAX PROVIDER INFO] ...
[UNIFIED MAX PROVIDER] ...

# Логи планировщика
[MAX SCHEDULER] ...
```

### RAW ответы MAX API

Для анализа структуры ответа MAX API включены логи RAW данных:

```
================ MAX getMyInfo RAW ================
{ ... }
===================================================
```

Это помогает диагностировать изменения в API.

## Тестирование

### Интеграционный самотест

```bash
npm run test:max <MAX_BOT_TOKEN>
```

### Unit тесты

```bash
npm test
```

## Production-ready требования

Интеграция считается production-ready, если:

- ✅ MAX отображается наравне с VK и Telegram
- ✅ `botId` стабильно определяется
- ✅ Нет ложных `success`
- ✅ Scheduler видит MAX как полноценный канал
- ✅ Поведение переживает перезапуск Electron

## Дополнительные ресурсы

- [MAX Bot API Documentation](https://dev.max.ru/docs/chatbots/bots-coding/prepare)
- [MAX Bot API JS Library](https://dev.max.ru/docs/chatbots/bots-coding/library/js)
- [MAX Partners Platform](https://partners.max.ru/)

## Поддержка

При возникновении проблем:

1. Запустите `npm run test:max <TOKEN>` для диагностики
2. Проверьте логи приложения
3. Обратитесь к документации MAX API
4. Создайте issue в репозитории проекта
