# SMM Phoenix - Архитектура платформ

## Обзор экосистемы

SMM Phoenix поддерживает 4 платформы для автопостинга:

| Платформа | Тип | Контейнер | Бридж/Init | Токен |
|-----------|-----|-----------|------------|-------|
| **VK** | Соцсеть | iframe | vk_bridge / VKWebAppInit | user/community/service |
| **OK** | Соцсеть | iframe | ok_bridge_fapi / FAPI.init | session_key + app_key |
| **MAX** | Мессенджер | — | HTTP API | Bearer token |
| **Telegram** | Мессенджер | — | HTTPS / bot_token | Bot token |

---

## 1. VK (ВКонтакте)

### 1.1 Платформа

- **ID:** `vk`
- **Название:** VK
- **Тип:** social_network
- **Подсистемы:** mini_apps, vk_api, auth, payments, ads, widgets, analytics

### 1.2 Мини-приложения VK

| Параметр | Значение |
|----------|----------|
| Контейнер | iframe |
| Бридж | `vk_bridge` |
| Обязательная инициализация | `VKWebAppInit` |

**Launch Parameters:**
- `vk_user_id` (integer)
- `vk_app_id` (integer)
- `vk_access_token_settings` (string)
- `vk_platform` (string)
- `vk_are_notifications_enabled` (boolean)

**Capabilities:**
- **user_data:** get_user_info, get_email, get_phone
- **api:** call_api_method
- **payments:** vk_pay, subscriptions
- **ads:** native_ads, banner_ads
- **navigation:** set_location, open_app, close_app
- **ui:** resize_window, set_view_settings
- **device:** vibration, flashlight, sensors
- **storage:** storage_set, storage_get

### 1.3 VK Bridge Events

| Группа | События |
|--------|---------|
| **service** | VKWebAppInit, VKWebAppGetLaunchParams, VKWebAppGetConfig |
| **auth** | VKWebAppGetAuthToken, VKWebAppGetCommunityToken |
| **ui** | VKWebAppResizeWindow, VKWebAppSetViewSettings |
| **navigation** | VKWebAppSetLocation, VKWebAppOpenApp, VKWebAppClose |
| **monetization** | VKWebAppShowNativeAds, VKWebAppShowBannerAd, VKWebAppOpenPayForm |
| **users** | VKWebAppGetUserInfo, VKWebAppGetEmail, VKWebAppGetPhoneNumber |
| **storage** | VKWebAppStorageSet, VKWebAppStorageGet |
| **device** | VKWebAppTapticImpactOccurred, VKWebAppFlashSetLevel, VKWebAppAccelerometerStart |

### 1.4 VK API

**Аутентификация:**
- `user_token` — client_side
- `community_token` — server_side
- `service_token` — server_side

**Сущности:**
users, groups, friends, photos, videos, wall, stats, messages

### 1.5 Модерация VK

**Требования:**
- app_must_start_without_errors
- vk_bridge_must_be_initialized
- must_not_be_external_site
- must_handle_launch_params
- must_have_real_functionality
- must_follow_content_rules

**Частые ошибки:**
- no_vkwebappinit
- bridge_not_connected
- white_screen
- js_errors
- external_site_redirect
- no_functionality

### 1.6 Публикация VK

**Шаги:**
1. create_app_in_dev_panel
2. configure_platforms
3. upload_icons_and_description
4. set_app_url
5. test_in_sandbox
6. submit_for_moderation

### 1.7 Продвижение VK

**Инструменты:**
- истории, шеры, виджеты, рекомендации, реклама, сообщества

### 1.8 Реализация в SMM Phoenix

**ГИБРИДНЫЙ ПОДХОД:**
- **VK Mini App:** Используется VK Bridge (`VKWebAppGetAuthToken`)
- **Electron Desktop:** Используется OAuth 2.0 Implicit Flow (custom protocol `smmphoenix://`)

**Файлы:**
- `main/vk-auth-service.js` — авторизация (гибридная)
- `main/vk-publish-service.js` — публикация
- `main/vk-scheduler-service.js` — планировщик
- `renderer/src/utils/vkBridge.js` — утилиты VK Bridge
- `renderer/src/components/VKAuthStatus.js` — UI

