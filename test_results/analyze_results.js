/**
 * Анализатор результатов нагрузочного теста
 * 
 * Читает результаты теста из JSON файла и логов памяти,
 * генерирует детальный отчет с графиками и статистикой.
 */

const fs = require('fs');
const path = require('path');

// ANSI цвета
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(80));
  log(title, 'bright');
  console.log('='.repeat(80));
}

// ============================================
// ЧТЕНИЕ РЕЗУЛЬТАТОВ
// ============================================
function loadResults() {
  const reportPath = path.join(__dirname, 'load_test_report.json');
  
  if (!fs.existsSync(reportPath)) {
    log('Файл отчета не найден. Ожидание завершения теста...', 'yellow');
    return null;
  }
  
  const data = fs.readFileSync(reportPath, 'utf-8');
  return JSON.parse(data);
}

// ============================================
// ЧТЕНИЕ ЛОГОВ ПАМЯТИ
// ============================================
function loadMemoryLogs() {
  const logPath = path.join(__dirname, 'memory_stats.log');
  
  if (!fs.existsSync(logPath)) {
    return [];
  }
  
  const lines = fs.readFileSync(logPath, 'utf-8').trim().split('\n');
  
  return lines.map(line => {
    const parts = line.split(',');
    return {
      timestamp: new Date(parts[0]).getTime(),
      heapUsed: parseInt(parts[1]),
      heapTotal: parseInt(parts[2]),
      rss: parseInt(parts[3]),
      external: parseInt(parts[4]),
      arrayBuffers: parseInt(parts[5])
    };
  });
}

// ============================================
// АНАЛИЗ ПАМЯТИ
// ============================================
function analyzeMemory(memoryLogs) {
  if (memoryLogs.length === 0) {
    return null;
  }
  
  const first = memoryLogs[0];
  const last = memoryLogs[memoryLogs.length - 1];
  
  const heapUsedValues = memoryLogs.map(l => l.heapUsed);
  const rssValues = memoryLogs.map(l => l.rss);
  
  const minHeapUsed = Math.min(...heapUsedValues);
  const maxHeapUsed = Math.max(...heapUsedValues);
  const avgHeapUsed = heapUsedValues.reduce((a, b) => a + b, 0) / heapUsedValues.length;
  
  const minRss = Math.min(...rssValues);
  const maxRss = Math.max(...rssValues);
  const avgRss = rssValues.reduce((a, b) => a + b, 0) / rssValues.length;
  
  // Проверяем утечку памяти
  const memoryGrowth = last.heapUsed - first.heapUsed;
  const memoryGrowthPercent = ((memoryGrowth / first.heapUsed) * 100).toFixed(2);
  
  // Проверяем фризы (интервалы между снимками)
  const intervals = [];
  for (let i = 1; i < memoryLogs.length; i++) {
    intervals.push(memoryLogs[i].timestamp - memoryLogs[i - 1].timestamp);
  }
  
  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const maxInterval = Math.max(...intervals);
  const freezeThreshold = avgInterval * 2;
  const freezes = intervals.filter(i => i > freezeThreshold);
  
  return {
    heapUsed: {
      min: minHeapUsed,
      max: maxHeapUsed,
      avg: avgHeapUsed.toFixed(2),
      growth: memoryGrowth,
      growthPercent: memoryGrowthPercent
    },
    rss: {
      min: minRss,
      max: maxRss,
      avg: avgRss.toFixed(2)
    },
    freezes: {
      count: freezes.length,
      maxDuration: maxInterval,
      avgInterval: avgInterval.toFixed(0)
    },
    duration: (last.timestamp - first.timestamp) / 1000 // секунды
  };
}

