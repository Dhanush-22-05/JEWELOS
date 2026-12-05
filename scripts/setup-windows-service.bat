@echo off
:: JewelOS — PostgreSQL Windows Service Recovery Configuration
:: Run this batch file as Administrator to configure automatic boot and crash recovery.

net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [ERROR] This script requires Administrator privileges.
    echo Please right-click "setup-windows-service.bat" and select "Run as administrator".
    pause
    exit /b 1
)

echo ===========================================================
echo   Configuring PostgreSQL Windows Service (postgresql-x64-17)
echo ===========================================================

:: 1. Set service to start automatically on Windows boot
sc.exe config postgresql-x64-17 start= auto
if %errorLevel% equ 0 (
    echo [OK] Set startup type to AUTO_START.
) else (
    echo [WARN] Failed setting startup type.
)

:: 2. Configure automatic restart on crash (5s first failure, 10s second, 60s third)
sc.exe failure postgresql-x64-17 reset= 86400 actions= restart/5000/restart/10000/restart/60000
if %errorLevel% equ 0 (
    echo [OK] Configured automatic restart on service failure.
) else (
    echo [WARN] Failed configuring failure recovery actions.
)

:: 3. Start service if currently stopped
sc.exe query postgresql-x64-17 | findstr "RUNNING" >nul
if %errorLevel% neq 0 (
    echo [INFO] Starting postgresql-x64-17 service...
    net start postgresql-x64-17
) else (
    echo [OK] Service postgresql-x64-17 is already running.
)

echo.
echo ===========================================================
echo   Configuration Complete! PostgreSQL is permanently configured.
echo ===========================================================
pause