**IPC API:**
```javascript
// Для VK Mini App (через VK Bridge)
const tokenData = await window.electronAPI.vk.authWithToken(accessToken, userId);

// Для Electron Desktop (OAuth 2.0)
await window.electronAPI.vk.authStart();
await window.electronAPI.vk.getStatus();
await window.electronAPI.vk.logout();
await window.electronAPI.vk.getGroups();
await window.electronAPI.vk.publish(postId, postData);
```

**VK Bridge методы (renderer):**
```javascript
import { getVkAccessToken, getVkUserInfo, initVkApp } from './utils/vkBridge';

// Инициализация VK Mini App
await initVkApp();

// Получение токена через VK Bridge
const tokenData = await getVkAccessToken('email,offline');

// Отправка токена в main process
const result = await window.electronAPI.vk.authWithToken(
  tokenData.accessToken,
  tokenData.userId
);
```

---

## 2. OK (Одноклассники)

### 2.1 Платформа

- **ID:** `ok`
- **Название:** Odnoklassniki
- **Тип:** social_network
- **Подсистемы:** ok_apps, ok_api, auth, payments, social_mechanics, notifications

### 2.2 Мини-приложения OK

| Параметр | Значение |
|----------|----------|
| Контейнер | iframe |
| Бридж | `ok_bridge_fapi` |
| Обязательная инициализация | `FAPI.init` |

**Launch Parameters:**
- `logged_user_id` (integer)
- `session_key` (string)
- `auth_sig` (string)
- `application_key` (string)
- `refplace` (string)
- `custom_args` (string)

**Capabilities:**
- **user_data:** get_current_user
- **api:** fapi_client_call
- **payments:** ok_payments
- **social:** invites, achievements, feed_post
- **notifications:** send_notification

### 2.3 OK Bridge FAPI

**Инициализация:** `FAPI.init`

**Методы:**
| Группа | Методы |
|--------|--------|
| **api** | FAPI.Client.call |
| **payments** | FAPI.UI.showPayment |
| **social** | FAPI.UI.showInvite |
| **notifications** | FAPI.UI.showNotification |

### 2.4 OK API

**Аутентификация:**
- `session_key` — client_side
- `application_key` — server_side
- `auth_sig` — signature_validation

**Сущности:**
users, groups, friends, feed, payments

### 2.5 Модерация OK

**Требования:**
- app_must_start_in_ok_iframe
- fapi_must_be_initialized
- must_handle_ok_launch_params
- must_not_be_external_site
- must_have_real_functionality
- must_follow_ok_content_rules

**Частые ошибки:**
- no_fapi_init
- missing_launch_params
- js_errors
- white_screen
- external_site_redirect

### 2.6 Публикация OK

**Шаги:**
1. create_ok_app
2. configure_launch_url
3. set_permissions
4. upload_assets
5. test_in_ok_container
6. submit_for_moderation

### 2.7 Продвижение OK

**Инструменты:**
- invites, feed_posts, notifications, widgets, paid_promotion

### 2.8 Реализация в SMM Phoenix

**Файлы:**
- `main/ok-auth-service.js` — авторизация через VK ID
- `main/ok-widget-auth-service.js` — авторизация через VK ID Widget
- `main/ok-publish-service.js` — публикация
- `main/ok-scheduler-service.js` — планировщик
- `renderer/src/components/OKAuthStatus.js` — UI

**IPC API:**
```javascript
window.electronAPI.ok.authStart()
window.electronAPI.ok.getStatus()
window.electronAPI.ok.logout()
window.electronAPI.ok.getGroups()
window.electronAPI.ok.publish(postId, postData)

// Widget API
window.electronAPI.okWidget.authStart()
window.electronAPI.okWidget.getStatus()
window.electronAPI.okWidget.logout()
window.electronAPI.okWidget.onAuthSuccess(callback)
window.electronAPI.okWidget.onAuthError(callback)
```

---

## 3. MAX (MAX Messenger)

### 3.1 Платформа

- **ID:** `max`
- **Название:** MAX Messenger
- **Тип:** messenger
- **Подсистемы:** bot_api, broadcast_api, analytics_api, webhooks, auth

### 3.2 MAX API