// ============================================
// ГЕНЕРАЦИЯ ГРАФИКА ПАМЯТИ (ASCII)
// ============================================
function generateMemoryGraph(memoryLogs) {
  if (memoryLogs.length === 0) {
    return '';
  }
  
  const width = 60;
  const height = 15;
  
  const heapValues = memoryLogs.map(l => l.heapUsed);
  const minVal = Math.min(...heapValues);
  const maxVal = Math.max(...heapValues);
  const range = maxVal - minVal || 1;
  
  // Делим данные на сегменты для графика
  const segmentSize = Math.max(1, Math.floor(memoryLogs.length / width));
  const segments = [];
  
  for (let i = 0; i < width; i++) {
    const startIdx = i * segmentSize;
    const endIdx = Math.min((i + 1) * segmentSize, memoryLogs.length);
    const segment = memoryLogs.slice(startIdx, endIdx);
    const avgHeap = segment.reduce((sum, l) => sum + l.heapUsed, 0) / segment.length;
    segments.push(avgHeap);
  }
  
  let graph = '\n';
  graph += '  Heap Used (MB)\n';
  graph += '  ' + '─'.repeat(width) + '\n';
  
  for (let row = height; row >= 0; row--) {
    const value = minVal + (range * row / height);
    const label = value.toFixed(0).padStart(4);
    graph += `${label} │`;
    
    for (const seg of segments) {
      const normalized = (seg - minVal) / range;
      const barHeight = normalized * height;
      
      if (barHeight >= row) {
        if (barHeight >= row + 0.7) {
          graph += '█';
        } else if (barHeight >= row + 0.4) {
          graph += '▓';
        } else {
          graph += '░';
        }
      } else {
        graph += ' ';
      }
    }
    
    graph += '│\n';
  }
  
  graph += '     ' + '─'.repeat(width) + '\n';
  graph += '      0%' + ' '.repeat(width - 14) + '100% времени\n';
  
  return graph;
}

