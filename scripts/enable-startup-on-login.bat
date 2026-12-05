@echo off
:: JewelOS — Enable Full Platform Background Startup on Windows Login (No Admin Needed)
:: Places a silent background launcher into the User Startup folder.

echo ===========================================================
echo   Configuring JewelOS Full Platform Startup on User Login
echo ===========================================================

set STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup
set VBS_FILE=%STARTUP_DIR%\JewelOS-Platform.vbs
set OLD_VBS=%STARTUP_DIR%\JewelOS-Backend.vbs

if exist "%OLD_VBS%" del "%OLD_VBS%" >nul 2>&1

echo Creating silent background platform launcher at:
echo %VBS_FILE%
echo.

(
    echo Set WshShell = CreateObject^("WScript.Shell"^)
    echo WshShell.CurrentDirectory = "D:\JEWELOS"
    echo WshShell.Run """C:\Program Files\nodejs\node.exe"" ""D:\JEWELOS\scripts\platform-supervisor.js""", 0, False
) > "%VBS_FILE%"

if exist "%VBS_FILE%" (
    echo [SUCCESS] JewelOS Full Platform Startup is enabled!
    echo When you sign in to Windows:
    echo 1. PostgreSQL (Windows Service) starts automatically.
    echo 2. The JewelOS Platform Supervisor starts silently in the background.
    echo 3. The Backend API Server runs on http://localhost:3000.
    echo 4. The Frontend UI Server runs on http://localhost:5174/login.
    echo 5. Both services recover automatically from crashes or reboots.
) else (
    echo [ERROR] Could not write to Startup directory.
)

echo.
pause
