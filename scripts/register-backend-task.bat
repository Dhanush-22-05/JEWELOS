@echo off
:: JewelOS — Register Backend Windows Scheduled Task
:: Configures Windows Task Scheduler to start the JewelOS Backend Supervisor on boot/logon.

echo ===========================================================
echo   Registering JewelOS Backend Scheduled Task
echo ===========================================================

set TASK_NAME=JewelOS-Backend-Supervisor
set NODE_EXE=C:\Program Files\nodejs\node.exe
if not exist "%NODE_EXE%" (
    for /f "tokens=*" %%i in ('where node 2^>nul') do set NODE_EXE=%%i
)

set SCRIPT_PATH=D:\JEWELOS\scripts\backend-supervisor.js

echo Node Binary: %NODE_EXE%
echo Script Path: %SCRIPT_PATH%

schtasks /create /tn "%TASK_NAME%" /tr "\"%NODE_EXE%\" \"%SCRIPT_PATH%\"" /sc ONLOGON /rl HIGHEST /f
if %errorLevel% equ 0 (
    echo.
    echo [SUCCESS] Scheduled Task "%TASK_NAME%" created successfully.
    echo The JewelOS Backend will now start automatically whenever you sign in.
) else (
    echo.
    echo [NOTICE] If Task Scheduler requires elevated permissions, run this script as Administrator,
    echo or use "scripts\enable-startup-on-login.bat" which requires no administrator rights.
)

pause