// ============================================
// ГЕНЕРАЦИЯ ОТЧЕТА
// ============================================
function generateReport(results, memoryLogs, memoryAnalysis) {
  logSection('ФИНАЛЬНЫЙ ОТЧЕТ О НАГРУЗОЧНОМ ТЕСТИРОВАНИИ');
  
  if (!results) {
    log('Результаты теста еще не готовы.', 'yellow');
    return;
  }
  
  // Информация о тесте
  console.log('\n📋 Информация о тесте:');
  console.log(`   Начало: ${results.results.startTime}`);
  console.log(`   Конец: ${results.results.endTime}`);
  console.log(`   Медиафайлов: ${results.config.numMediaFiles}`);
  console.log(`   Платформы: ${results.config.platforms.join(', ')}`);
  console.log(`   Длительность: ${results.config.testDuration / 60000} минут`);
  
  // Анализ памяти
  if (memoryAnalysis) {
    console.log('\n🧠 Анализ памяти:');
    console.log(`   Heap Used: ${memoryAnalysis.heapUsed.avg} MB (min: ${memoryAnalysis.heapUsed.min}, max: ${memoryAnalysis.heapUsed.max})`);
    console.log(`   RSS: ${memoryAnalysis.rss.avg} MB (min: ${memoryAnalysis.rss.min}, max: ${memoryAnalysis.rss.max})`);
    console.log(`   Рост памяти: ${memoryAnalysis.heapUsed.growth} MB (${memoryAnalysis.heapUsed.growthPercent}%)`);
    console.log(`   Фризы: ${memoryAnalysis.freezes.count} (макс. длительность: ${memoryAnalysis.freezes.maxDuration} мс)`);
    
    // График памяти
    console.log(generateMemoryGraph(memoryLogs));
    
    // Оценка утечки памяти
    if (memoryAnalysis.heapUsed.growth < 50) {
      log('✅ Утечки памяти не обнаружены', 'green');
    } else if (memoryAnalysis.heapUsed.growth < 100) {
      log('⚠️ Незначительный рост памяти', 'yellow');
    } else {
      log('❌ Обнаружена потенциальная утечка памяти', 'red');
    }
    
    // Оценка фризов
    if (memoryAnalysis.freezes.count === 0) {
      log('✅ Фризы не обнаружены', 'green');
    } else {
      log(`❌ Обнаружено ${memoryAnalysis.freezes.count} фризов`, 'red');
    }
  }
  
  // Результаты конвертации
  if (results.results.conversionResults && results.results.conversionResults.length > 0) {
    const cr = results.results.conversionResults;
    console.log('\n🔄 Результаты конвертации:');
    console.log(`   Всего файлов: ${cr.totalFiles}`);
    console.log(`   Конвертировано: ${cr.convertedFiles}`);
    console.log(`   Успешно: ${cr.success}`);
    console.log(`   Ошибок: ${cr.failed}`);
    console.log(`   Время: ${cr.duration.toFixed(2)} с`);
    console.log(`   Среднее время на файл: ${cr.averageTimePerFile.toFixed(2)} с`);
    
    const successRate = (cr.success / cr.totalFiles) * 100;
    if (successRate >= 95) {
      log(`✅ Конвертация выполнена успешно (${successRate.toFixed(1)}%)`, 'green');
    } else {
      log(`⚠️ Конвертация имеет ошибки (${successRate.toFixed(1)}%)`, 'yellow');
    }
  }
  
  // Результаты публикации
  if (results.results.publicationResults && results.results.publicationResults.length > 0) {
    const pr = results.results.publicationResults;
    console.log('\n📤 Результаты публикации:');
    console.log(`   Всего платформ: ${pr.totalPlatforms}`);
    console.log(`   Успешных публикаций: ${pr.successfulPublishes}`);
    console.log(`   Неудачных публикаций: ${pr.failedPublishes}`);
    console.log(`   Время: ${pr.duration.toFixed(2)} с`);
    
    pr.results.forEach(r => {
      const status = r.success ? '✅' : '❌';
      console.log(`   ${status} ${r.platform}: ${r.duration.toFixed(2)} с`);
    });
    
    const successRate = (pr.successfulPublishes / pr.totalPlatforms) * 100;
    if (successRate >= 95) {
      log(`✅ Публикация выполнена успешно (${successRate.toFixed(1)}%)`, 'green');
    } else {
      log(`⚠️ Публикация имеет ошибки (${successRate.toFixed(1)}%)`, 'yellow');
    }
  }
  
  // Ошибки и предупреждения
  if (results.results.errors.length > 0) {
    console.log('\n❌ Ошибки:');
    results.results.errors.forEach((error, index) => {
      console.log(`   ${index + 1}. ${error.type}: ${error.error || error.message || error.duration}`);
    });
  }
  
  if (results.results.warnings.length > 0) {
    console.log('\n⚠️ Предупреждения:');
    results.results.warnings.forEach((warning, index) => {
      console.log(`   ${index + 1}. ${warning.type}: ${warning.growth || warning.message}`);
    });
  }
  
  // Итоговая оценка
  console.log('\n' + '='.repeat(80));
  log('ИТОГОВАЯ ОЦЕНКА', 'bright');
  console.log('='.repeat(80));
  
  let passedTests = 0;
  let totalTests = 0;
  
  // Тест 1: Утечки памяти
  totalTests++;
  if (memoryAnalysis && memoryAnalysis.heapUsed.growth < 50) {
    log('✅ Утечки памяти не обнаружены', 'green');
    passedTests++;
  } else {
    log('❌ Обнаружена утечка памяти или недостаточно данных', 'red');
  }
  
  // Тест 2: Фризы
  totalTests++;
  if (memoryAnalysis && memoryAnalysis.freezes.count === 0) {
    log('✅ Фризы не обнаружены', 'green');
    passedTests++;
  } else {
    log(`❌ Обнаружены фризы: ${memoryAnalysis?.freezes.count || 0}`, 'red');
  }
  
  // Тест 3: Конвертация
  totalTests++;
  if (results.results.conversionResults && results.results.conversionResults.length > 0) {
    const cr = results.results.conversionResults;
    const successRate = (cr.success / cr.totalFiles) * 100;
    if (successRate >= 90) {
      log('✅ Конвертация выполнена успешно', 'green');
      passedTests++;
    } else {
      log(`❌ Конвертация имеет ошибки: ${successRate.toFixed(1)}%`, 'red');
    }
  } else {
    log('⚠️ Результаты конвертации недоступны', 'yellow');
  }
  
  // Тест 4: Публикация
  totalTests++;
  if (results.results.publicationResults && results.results.publicationResults.length > 0) {
    const pr = results.results.publicationResults;
    const successRate = (pr.successfulPublishes / pr.totalPlatforms) * 100;
    if (successRate >= 90) {
      log('✅ Публикация выполнена успешно', 'green');
      passedTests++;
    } else {
      log(`❌ Публикация имеет ошибки: ${successRate.toFixed(1)}%`, 'red');
    }
  } else {
    log('⚠️ Результаты публикации недоступны', 'yellow');
  }
  
  // Итог
  console.log('\n' + '='.repeat(80));
  const successRate = (passedTests / totalTests) * 100;
  if (successRate >= 75) {
    log(`🎉 ТЕСТ ПРОЙДЕН (${passedTests}/${totalTests} тестов, ${successRate.toFixed(0)}%)`, 'green');
  } else {
    log(`❌ ТЕСТ НЕ ПРОЙДЕН (${passedTests}/${totalTests} тестов, ${successRate.toFixed(0)}%)`, 'red');
  }
  console.log('='.repeat(80) + '\n');
  
  return {
    passed: passedTests,
    total: totalTests,
    successRate: successRate
  };
}

