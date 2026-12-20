@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PYW="
where pyw >nul 2>nul
if not errorlevel 1 set "PYW=pyw -3"
if not defined PYW (
  where pythonw >nul 2>nul
  if not errorlevel 1 set "PYW=pythonw"
)
if not defined PYW (
  echo Оконный установщик требует Python 3.10+.
  echo Установите его с https://www.python.org/downloads/windows/
  pause
  exit /b 1
)

start "" %PYW% install_gui.py
exit /b 0
