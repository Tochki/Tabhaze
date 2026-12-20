@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PY="
where py >nul 2>nul
if not errorlevel 1 set "PY=py -3"
if not defined PY (
  where python >nul 2>nul
  if not errorlevel 1 set "PY=python"
)

if not defined PY goto nopython

%PY% -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
if errorlevel 1 goto oldpython

echo Запускаю установщик Tabhaze...
%PY% install.py %*
set "CODE=%ERRORLEVEL%"
echo.
if "%CODE%"=="0" (
  echo Готово. Можно закрыть окно.
) else (
  echo Установка завершилась с ошибкой. Скопируйте текст выше.
)
pause
exit /b %CODE%

:nopython
echo Python не найден. Установите Python 3.10+ с python.org
echo и отметьте "Add python.exe to PATH".
start "" "https://www.python.org/downloads/windows/"
pause
exit /b 1

:oldpython
echo Найден Python старше 3.10. Установите Python 3.10 или новее.
pause
exit /b 1