**Base URL:** `https://platform-api.max.ru`

**Аутентификация:**
- Тип токена: `bearer_token`
- Транспорт: `http_header` (Authorization: <token>)

**HTTP Методы:**
GET, POST, PUT, DELETE, PATCH

**Core Concepts:**
bots, chats, messages, webhooks, broadcasts, users

**Endpoints Groups:**

| Группа | Методы |
|--------|--------|
| **messages** | send_message, send_file, send_location, get_messages, get_messages_queue, clear_messages_queue |
| **chats** | create_chat, get_chat, update_chat, delete_chat |
| **groups** | create_group, set_group_subject |
| **webhooks** | configure_webhook, receive_events |
| **instances** | get_qr, get_status, reboot, exit |
| **broadcast** | create_campaign, schedule_campaign, get_campaign_stats |

### 3.3 Модерация MAX

**Заметки:**
- no_classical_store_moderation
- bot_and_api_usage_must_follow_terms
- respect_rate_limits
- secure_token_storage_required

### 3.4 Публикация MAX

**Шаги:**
1. register_developer_or_company
2. get_api_token
3. configure_webhook_url
4. create_bot_or_instance
5. test_sending_and_receiving_messages
6. deploy_to_production

### 3.5 Продвижение MAX

**Инструменты:**
- broadcast_campaigns
- segmented_mailing
- templates_and_personalization
- analytics_and_stats

### 3.6 Реализация в SMM Phoenix

**Файлы:**
- `main/max-auth-service.js` — авторизация (использует @maxhub/max-bot-api)
- `main/max-provider.js` — Long Polling провайдер
- `main/unified-max-provider.js` — унифицированный провайдер
- `main/max-publish-service.js` — публикация
- `main/max-scheduler-service.js` — планировщик
- `renderer/src/components/MaxAuthStatus.js` — UI

**Библиотека:** `@maxhub/max-bot-api` (npm)

**IPC API:**
```javascript
window.electronAPI.max.saveToken(token, botName)
window.electronAPI.max.getStatus()
window.electronAPI.max.logout()
window.electronAPI.max.getChats()
window.electronAPI.max.getChatInfo(chatId)
window.electronAPI.max.validateChatId(chatId)
window.electronAPI.max.publish(postId, postData)
window.electronAPI.max.providerConnect()
window.electronAPI.max.providerDisconnect()
window.electronAPI.max.providerGetStatus()
window.electronAPI.max.providerOnMessage(callback)
```

**Важно:** MAX Bot API вызывается **ТОЛЬКО** из Node.js (Electron Main Process), НЕ из React/Renderer.

---

## 4. Telegram

### 4.1 Платформа

- **ID:** `telegram`
- **Название:** Telegram
- **Тип:** messenger
- **Подсистемы:** bot_api, updates, webhooks, inline_mode, payments, chats, files

### 4.2 Telegram Bot API

**Аутентификация:**
- Тип токена: `bot_token`
- Транспорт: `https`

**Update Delivery:**
- **Методы:** getUpdates (polling), webhook
- **Типы обновлений:**
  - message, edited_message
  - channel_post
  - callback_query
  - inline_query, chosen_inline_result
  - shipping_query, pre_checkout_query
  - poll, poll_answer
  - chat_member, my_chat_member

**Методы API:**

| Группа | Методы |
|--------|--------|
| **messages** | sendMessage, sendPhoto, sendDocument, sendVideo, sendAudio, sendVoice, sendMediaGroup, sendLocation, sendContact, sendPoll, sendDice |
| **chats** | getChat, getChatAdministrators, getChatMember, getChatMemberCount |
| **inline** | answerInlineQuery |
| **payments** | sendInvoice, answerShippingQuery, answerPreCheckoutQuery |
| **files** | getFile |

### 4.3 Реализация в SMM Phoenix

**Файлы:**
- `main/telegram-auth-service.js` — авторизация (Bot Token)
- `main/telegram-publish-service.js` — публикация
- `main/telegram-scheduler-service.js` — планировщик
- `renderer/src/components/TelegramAuthStatus.js` — UI (требуется создать)

