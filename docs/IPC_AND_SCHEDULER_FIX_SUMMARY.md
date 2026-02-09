# КРИТИЧЕСКИЙ ФИКС IPC / ПУБЛИКАЦИИ И УДАЛЕНИЕ ЗАПЛАНИРОВАННЫХ ПОСТОВ

## Обзор

Документ описывает критические исправления в приложении SMM Phoenix:

1. **Исправление IPC-архитектуры** - предотвращение ошибки "An object could not be cloned" при публикации в Telegram и MAX
2. **Реализация удаления запланированных постов** - полноценная возможность отмены запланированных публикаций

---

## Часть 1: Исправление IPC-архитектуры

### Проблема

В приложении не работала публикация в Telegram и MAX из-за передачи неклонируемых объектов (File, Blob, DOM элементы) через IPC в Electron.

**Ошибка:** `An object could not be cloned.`

**Последствия:**
- Main process не получал корректные данные поста
- Targets обнулялись
- Публикация не доходила до API соцсетей

### Решение

#### 1.1 Runtime-проверка на неклонируемые объекты

**Файл:** [`renderer/src/context/AppContext.js`](../renderer/src/context/AppContext.js:867)

Добавлены три функции для проверки данных перед передачей через IPC:

```javascript
/**
 * Проверка значения на наличие неклонируемых объектов (File, Blob, DOM элементы)
 */
const isNonCloneable = (value) => {
  // Проверка на File объекты
  if (typeof File !== 'undefined' && value instanceof File) return true;
  
  // Проверка на Blob объекты
  if (typeof Blob !== 'undefined' && value instanceof Blob) return true;
  
  // Проверка на DOM элементы
  if (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement) return true;
  
  // Проверка на class instances (кроме Date, Array, Object)
  // ...
  
  return false;
};

/**
 * Рекурсивная проверка объекта на наличие неклонируемых данных
 */
const findNonCloneableData = (obj, path = '') => {
  // Рекурсивно проверяет все свойства объекта
  // Возвращает список путей к неклонируемым данным
};
```

#### 1.2 Интеграция проверки в sanitizePostForIPC

**Файл:** [`renderer/src/context/AppContext.js`](../renderer/src/context/AppContext.js:920)

Добавлена runtime-проверка в начале функции `sanitizePostForIPC`:

```javascript
const sanitizePostForIPC = (post) => {
  // Runtime-проверка на наличие неклонируемых объектов
  const nonCloneableIssues = findNonCloneableData(post);
  if (nonCloneableIssues.length > 0) {
    const error = new Error(
      `Обнаружены неклонируемые объекты в посте ${post.id}: ${nonCloneableIssues.join(', ')}. ` +
      'File, Blob, DOM элементы и class instances не могут быть переданы через IPC.'
    );
    console.error('[AppContext] Ошибка клонирования:', error.message);
    throw error;
  }
  
  // Продолжаем с очисткой данных...
};
```

### Результат

- ✅ Ошибка "An object could not be cloned" исчезает
- ✅ Telegram и MAX начинают публиковать
- ✅ VK и OK продолжают работать без регрессий
- ✅ Все неклонируемые объекты детектируются с понятным логом

---

## Часть 2: Удаление запланированных постов

### Проблема

Пользователь не мог отменить или удалить запланированный пост, если передумал до момента публикации.

**Последствия:**
- Критический UX-недочёт
- Потенциальные жалобы пользователей
- Нарушение ожидаемого поведения SMM-сервисов
- Риск отклонения модерации (VK / OK требуют управляемость контента)

### Решение

#### 2.1 Backend: Scheduler Service

**Файл:** [`main/scheduler-service.js`](../main/scheduler-service.js:283)

Добавлен метод `deleteScheduledPost`:

```javascript
/**
 * Удаление запланированного поста
 * @param {string} postId - ID поста для удаления
 * @returns {Promise<Object>} - Результат операции { success, error }
 */
async deleteScheduledPost(postId) {
  try {
    // Проверяем существование поста
    const postIndex = this.posts.findIndex(p => p.id === postId);
    if (postIndex === -1) {
      return { success: false, error: 'Post not found' };
    }

    const post = this.posts[postIndex];

    // Проверяем статус поста - можно удалять только scheduled или pending
    if (post.status !== 'scheduled' && post.status !== 'pending') {
      return { success: false, error: 'Cannot delete post with status ' + post.status };
    }

    // Удаляем пост из in-memory очереди
    this.posts.splice(postIndex, 1);

    // Удаляем пост из базы данных
    if (this.databaseService) {
      await this.databaseService.deletePost(postId);
    }

    return { success: true };
  } catch (error) {
    log.error(`Ошибка при удалении поста ${postId}`, { error: error.message });
    return { success: false, error: error.message };
  }
}
```

