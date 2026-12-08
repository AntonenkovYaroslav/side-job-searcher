# Смена — доска подработок

React + Vite + Tailwind на фронте, Express + SQLite (`node:sqlite`) на бэкенде.
Страница и API отдаются одним процессом на одном порту.

## Запуск на Windows 10

Нужен [Node.js 24 LTS](https://nodejs.org) (в нём уже есть `node:sqlite`).

1. Распакуйте архив в папку без пробелов в пути, например `C:\smena`.
2. Двойной клик по `start-server.bat` — он сам поставит зависимости, соберёт страницу
   и запустит сервер. Откроется адрес http://localhost:3000.
3. Остановить: `Ctrl+C` в окне консоли, закрыть окно или двойной клик по `stop-server.bat`.

Без .bat, вручную в командной строке:

```
npm install
npm run build
npm start
```

Остановить: `Ctrl+C` или `stop-server.bat`.

## Демо-аккаунты

| Логин | Пароль | Роль |
| --- | --- | --- |
| `seeker@demo.ru` | `123456` | соискатель |
| `employer@demo.ru` | `123456` | работодатель |

Данные лежат в `server\data.db`. Чтобы начать с чистой базы — удалите этот файл
и `server\data.db-wal`, `server\data.db-shm`, затем снова запустите сервер:
демо-данные создадутся заново.

## Разработка

```
npm run dev:all      # Vite с горячей перезагрузкой на :3000 + API на :3001
npm test             # API-тесты на SQLite в памяти
```

## Переменные окружения

- `PORT` — порт сервера, по умолчанию `3000`.
- `DB_PATH` — путь к файлу базы, по умолчанию `server\data.db`.

## API

```
GET  /healthz
GET  /api/gigs?limit=&format=&payUnit=&sort=     список подработок
GET  /api/gigs/:id
POST /api/gigs                                   создать объявление
POST /api/gigs/:id/apply                         откликнуться
POST /api/auth/register   POST /api/auth/login   POST /api/auth/logout
GET  /api/auth/session    GET  /api/auth/me
GET  /api/profile         POST /api/profile/role
```

Сессия передаётся cookie `smena_token` или заголовком `Authorization: Bearer <token>`.
Ошибки приходят как `{"error": {"code": "...", "message": "..."}}`.
