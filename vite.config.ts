import { defineConfig, type Plugin } from 'vite';
import { spawn, type ChildProcess } from 'node:child_process';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const API_PORT = 3001;

const apiProxy = {
  '/api': {
    target: `http://127.0.0.1:${API_PORT}`,
    changeOrigin: true,
  },
};

// Дев-сервер отдаёт ту же метку, что и Express в продакшене: клиент по ней понимает,
// что рядом живой API. Собранная статика метки не содержит и работает в демо-режиме.
function apiMarker(): Plugin {
  return {
    name: 'smena-api-marker',
    apply: 'serve',
    transformIndexHtml: (html) =>
      html.replace('</head>', '<meta name="smena-api" content="live" /></head>'),
  };
}

// Дев-сервер и preview поднимают рядом API, чтобы /api работал и там, где Vite
// проксирует запросы на отдельный порт. Без этого собранная страница остаётся без бэкенда.
function apiServer(): Plugin {
  let child: ChildProcess | null = null;
  let stopping = false;
  const start = () => {
    if (child || stopping || process.env.SMENA_API_EXTERNAL === '1') return;
    child = spawn(process.execPath, ['server/index.mjs'], {
      env: { ...process.env, PORT: String(API_PORT) },
      stdio: 'inherit',
    });
    child.on('exit', () => {
      child = null;
      // Упавший бэкенд перезапускаем, иначе страница остаётся без API до перезапуска Vite.
      if (!stopping) setTimeout(start, 800).unref?.();
    });
    process.once('exit', stop);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  };
  const stop = () => {
    stopping = true;
    child?.kill('SIGTERM');
    child = null;
  };
  return {
    name: 'smena-api-server',
    configureServer: start,
    configurePreviewServer: start,
  };
}

export default defineConfig({
  plugins: [apiMarker(), apiServer(), react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    proxy: apiProxy,
    // Запись в SQLite меняет data.db-wal; без этого Vite перезагружает страницу на каждый отклик.
    watch: { ignored: ['**/server/data.db*'] },
  },
  preview: { host: '0.0.0.0', port: 3000, allowedHosts: true, proxy: apiProxy },
});