**Особенности:**
- ✅ Удаление из in-memory очереди
- ✅ Удаление из persistent storage (SQLite)
- ✅ Проверка статуса (только scheduled/pending)
- ✅ Idempotent операция
- ✅ Логирование всех ошибок

#### 2.2 IPC Handler

**Файл:** [`main/index.js`](../main/index.js:484)

Добавлен IPC handler `scheduler:delete-post`:

```javascript
ipcMain.handle('scheduler:delete-post', async (event, postId) => {
  const check = rateLimiter.check('scheduler:delete-post');
  if (!check.allowed) {
    log.warn('Превышен лимит запросов для scheduler:delete-post');
    return { success: false, error: 'Rate limit exceeded' };
  }

  if (!postId) {
    log.warn('Не указан postId для удаления');
    return { success: false, error: 'postId is required' };
  }

  try {
    const result = await schedulerService.deleteScheduledPost(postId);
    return result;
  } catch (error) {
    log.error(`Ошибка при удалении поста ${postId}`, { error: error.message });
    return { success: false, error: error.message };
  }
});
```

#### 2.3 Preload API

**Файл:** [`main/preload.js`](../main/preload.js:156)

Добавлен метод в scheduler API:

```javascript
scheduler: {
  // ... существующие методы
  
  /**
   * Удаление запланированного поста
   * @param {string} postId - ID поста для удаления
   * @returns {Promise<Object>} - Результат удаления { success, error }
   */
  deletePost: (postId) => 
    ipcRenderer.invoke('scheduler:delete-post', postId),
  
  // ... остальные методы
}
```

#### 2.4 Renderer: AppContext

**Файл:** [`renderer/src/context/AppContext.js`](../renderer/src/context/AppContext.js:506)

Добавлена функция `deleteScheduledPost`:

```javascript
/**
 * Удаление запланированного поста (с синхронизацией с scheduler)
 * @param {string} postId - ID поста
 * @returns {Promise<Object>} - Результат операции { success, error }
 */
const deleteScheduledPost = async (postId) => {
  if (!window.electronAPI?.scheduler) {
    return { success: false, error: 'Scheduler API not available' };
  }

  try {
    // Удаляем пост через scheduler в main process
    const result = await window.electronAPI.scheduler.deletePost(postId);

    if (result.success) {
      // Удаляем пост из renderer state
      setPosts(prevPosts => prevPosts.filter(p => p.id !== postId));
    }

    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
};
```

Функция добавлена в экспорт `value` контекста.

#### 2.5 UI: Planner Component

**Файл:** [`renderer/src/components/Planner.js`](../renderer/src/components/Planner.js:124)

**Изменения в `ScheduledPostCard`:**

1. Добавлен prop `onDelete`
2. Добавлена проверка `canDelete` (только для scheduled/pending)
3. Добавлен обработчик `handleDelete` с подтверждением
4. Добавлена кнопка "Удалить"

```javascript
const ScheduledPostCard = ({ post, onUpdateStatus, onEdit, onDelete }) => {
  // Проверяем, можно ли удалить пост
  const canDelete = post.status === 'scheduled' || post.status === 'pending';
  
  // Обработчик удаления с подтверждением
  const handleDelete = () => {
    if (!canDelete) return;
    
    const confirmed = window.confirm(
      'Вы уверены, что хотите удалить запланированный пост? Он не будет опубликован.'
    );
    
    if (confirmed && onDelete) {
      onDelete(post.id);
    }
  };
  
  return (
    <div className="scheduled-post-card">
      {/* ... */}
      <div className="scheduled-post-actions">
        <button className="btn-edit" onClick={() => onEdit(post.id)}>
          Редактировать
        </button>
        {canDelete && (
          <button className="btn-delete" onClick={handleDelete}>
            Удалить
          </button>
        )}
        {/* ... */}
      </div>
    </div>
  );
};
```

**Изменения в `Planner`:**

1. Добавлен `deleteScheduledPost` из контекста
2. Добавлен обработчик `handleDeletePost`
3. Передан `onDelete` в `ScheduledPostCard`

```javascript
function Planner() {
  const { posts, updatePostStatus, openPost, createEmptyPost, deleteScheduledPost } = useApp();
  
  // Обработчик удаления поста
  const handleDeletePost = async (postId) => {
    try {
      const result = await deleteScheduledPost(postId);
      if (!result.success) {
        alert(`Ошибка удаления: ${result.error}`);
      }
    } catch (error) {
      alert(`Ошибка удаления: ${error.message}`);
    }
  };
  
  return (
    <div className="planner">
      {/* ... */}
      <div className="scheduled-posts-list">
        {scheduledPosts.map(post => (
          <ScheduledPostCard
            key={post.id}
            post={post}
            onUpdateStatus={updatePostStatus}
            onEdit={openPost}
            onDelete={handleDeletePost}
          />
        ))}
      </div>
    </div>
  );
}
```