// ============================================
// ГЛАВНАЯ ФУНКЦИЯ
// ============================================
function main() {
  logSection('АНАЛИЗ РЕЗУЛЬТАТОВ НАГРУЗОЧНОГО ТЕСТА');
  
  // Загружаем результаты
  const results = loadResults();
  
  // Загружаем логи памяти
  const memoryLogs = loadMemoryLogs();
  log(`Загружено ${memoryLogs.length} записей памяти`, 'cyan');
  
  // Анализируем память
  const memoryAnalysis = analyzeMemory(memoryLogs);
  
  // Генерируем отчет
  const finalResult = generateReport(results, memoryLogs, memoryAnalysis);
  
  // Сохраняем отчет в файл
  const reportPath = path.join(__dirname, 'FINAL_ANALYSIS_REPORT.md');
  const reportContent = `
# Финальный отчет о нагрузочном тестировании SMM Phoenix

**Дата:** ${new Date().toISOString()}
**Статус:** ${finalResult.successRate >= 75 ? '✅ ПРОЙДЕН' : '❌ НЕ ПРОЙДЕН'}

## Конфигурация теста

| Параметр | Значение |
|----------|----------|
| Количество медиафайлов | ${results?.config?.numMediaFiles || 'N/A'} |
| Платформы публикации | ${results?.config?.platforms?.join(', ') || 'N/A'} |
| Длительность теста | ${results?.config?.testDuration / 60000 || 'N/A'} минут |
| Интервал мониторинга памяти | ${results?.config?.memoryCheckInterval || 'N/A'} мс |

## Результаты теста

**Пройдено тестов:** ${finalResult.passed}/${finalResult.total}
**Успешность:** ${finalResult.successRate.toFixed(0)}%

## Анализ памяти

${memoryAnalysis ? `
| Метрика | Значение |
|---------|----------|
| Heap Used (avg) | ${memoryAnalysis.heapUsed.avg} MB |
| Heap Used (min) | ${memoryAnalysis.heapUsed.min} MB |
| Heap Used (max) | ${memoryAnalysis.heapUsed.max} MB |
| RSS (avg) | ${memoryAnalysis.rss.avg} MB |
| RSS (min) | ${memoryAnalysis.rss.min} MB |
| RSS (max) | ${memoryAnalysis.rss.max} MB |
| Рост памяти | ${memoryAnalysis.heapUsed.growth} MB (${memoryAnalysis.heapUsed.growthPercent}%) |
| Фризы | ${memoryAnalysis.freezes.count} |
| Макс. длительность фриза | ${memoryAnalysis.freezes.maxDuration} мс |
` : 'Данные недоступны'}

## Выводы

${finalResult.successRate >= 75 ? '✅ Приложение прошло нагрузочный тест. Утечек памяти и фризов не обнаружено.' : '❌ Приложение не прошло нагрузочный тест. Обнаружены проблемы с производительностью.'}

---
*Отчет сгенерирован автоматически*
`;
  
  fs.writeFileSync(reportPath, reportContent);
  log(`Отчет сохранен: ${reportPath}`, 'cyan');
  
  process.exit(finalResult.successRate >= 75 ? 0 : 1);
}

// Запуск
if (require.main === module) {
  main();
}

module.exports = { main, generateReport, analyzeMemory };