**IPC API:**
```javascript
window.electronAPI.telegram.setToken(token)
window.electronAPI.telegram.getStatus()
window.electronAPI.telegram.logout()
window.electronAPI.telegram.getChats()
window.electronAPI.telegram.getChatById(chatId)
window.electronAPI.telegram.publish(postId, postData)
```

**Особенности реализации:**
- Используется Bot API (НЕ User API)
- Бот должен быть добавлен в канал/группу как администратор
- Для получения чатов используется getUpdates (fallback: getMyCommands)
- Поддержка отправки медиагрупп (sendMediaGroup)

---

## 5. Сравнительная таблица платформ

### 5.1 Архитектура

| Характеристика | VK | OK | MAX | Telegram |
|----------------|----|----|-----|----------|
| **Тип** | Соцсеть | Соцсеть | Мессенджер | Мессенджер |
| **Контейнер** | iframe | iframe | — | — |
| **Bridge** | vk_bridge | ok_bridge_fapi | — | — |
| **Init** | VKWebAppInit | FAPI.init | — | — |
| **API Transport** | HTTPS | HTTPS | HTTPS | HTTPS |
| **Auth Type** | OAuth 2.0 | OAuth + signature | Bearer token | Bot token |

### 5.2 Публикация

| Платформа | Метод публикации | Медиа | Планировщик |
|-----------|------------------|-------|-------------|
| **VK** | wall.post, photos.getWallUploadServer | фото, видео, документы | ✅ |
| **OK** | mediatopic.post | фото, видео | ✅ |
| **MAX** | POST /messages | фото, видео, файлы | ✅ |
| **Telegram** | sendMessage, sendMediaGroup | фото, видео, документы | ✅ |

### 5.3 Авторизация в SMM Phoenix

| Платформа | Сервис авторизации | Валидация | Хранение токена |
|-----------|-------------------|-----------|-----------------|
| **VK** | vk-auth-service.js | OAuth redirect | SQLite (AES-256-GCM) |
| **OK** | ok-auth-service.js, ok-widget-auth-service.js | VK ID Widget | SQLite (AES-256-GCM) |
| **MAX** | max-auth-service.js | bot.api.getMyInfo() | SQLite (AES-256-GCM) |
| **Telegram** | telegram-auth-service.js | getMe | SQLite (AES-256-GCM) |

---

## 6. Общая архитектура SMM Phoenix

