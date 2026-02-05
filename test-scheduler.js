/**
 * Тестовый скрипт для проверки работы планировщика
 * Запустите этот скрипт в консоли браузера после открытия приложения
 */

// Создаем тестовый пост с запланированным временем в прошлом (должен стать ready сразу)
function createPastScheduledPost() {
  const now = new Date();
  const pastTime = new Date(now.getTime() - 60000); // 1 минуту назад

  // Находим кнопку создания поста и кликаем на неё
  const createPostBtn = document.querySelector('.create-post-btn');
  if (createPostBtn) {
    createPostBtn.click();
    
    // Ждем появления модального окна
    setTimeout(() => {
      const textArea = document.getElementById('post-text');
      const dateInput = document.getElementById('scheduled-date');
      const saveBtn = document.querySelector('.modal-footer .btn-primary');
      
      if (textArea && dateInput && saveBtn) {
        textArea.value = 'Тестовый пост для планировщика (создан в прошлом)';
        
        // Форматируем дату для datetime-local
        const year = pastTime.getFullYear();
        const month = String(pastTime.getMonth() + 1).padStart(2, '0');
        const day = String(pastTime.getDate()).padStart(2, '0');
        const hours = String(pastTime.getHours()).padStart(2, '0');
        const minutes = String(pastTime.getMinutes()).padStart(2, '0');
        dateInput.value = `${year}-${month}-${day}T${hours}:${minutes}`;
        
        saveBtn.click();
        console.log('✅ Создан тестовый пост с запланированным временем в прошлом');
        console.log('   Он должен стать статусом "ready" при следующей проверке планировщика');
      }
    }, 100);
  }
}

// Создаем тестовый пост с запланированным временем в будущем
function createFutureScheduledPost() {
  const now = new Date();
  const futureTime = new Date(now.getTime() + 120000); // 2 минуты в будущем

  // Находим кнопку создания поста и кликаем на неё
  const createPostBtn = document.querySelector('.create-post-btn');
  if (createPostBtn) {
    createPostBtn.click();
    
    // Ждем появления модального окна
    setTimeout(() => {
      const textArea = document.getElementById('post-text');
      const dateInput = document.getElementById('scheduled-date');
      const saveBtn = document.querySelector('.modal-footer .btn-primary');
      
      if (textArea && dateInput && saveBtn) {
        textArea.value = 'Тестовый пост для планировщика (создан в будущем)';
        
        // Форматируем дату для datetime-local
        const year = futureTime.getFullYear();
        const month = String(futureTime.getMonth() + 1).padStart(2, '0');
        const day = String(futureTime.getDate()).padStart(2, '0');
        const hours = String(futureTime.getHours()).padStart(2, '0');
        const minutes = String(futureTime.getMinutes()).padStart(2, '0');
        dateInput.value = `${year}-${month}-${day}T${hours}:${minutes}`;
        
        saveBtn.click();
        console.log('✅ Создан тестовый пост с запланированным временем в будущем');
        console.log('   Он должен стать статусом "ready" через 2 минуты');
      }
    }, 100);
  }
}

// Создаем черновик
function createDraftPost() {
  // Находим кнопку создания поста и кликаем на неё
  const createPostBtn = document.querySelector('.create-post-btn');
  if (createPostBtn) {
    createPostBtn.click();
    
    // Ждем появления модального окна
    setTimeout(() => {
      const textArea = document.getElementById('post-text');
      const saveBtn = document.querySelector('.modal-footer .btn-primary');
      
      if (textArea && saveBtn) {
        textArea.value = 'Тестовый черновик';
        
        saveBtn.click();
        console.log('✅ Создан тестовый черновик');
        console.log('   Он должен остаться статусом "draft"');
      }
    }, 100);
  }
}

// Функция для проверки статусов постов
function checkPostStatuses() {
  const posts = Array.from(document.querySelectorAll('.post-card, .planner-post-card'));
  console.log('📊 Текущее количество постов:', posts.length);
  
  posts.forEach((post, index) => {
    const status = post.querySelector('.post-status, .planner-post-status');
    if (status) {
      console.log(`   Пост ${index + 1}: ${status.textContent.trim()}`);
    }
  });
}

// Основная функция тестирования
function runSchedulerTest() {
  console.log('🚀 Начало тестирования планировщика');
  console.log('====================================');
  
  // Создаем три тестовых поста
  createDraftPost();
  
  setTimeout(() => {
    createPastScheduledPost();
  }, 1000);
  
  setTimeout(() => {
    createFutureScheduledPost();
  }, 2000);
  
  // Проверяем статусы через 3 секунды
  setTimeout(() => {
    console.log('\n📊 Проверка статусов постов:');
    checkPostStatuses();
    
    console.log('\n💡 Инструкция:');
    console.log('1. Проверьте консоль на наличие логов "[Scheduler] Post ready:"');
    console.log('2. Пост с временем в прошлом должен стать статусом "ready"');
    console.log('3. Пост с временем в будущем должен остаться статусом "scheduled"');
    console.log('4. Черновик должен остаться статусом "draft"');
    console.log('5. Перейдите на экран "Планировщик" для просмотра запланированных постов');
    console.log('6. Подождите 2 минуты, чтобы увидеть, как будущий пост станет "ready"');
    console.log('====================================');
  }, 3000);
}

// Запуск теста
runSchedulerTest();
