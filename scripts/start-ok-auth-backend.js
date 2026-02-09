#!/usr/bin/env node

/**
 * Скрипт для запуска backend сервера авторизации OK через VK ID Widget
 * 
 * Использование:
 *   node scripts/start-ok-auth-backend.js
 * 
 * Или через npm:
 *   npm run start:ok-auth-backend
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// Путь к backend серверу
const backendPath = path.join(__dirname, '../vk-mini-app-ok-auth/backend');

// Проверяем наличие .env файла
const envPath = path.join(backendPath, '.env');
if (!fs.existsSync(envPath)) {
  console.error('❌ Ошибка: .env файл не найден в vk-mini-app-ok-auth/backend/');
  console.error('Скопируйте .env.example в .env и настройте переменные окружения:');
  console.error('  cd vk-mini-app-ok-auth/backend');
  console.error('  cp .env.example .env');
  console.error('  nano .env');
  console.error('');
  console.error('Важно: установите VK_ID_APP_ID в .env файле');
  process.exit(1);
}

// Проверяем наличие node_modules
const nodeModulesPath = path.join(backendPath, 'node_modules');
if (!fs.existsSync(nodeModulesPath)) {
  console.log('⚠️  node_modules не найден. Установка зависимостей...');
  const npmInstall = spawn('npm', ['install'], {
    cwd: backendPath,
    stdio: 'inherit',
    shell: true
  });

  npmInstall.on('close', (code) => {
    if (code !== 0) {
      console.error('❌ Ошибка установки зависимостей');
      process.exit(code);
    }
    startServer();
  });
} else {
  startServer();
}

function startServer() {
  console.log('='.repeat(60));
  console.log('🚀 Запуск backend сервера авторизации OK');
  console.log('='.repeat(60));
  console.log(`📁 Путь: ${backendPath}`);
  console.log(`🌐 URL: http://localhost:3000/ok-auth`);
  console.log('');
  console.log('Endpoints:');
  console.log('  - GET  /ok-auth              - HTML страница с VK ID Widget');
  console.log('  - GET  /api/config/vkid      - Конфигурация VK ID');
  console.log('  - POST /api/auth/ok/vkid-exchange - Обмен кода на токен');
  console.log('');
  console.log('Для остановки нажмите Ctrl+C');
  console.log('='.repeat(60));
  console.log('');

  // Запускаем сервер
  const server = spawn('node', ['server.js'], {
    cwd: backendPath,
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      NODE_ENV: process.env.NODE_ENV || 'development'
    }
  });

  server.on('error', (error) => {
    console.error('❌ Ошибка запуска сервера:', error);
    process.exit(1);
  });

  server.on('close', (code) => {
    console.log(`\n🛑 Сервер остановлен с кодом ${code}`);
    process.exit(code);
  });

  // Обработка сигналов завершения
  process.on('SIGINT', () => {
    console.log('\n🛑 Получен сигнал SIGINT, остановка сервера...');
    server.kill('SIGTERM');
  });

  process.on('SIGTERM', () => {
    console.log('\n🛑 Получен сигнал SIGTERM, остановка сервера...');
    server.kill('SIGTERM');
  });
}
