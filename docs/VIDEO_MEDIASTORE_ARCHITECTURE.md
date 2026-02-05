# Video MediaStore Architecture

## Обзор

Документация описывает архитектуру MediaStore для SMM Phoenix, обеспечивающую безопасную и эффективную работу с медиафайлами (изображениями и видео) в соответствии с требованиями VK модерации.

## Почему File запрещён

### Проблемы использования File/Blob/base64 в renderer

1. **Сериализация через IPC**: File и Blob не могут быть сериализованы через IPC (Inter-Process Communication)
   - Вызывает ошибку: `An object could not be cloned`
   - Прерывает коммуникацию между main и renderer процессами

2. **Потребление памяти**: Хранение файлов в памяти (base64) приводит к:
   - Высокому потреблению RAM
   - Замедлению работы приложения
   - Потенциальным крашам при больших файлах

3. **Безопасность**: Хранение файлов в renderer процессе небезопасно:
   - Renderer процесс имеет доступ к файловой системе
   - Потенциальная утечка чувствительных данных
   - Нарушение принципов безопасности Electron

4. **VK модерация**: VK требует:
   - Загрузку файлов с сервера (backend)
   - НЕ загрузку напрямую из Electron
   - Соблюдение правил безопасности VK ID

## Video Pipeline

### 1. Выбор файла (Electron dialog)

```javascript
// Renderer (PostForm.jsx)
const result = await window.electronAPI.dialog.selectFiles({
  filters: [
    { name: 'Видео', extensions: ['mp4', 'mov', 'avi', 'mkv', 'webm'] }
  ],
  properties: ['multiSelections']
});
```

**Почему только через Electron dialog:**
- Безопасный доступ к файловой системе
- Автоматическая проверка прав доступа
- Поддержка фильтров файлов
- Кроссплатформенность

### 2. Добавление в MediaStore

```javascript
// Renderer (PostForm.jsx)
const newMediaItems = await addMultipleMedia(result.filePaths);
```

```javascript
// Main (media-store-service.js)
async addMedia(sourcePath) {
  // 1. Проверяем существование файла
  // 2. Получаем метаданные через mediaInspectorService
  // 3. Копируем файл в userData/media/
  // 4. Создаем MediaItem
  // 5. Сохраняем в БД
}
```

**Почему копируем файлы:**
- Гарантия существования файла при публикации
- Изоляция от пользовательской файловой системы
- Возможность очистки неиспользуемых файлов
- Управление жизненным циклом файлов

### 3. Хранение метаданных (MediaItem)

```typescript
type MediaItem = {
  id: string              // Уникальный ID
  type: 'image' | 'video'
  path: string            // Абсолютный путь к файлу
  mime: string            // video/mp4, image/jpeg
  size: number            // bytes
  createdAt: number
  name: string
  width?: number
  height?: number
  duration?: number       // Для видео
  warnings: MediaWarning[]
}
```

**Почему только метаданные:**
- Полная сериализация через IPC
- Минимальное потребление памяти
- Быстрая загрузка и отображение
- Безопасность (файлы не в памяти)

### 4. Создание поста

```javascript
// Renderer (PostForm.jsx)
const postData = {
  title: 'Новый пост',
  content: 'Текст поста',
  status: 'draft',
  scheduledAt: null,
  attachments: [
    {
      id: 'media_123',
      type: 'video',
      path: '/path/to/media/video.mp4',
      // ... другие метаданные
    }
  ]
};
```

**Почему attachments содержат полные метаданные:**
- Быстрый доступ к информации для UI
- Отображение превью без загрузки файла
- Валидация перед публикацией
- Совместимость с существующим кодом

### 5. Публикация в VK

```javascript
// Main (vk-publish-service.js)
async uploadVideo(attachment, token, ownerId) {
  // 1. Получаем URL для загрузки через video.save
  const videoSaveResult = await this.getVideoSaveUrl(token, ownerId, attachment);
  
  // 2. Загружаем файл на upload_url
  const uploadResult = await this.uploadVideoFile(videoSaveResult.upload_url, attachment.path);
  
  // 3. Ждем обработки видео (polling)
  const videoId = await this.waitForVideoProcessing(token, videoSaveResult.video_id, ownerId);
  
  // 4. Возвращаем строку видео
  return `video${ownerId}_${videoId}`;
}
```

**Почему официальный VK flow (video.save):**
- Соответствие требованиям VK API
- Корректная обработка видео на серверах VK
- Поддержка всех форматов видео
- Совместимость с VK модерацией

## VK Video Upload Flow

### 1. video.save

Получение URL для загрузки видео:

```javascript
GET https://api.vk.com/method/video.save
Parameters:
  - access_token: string
  - v: string (API version)
  - name: string (имя файла)
  - description: string (описание)
  - wallpost: 1 (опубликовать на стене)
  - group_id: string (ID группы, если публикуем в группу)
  - is_private: 0 (не приватное)

Response:
  {
    response: {
      upload_url: string,  // URL для загрузки файла
      video_id: number     // ID видео
    }
  }
```

### 2. Upload на upload_url

Загрузка видеофайла:

```javascript
POST {upload_url}
Content-Type: multipart/form-data
Body:
  - video_file: <файл>

Response:
  {
    // Пустой ответ или подтверждение загрузки
  }
```

### 3. Ожидание обработки (Polling)

Проверка статуса обработки видео:

```javascript
GET https://api.vk.com/method/video.get
Parameters:
  - access_token: string
  - v: string
  - videos: string (формат: {owner_id}_{video_id})

Response:
  {
    response: {
      items: [
        {
          id: number,
          owner_id: number,
          processing: 0 | 1,  // 0 = готово, 1 = обрабатывается
          // ... другие поля
        }
      ]
    }
  }
```

**Почему polling:**
- Обработка видео занимает время (от секунд до минут)
- VK не отправляет уведомления о готовности
- Периодическая проверка статуса необходима
- Максимальное время ожидания: 30 попыток × 2 сек = 60 сек

### 4. Прикрепление к посту

Прикрепление видео к посту:

```javascript
POST https://api.vk.com/method/wall.post
Parameters:
  - access_token: string
  - v: string
  - owner_id: number
  - message: string
  - attachments: string (формат: video{owner_id}_{video_id})
  - from_group: 1 (для групп)

Response:
  {
    response: {
      post_id: number
    }
  }
```

## Совместимость с VK

### VK Mini Apps

- **VK Bridge**: Используется ТОЛЬКО в VK Mini App
- **Electron**: НЕ использует VK Bridge
- **Токены**: Получаются через backend

### VK ID + OK Auth

- **OK Auth**: Реализована через VK ID Widget
- **Backend**: Обрабатывает OAuth callback
- **Токены**: НЕ хранятся в renderer

### VK Moderation Requirements

✅ **Соответствует требованиям:**
- Файлы НЕ загружаются напрямую из Electron
- Токены НЕ хранятся в renderer
- VK Bridge используется ТОЛЬКО в VK Mini App
- Backend обрабатывает все OAuth операции
- Видео загружается через официальный VK API

## Архитектура компонентов

### Main Process

```
main/
├── media-store-service.js      # Управление медиафайлами
├── media-inspector-service.js   # Получение метаданных
├── media-processor-service.js   # Обработка медиа
├── vk-publish-service.js       # Публикация в VK (включая видео)
├── database-service.js          # База данных (таблица media)
└── index.js                    # IPC handlers
```

### Renderer Process

```
renderer/src/
├── context/
│   ├── MediaStoreContext.js    # Контекст для работы с медиа
│   └── AppContext.js          # Основной контекст приложения
├── components/
│   └── posts/
│       └── PostForm.jsx       # Форма создания поста
└── App.js                    # Обертка с провайдерами
```

### IPC Communication

```
Renderer                          Main
   |                               |
   |--- dialog:select-files ------>|
   |                               | (выбор файлов)
   |<-----------------------------|
   | (filePaths[])
   |                               |
   |--- media-store:add-multiple ->|
   |                               | (добавление в store)
   |                               | (копирование файлов)
   |                               | (сохранение в БД)
   |<-----------------------------|
   | (mediaItems[])
   |                               |
   |--- vk:publish -------------->|
   |                               | (публикация поста)
   |                               | (загрузка видео в VK)
   |<-----------------------------|
   | (result)
```

## Безопасность

### Запрещено

❌ **НЕ использовать:**
- `File` в renderer
- `Blob` в renderer
- `base64` для хранения файлов
- `URL.createObjectURL` для файлов
- `localStorage` для файлов
- VK Bridge в Electron
- Прямая загрузка файлов из Electron в VK

### Разрешено

✅ **ИСПОЛЬЗОВАТЬ:**
- `dialog.showOpenDialog` для выбора файлов
- `fs.copyFileSync` для копирования файлов
- `fs.readFileSync` для чтения метаданных
- IPC для передачи сериализуемых данных
- База данных для хранения метаданных
- Официальный VK API для загрузки видео

## Требования VK

### Форматы видео

- **Поддерживаемые**: mp4, mov, avi, mkv, webm
- **Рекомендуемые**: mp4 (H.264)
- **Максимальный размер**: 200 MB (примерно)

### Форматы изображений

- **Поддерживаемые**: jpg, jpeg, png, gif, bmp, webp
- **Максимальный размер**: 4096px (любая сторона)
- **Рекомендуемый формат**: jpg (качество 85%)

### Ограничения

- **Видео**: до 200 MB
- **Изображения**: до 20 MB
- **Количество**: до 10 вложений на пост

## Проверки перед завершением

### Обязательные проверки

- ❌ Нет `Illegal return statement`
- ❌ Нет `An object could not be cloned`
- ❌ Нет File / Blob в renderer
- ✅ Видео выбирается через dialog
- ✅ Видео появляется в MediaStore
- ✅ Пост содержит только mediaIds или полные метаданные
- ✅ VK publish корректно принимает видео
- ✅ Проходит требования VK модерации

### Тестирование

1. **Выбор видео**:
   - Открыть PostForm
   - Нажать "Прикрепить файлы"
   - Выбрать видео файл
   - Проверить: видео добавлено в attachments

2. **Публикация видео**:
   - Создать пост с видео
   - Выбрать VK target
   - Нажать "Опубликовать"
   - Проверить: видео опубликовано в VK

3. **Проверка ошибок**:
   - Открыть DevTools
   - Проверить консоль на ошибки
   - Проверить: нет ошибок IPC

## Заключение

Архитектура MediaStore обеспечивает:

- ✅ Безопасную работу с медиафайлами
- ✅ Соответствие требованиям VK модерации
- ✅ Эффективное использование памяти
- ✅ Стабильную работу приложения
- ✅ Корректную публикацию видео в VK

**Главный принцип**: Сериализация → Безопасность → VK требования
