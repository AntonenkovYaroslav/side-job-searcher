@echo off
setlocal
chcp 65001 >nul

set PORT=3000
echo Ищу процесс на порту %PORT% ...
set FOUND=0
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:"TCP.*:%PORT% .*LISTENING"') do (
  echo Останавливаю процесс PID %%p
  taskkill /PID %%p /T /F >nul 2>nul
  set FOUND=1
)

if "%FOUND%"=="1" (
  echo Сервер на порту %PORT% остановлен.
) else (
  echo На порту %PORT% ничего не запущено.
)
pause
