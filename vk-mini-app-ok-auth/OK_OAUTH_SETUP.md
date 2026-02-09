# Настройка OAuth в кабинете Одноклассников

## 📋 Обзор

Этот документ описывает процесс настройки OAuth авторизации в кабинете разработчика Одноклассников (OK).

## ⚠️ Важные требования

1. **Redirect URI должен быть публичным HTTPS доменом**
   - ❌ НЕ используйте `localhost`
   - ❌ НЕ используйте HTTP
   - ✅ Используйте `https://crazytravelagent.ru/api/auth/ok/callback`

2. **Redirect URI должен совпадать с настройками backend**
   - Символ в символ
   - Включая протокол (https://)
   - Включая путь (/api/auth/ok/callback)

## 🚀 Настройка OAuth

### Шаг 1. Вход в кабинет разработчика

1. Перейдите на [https://apiok.ru/dev/applications](https://apiok.ru/dev/applications)
2. Войдите в свой аккаунт Одноклассников

### Шаг 2. Выбор или создание приложения

1. Если приложение с ID `512005050968` уже существует, выберите его
2. Если нет, создайте новое приложение:
   - Нажмите "Создать приложение"
   - Заполните название и описание
   - Выберите тип приложения "Веб-приложение"
   - Сохраните приложение

### Шаг 3. Получение учетных данных

После создания/выбора приложения вы увидите:

- **Application ID** (Client ID) - сохраните как `OK_APP_ID`
- **Public Key** - сохраните как `OK_PUBLIC_KEY`
- **Secret Key** - сохраните как `OK_SECRET_KEY`

⚠️ **Важно:** Secret Key показывается только один раз при создании. Сохраните его!

### Шаг 4. Настройка Redirect URI

1. В настройках приложения найдите раздел "Redirect URI" или "Callback URL"
2. Добавьте следующий Redirect URI:

```
https://crazytravelagent.ru/api/auth/ok/callback
```

⚠️ **Критически важно:**
- Используйте `https://`, НЕ `http://`
- Убедитесь, что путь `/api/auth/ok/callback` указан полностью
- Никаких лишних пробелов или символов
- Точный домен: `crazytravelagent.ru`

### Шаг 5. Настройка прав доступа (Scopes)

В настройках приложения добавьте следующие права доступа:

- `VALUABLE_ACCESS` - доступ к valuable access token
- `GROUP_CONTENT` - доступ к контенту групп
- `LONG_ACCESS_TOKEN` - долгосрочный токен доступа

### Шаг 6. Сохранение настроек

1. Нажмите "Сохранить" или "Apply"
2. Подождите несколько минут, пока настройки применятся
3. Проверьте, что Redirect URI отображается корректно

## ✅ Проверка настроек

### Проверка 1. Redirect URI

В кабинете разработчика проверьте, что Redirect URI выглядит так:

```
https://crazytravelagent.ru/api/auth/ok/callback
```

### Проверка 2. Права доступа

Убедитесь, что следующие права доступа включены:

- ✅ VALUABLE_ACCESS
- ✅ GROUP_CONTENT
- ✅ LONG_ACCESS_TOKEN

### Проверка 3. Учетные данные

Проверьте, что у вас есть:

- ✅ Application ID: `512005050968`
- ✅ Public Key
- ✅ Secret Key

## 🔧 Обновление .env файла

После настройки OAuth в кабинете OK обновите `.env` файл:

```bash
cd vk-mini-app-ok-auth/backend
nano .env
```

Обновите следующие переменные:

```env
# OK OAuth Credentials
OK_APP_ID=512005050968
OK_PUBLIC_KEY=CJF********ABA
OK_SECRET_KEY=BEDC******D5360F

# OK OAuth Redirect URI
OK_REDIRECT_URI=https://crazytravelagent.ru/api/auth/ok/callback
```

Сохраните файл и перезапустите backend:

```bash
pm2 restart ok-auth-bridge
```

## 🐛 Troubleshooting

### Ошибка "redirect_uri_mismatch"

**Причина:** Redirect URI в кабинете OK не совпадает с настройками backend

**Решение:**
1. Проверьте `OK_REDIRECT_URI` в .env файле:
   ```bash
   cat vk-mini-app-ok-auth/backend/.env | grep OK_REDIRECT_URI
   ```
2. Проверьте Redirect URI в кабинете OK
3. Убедитесь, что они совпадают символ в символ
4. Сохраните настройки в кабинете OK
5. Подождите несколько минут
6. Перезапустите backend:
   ```bash
   pm2 restart ok-auth-bridge
   ```

### Ошибка "invalid_client"

**Причина:** Неверный `OK_APP_ID` или `OK_SECRET_KEY`

**Решение:**
1. Проверьте `OK_APP_ID` в кабинете OK
2. Проверьте `OK_SECRET_KEY` в кабинете OK
3. Обновите .env файл
4. Перезапустите backend:
   ```bash
   pm2 restart ok-auth-bridge
   ```

### Ошибка "access_denied"

**Причина:** Пользователь отменил авторизацию или не предоставил необходимые права

**Решение:**
1. Проверьте, что все необходимые права доступа добавлены в кабинете OK
2. Попросите пользователя повторить авторизацию
3. Убедитесь, что пользователь авторизован в OK

### Ошибка "invalid_scope"

**Причина:** Неверные права доступа (scopes)

**Решение:**
1. Проверьте права доступа в кабинете OK
2. Убедитесь, что включены:
   - VALUABLE_ACCESS
   - GROUP_CONTENT
   - LONG_ACCESS_TOKEN
3. Сохраните настройки
4. Повторите авторизацию

## 📊 Мониторинг

### Проверка работоспособности OAuth

После настройки проверьте, что OAuth работает:

1. Откройте SMM Phoenix
2. Нажмите "Подключить OK"
3. Должно открыться окно с https://crazytravelagent.ru
4. Нажмите "Разрешить доступ"
5. Должна открыться страница авторизации OK
6. После авторизации OK должен отображаться как "Подключено"

### Проверка логов

```bash
# Логи backend
pm2 logs ok-auth-bridge

# Ожидаемые логи при успешной авторизации:
# [OK AUTH INFO] Запуск авторизации OK через VK Mini App...
# [OK AUTH INFO] OK_AUTH_SUCCESS получен
# [OK AUTH INFO] Токены OK сохранены успешно
```

## 🔐 Безопасность

1. **Не передавайте Secret Key в клиент**
   - Secret Key используется ТОЛЬКО на backend
   - Никогда не включайте его в frontend код

2. **Не коммитьте .env файл**
   - Добавьте .env в .gitignore
   - Используйте .env.example как шаблон

3. **Используйте HTTPS**
   - Redirect URI должен быть https://
   - Backend должен быть доступен по HTTPS

4. **Ограничьте права доступа**
   - Запрашивайте только необходимые права
   - Не используйте избыточные scopes

## 📝 Дополнительные ресурсы

- [Документация OK API](https://apiok.ru/en/dev/methods)
- [Документация OAuth OK](https://apiok.ru/en/oauth/)
- [Кабинет разработчика OK](https://apiok.ru/dev/applications)

## 🆘 Поддержка

Если возникнут проблемы:
1. Проверьте логи backend (`pm2 logs ok-auth-bridge`)
2. Проверьте настройки в кабинете OK
3. Убедитесь, что Redirect URI совпадает
4. Свяжитесь с командой разработки SMM Phoenix