```
┌─────────────────────────────────────────────────────────────────────┐
│                         SMM Phoenix Architecture                     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────────┐              ┌─────────────────┐              │
│  │  Main Process   │◄────IPC────►│ Renderer Proc.  │              │
│  │   (Node.js)     │              │   (React)       │              │
│  └────────┬────────┘              └────────┬────────┘              │
│           │                                │                        │
│  ┌────────▼────────────────────────────────▼────────┐              │
│  │              Auth Services                        │              │
│  │  • VK Auth Service     • OK Auth Service         │              │
│  │  • OK Widget Auth      • MAX Auth Service        │              │
│  │  • Telegram Auth Service                          │              │
│  ├───────────────────────────────────────────────────┤              │
│  │              Publish Services                     │              │
│  │  • VK Publish        • OK Publish                │              │
│  │  • MAX Publish       • Telegram Publish          │              │
│  ├───────────────────────────────────────────────────┤              │
│  │              Scheduler Services                   │              │
│  │  • Unified Scheduler (VK, OK, MAX, Telegram)     │              │
│  ├───────────────────────────────────────────────────┤              │
│  │              Providers                            │              │
│  │  • MAX Provider (Long Polling)                   │              │
│  │  • Unified MAX Provider                           │              │
│  ├───────────────────────────────────────────────────┤              │
│  │              Media Services                       │              │
│  │  • Media Processor    • Media Inspector          │              │
│  │  • Media Store        • Converter                │              │
│  ├───────────────────────────────────────────────────┤              │
│  │              Infrastructure                       │              │
│  │  • Database (SQLite)  • Logger                   │              │
│  │  • Rate Limiter       • Tray Service             │              │
│  │  • Token Encryption                               │              │
│  └───────────────────────────────────────────────────┘              │
│                                                                     │
│  ┌──────────────────────────────────────────────────┐               │
│  │              External APIs                        │              │
│  │  VK API  │  OK API  │  MAX API  │  Telegram API │              │
│  └──────────────────────────────────────────────────┘               │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 7. IPC API Reference (кратко)

### Posts
```javascript
window.electronAPI.posts.getAll()
window.electronAPI.posts.get(id)
window.electronAPI.posts.save(post)
window.electronAPI.posts.delete(id)
```

### Scheduler
```javascript
window.electronAPI.scheduler.start(interval)
window.electronAPI.scheduler.stop()
window.electronAPI.scheduler.getStatus()
window.electronAPI.scheduler.deletePost(postId)
window.electronAPI.scheduler.onPostReady(callback)
```

### Media
```javascript
window.electronAPI.media.inspect(filePath)
window.electronAPI.media.inspectMultiple(filePaths)
window.electronAPI.media.pick()
window.electronAPI.media.pickMultiple()
```

### Media Store
```javascript
window.electronAPI.mediaStore.add(sourcePath)
window.electronAPI.mediaStore.addMultiple(sourcePaths)
window.electronAPI.mediaStore.get(id)
window.electronAPI.mediaStore.getAll()
window.electronAPI.mediaStore.delete(id)
window.electronAPI.mediaStore.cleanup(usedIds)
window.electronAPI.mediaStore.getStats()
```

### Tokens
```javascript
window.electronAPI.tokens.get(platform)
window.electronAPI.tokens.save(platform, tokenData)
window.electronAPI.tokens.delete(platform)
```

---

## 8. Безопасность

### 8.1 Шифрование токенов

Все токены шифруются перед сохранением в БД с помощью `token-encryption-service.js`.

**Алгоритм:** AES-256-GCM

### 8.2 Context Isolation

Renderer процесс изолирован от main процесса через Context Bridge.

### 8.3 Rate Limiting

Все IPC запросы защищены rate limiter'ом (100 запросов в минуту).

### 8.4 Маскирование чувствительных данных

Логгер автоматически маскирует токены, пароли и секреты.

### 8.5 Валидация входных данных

Все входные данные валидируются через Joi схемы (`validation-schemas.js`).

---

## 9. Требования к системе

- Windows 7/8/10/11, macOS 10.12+, или Linux
- Node.js 16+
- Доступ к интернету для авторизации и публикации

---

## 10. Скрипты

### Разработка
```bash
npm run dev          # запуск приложения в режиме разработки
npm run dev:renderer # запуск React dev server
```

### Сборка
```bash
npm run build        # сборка React приложения
npm run build:app    # сборка Electron приложения
```

### Тестирование
```bash
npm test             # запуск unit тестов
npm run test:max <TOKEN>  # интеграционный самотест MAX Bot API
```

### Сервисы
```bash
npm run start:ok-auth-backend  # запуск OK auth backend
npm run start:vkid-backend     # запуск VK ID backend
```

---

## 11. Зависимости

### Main Process
- `electron` — Фреймворк для десктопных приложений
- `sqlite3` — База данных
- `axios` — HTTP клиент
- `form-data` — Мультипарт данные
- `fluent-ffmpeg` — Обработка видео
- `sharp` — Обработка изображений
- `joi` — Валидация данных
- `@maxhub/max-bot-api` — MAX Bot API SDK

### Renderer Process
- `react` — UI фреймворк
- `react-dom` — React для браузера
- `@vkid/sdk` — VK ID SDK

---

## 12. Ссылки

### Документация платформ
- [VK API](https://dev.vk.com/)
- [VK Mini Apps](https://dev.vk.com/mini-apps/)
- [OK API](https://apiok.ru/dev)
- [MAX Bot API](https://dev.max.ru/docs/chatbots/bots-coding/prepare)
- [Telegram Bot API](https://core.telegram.org/bots/api)

### Внутренняя документация
- `docs/ARCHITECTURE.md` — Общая архитектура
- `docs/IPC_API.md` — IPC API Reference
- `docs/MAX_API_DOCUMENTATION.md` — MAX API
- `docs/max.md` — MAX Bot API Integration Guide
- `docs/DOCUMENTATION_AUDIT.md` — Аудит документации

---

**Документ обновлён:** 2026-02-24
**Версия:** 1.0
