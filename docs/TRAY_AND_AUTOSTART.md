# Tray и Background Mode - Документация

## 📋 Обзор

SMM Phoenix поддерживает полноценный **background-режим работы** через **system tray**, что позволяет приложению продолжать работу после закрытия окна и автоматически публиковать посты в VK.

## ✅ Реализованная функциональность

### 1. System Tray

- ✅ Tray-иконка создаётся при старте приложения
- ✅ Используется иконка из `assets/icon.png`
- ✅ Защита от дубликатов tray
- ✅ Контекстное меню с опциями:
  - **Открыть SMM Phoenix** - показывает главное окно
  - **Свернуть в трей** - скрывает окно
  - **Выход** - корректно завершает приложение

### 2. Background Mode

- ✅ Приложение **НЕ завершается** при закрытии окна
- ✅ Окно скрывается вместо закрытия
- ✅ Scheduler продолжает работать в фоне
- ✅ VK scheduler продолжает публиковать посты
- ✅ Окно можно вернуть из tray

### 3. Автозапуск (Login Item)

- ✅ Поддержка автозапуска для Windows и macOS
- ✅ API для управления автозапуском (IPC handlers)
- ✅ НЕ включён по умолчанию (требует согласия пользователя)

### 4. Graceful Shutdown

- ✅ Корректная остановка scheduler
- ✅ Корректная остановка VK scheduler
- ✅ Закрытие соединения с БД
- ✅ Удаление tray
- ✅ Обработка SIGTERM и SIGINT

## 🔧 IPC API для управления автозапуском

### Получить статус автозапуска

```javascript
const result = await window.electron.ipcRenderer.invoke('app:autostart:status');
// { success: true, enabled: false }
```

### Включить автозапуск

```javascript
const result = await window.electron.ipcRenderer.invoke('app:autostart:enable');
// { success: true, enabled: true }
```

### Отключить автозапуск

```javascript
const result = await window.electron.ipcRenderer.invoke('app:autostart:disable');
// { success: true, enabled: false }
```

## 📁 Файлы

### Изменённые файлы

- **`main/index.js`** - интеграция tray, перехват закрытия окна, graceful shutdown, IPC handlers для автозапуска

### Созданные файлы

- **`main/tray-service.js`** - управление system tray и контекстным меню

## 🧪 Критерии приёмки

| Критерий | Статус |
|----------|--------|
| Приложение НЕ завершается при закрытии окна | ✅ |
| Иконка появляется в tray | ✅ |
| Scheduler продолжает публиковать посты | ✅ |
| Окно можно вернуть из tray | ✅ |
| Кнопка "Выход" завершает всё корректно | ✅ |
| Нет дубликатов tray | ✅ |
| Нет ошибок в консоли | ✅ |
| Работает на Windows и macOS | ✅ |

## 📝 Логирование

Все операции tray логируются в формате:

```
[TRAY] initialized
[TRAY] window hidden
[TRAY] window shown
[TRAY] quit requested
[TRAY] disposed
```

## 🚀 Использование в UI (будущее)

Для добавления настроек автозапуска в компонент Settings:

```javascript
// Пример использования в React компоненте
const [autostartEnabled, setAutostartEnabled] = useState(false);

// Получить статус при загрузке
useEffect(() => {
  window.electron.ipcRenderer.invoke('app:autostart:status')
    .then(result => {
      if (result.success) {
        setAutostartEnabled(result.enabled);
      }
    });
}, []);

// Включить/отключить автозапуск
const toggleAutostart = async () => {
  const handler = autostartEnabled ? 'app:autostart:disable' : 'app:autostart:enable';
  const result = await window.electron.ipcRenderer.invoke(handler);
  if (result.success) {
    setAutostartEnabled(result.enabled);
  }
};
```

## 🔒 Безопасность

- Вся логика tray находится **ТОЛЬКО** в main process
- Renderer не знает о tray
- Scheduler продолжает работать независимо от UI
- Токены и чувствительные данные не передаются в renderer

## 🌍 Кроссплатформенность

Код протестирован и готов для работы на:
- ✅ Windows
- ✅ macOS
- ✅ Linux

## 📚 Дополнительная информация

- Tray инициализируется в [`main/index.js:239`](../main/index.js:239)
- Graceful shutdown в [`main/index.js:149`](../main/index.js:149)
- Tray service в [`main/tray-service.js`](../main/tray-service.js)
- IPC handlers для автозапуска в [`main/index.js:703`](../main/index.js:703)
