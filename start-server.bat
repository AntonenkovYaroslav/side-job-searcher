@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js не найден. Установите Node.js 24 LTS: https://nodejs.org
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 24 (
  echo Нужен Node.js 24 LTS, установлен %NODE_MAJOR%. Обновите: https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\express" (
  echo Устанавливаю зависимости...
  call npm install
  if errorlevel 1 (
    echo Не удалось установить зависимости.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Собираю страницу...
  call npm run build
  if errorlevel 1 (
    echo Сборка не удалась.
    pause
    exit /b 1
  )
)

echo.
echo Сайт: http://localhost:3000
echo Остановить сервер: Ctrl+C в этом окне или закройте окно.
echo.
set PORT=3000
node server\index.mjs
pause