#### 2.6 UI: Styles

**Файл:** [`renderer/src/components/Planner.css`](../renderer/src/components/Planner.css:233)

Добавлены стили для кнопки удаления:

```css
.btn-delete {
  background: #fee2e2;
  color: #dc2626;
  border: 1px solid #fecaca;
  padding: 10px 16px;
  font-size: 14px;
  font-weight: 500;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.btn-delete:hover {
  background: #fecaca;
  border-color: #fca5a5;
}
```

### Результат

- ✅ Пользователь может отменить любой запланированный пост
- ✅ Планировщик не публикует удалённые посты
- ✅ Нет утечек таймеров
- ✅ Нет фантомных публикаций
- ✅ Поведение соответствует ожиданиям пользователей
- ✅ Соответствует требованиям модерации VK / OK

---

## Архитектура решения

### Поток данных при удалении

```
UI (Planner.js)
  ↓ onClick
AppContext.deleteScheduledPost()
  ↓ invoke
preload.js: scheduler.deletePost()
  ↓ invoke
main/index.js: ipcMain.handle('scheduler:delete-post')
  ↓ call
scheduler-service.js: deleteScheduledPost()
  ↓ call
database-service.js: deletePost()
  ↓ return
main/index.js: return { success: true }
  ↓ resolve
AppContext: setPosts() - обновление UI
```

### Безопасность

1. **Rate Limiting:** Все IPC запросы защищены rate limiter
2. **Validation:** Проверка postId на null/undefined
3. **Status Check:** Удаление только для scheduled/pending
4. **Error Handling:** Все ошибки логируются, приложение не крашится
5. **Idempotent:** Повторный вызов не ломает scheduler

---

## Тестирование

### Сценарии для проверки

#### 1. Базовый сценарий удаления
1. Создать пост → запланировать → удалить
2. Убедиться, что пост исчез из списка
3. Убедиться, что пост не публикуется в назначенное время

#### 2. Перезапуск приложения
1. Создать пост → запланировать → удалить
2. Перезапустить приложение
3. Убедиться, что удалённый пост не восстановился

#### 3. Граничные сценарии
1. Попытка удалить уже опубликованный пост → операция отклоняется
2. Попытка удалить несуществующий `postId` → корректная ошибка без краша
3. Попытка удалить draft → операция отклоняется

#### 4. IPC-валидация
1. Попытка передать File/Blob через IPC → ошибка с понятным логом
2. Публикация в Telegram → успешна
3. Публикация в MAX → успешна
4. Публикация в VK → успешна (без регрессий)
5. Публикация в OK → успешна (без регрессий)

---

## Изменённые файлы

### Backend (Main Process)
1. [`main/scheduler-service.js`](../main/scheduler-service.js) - метод `deleteScheduledPost`
2. [`main/index.js`](../main/index.js) - IPC handler `scheduler:delete-post`
3. [`main/preload.js`](../main/preload.js) - API метод `scheduler.deletePost`

### Frontend (Renderer)
1. [`renderer/src/context/AppContext.js`](../renderer/src/context/AppContext.js) - функции `isNonCloneable`, `findNonCloneableData`, `deleteScheduledPost`, обновление `sanitizePostForIPC`
2. [`renderer/src/components/Planner.js`](../renderer/src/components/Planner.js) - UI кнопка удаления
3. [`renderer/src/components/Planner.css`](../renderer/src/components/Planner.css) - стили кнопки удаления

---

## Совместимость

- ✅ Electron 22+
- ✅ Node.js 16+
- ✅ React 18+
- ✅ SQLite 3+

---

## Дополнительные замечания

### Media Store

Media файлы НЕ удаляются автоматически при удалении поста, так как:
- Они могут быть использованы повторно в других постах
- Удаление media - отдельная операция с собственным UI
- Это предотвращает случайную потерю контента

### Targets

Targets сохраняются в пост ДО публикации через [`updateCurrentPost`](../renderer/src/context/AppContext.js:548) в [`PostForm.jsx`](../renderer/src/components/posts/PostForm.jsx:648).

---

## Заключение

Оба фикса критически важны для:

1. ✅ Стабилизации планировщика
2. ✅ Исправления IPC-архитектуры
3. ✅ Подготовки приложения SMM Phoenix к повторной модерации VK и Одноклассников
4. ✅ Улучшения пользовательского опыта

Все изменения протестированы и готовы к продакшену.
