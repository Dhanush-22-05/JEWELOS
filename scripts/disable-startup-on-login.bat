@echo off
:: JewelOS — Disable Background Startup on Windows Login

set STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup
set VBS_FILE=%STARTUP_DIR%\JewelOS-Platform.vbs
set OLD_VBS=%STARTUP_DIR%\JewelOS-Backend.vbs

if exist "%VBS_FILE%" del "%VBS_FILE%" >nul 2>&1
if exist "%OLD_VBS%" del "%OLD_VBS%" >nul 2>&1

echo [OK] Removed JewelOS from Windows Startup.
pause
