@echo off
title JewelOS Shutdown
cd /d "%~dp0"

echo [JewelOS] Stopping JewelOS Master Supervisor, Backend, and Frontend...

:: Terminate Platform Supervisor if PID file exists
if exist logs\platform-supervisor.pid (
    for /f %%p in (logs\platform-supervisor.pid) do (
        echo Terminating Master Platform Supervisor PID %%p
        taskkill /T /F /PID %%p >nul 2>&1
    )
    del logs\platform-supervisor.pid >nul 2>&1
)

:: Terminate Backend Supervisor if PID file exists
if exist logs\supervisor.pid (
    for /f %%p in (logs\supervisor.pid) do (
        echo Terminating Backend Supervisor PID %%p
        taskkill /T /F /PID %%p >nul 2>&1
    )
    del logs\supervisor.pid >nul 2>&1
)

:: Find and terminate remaining process on port 3000
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :3000 ^| findstr LISTENING') do (
    echo Terminating Backend on port 3000 PID %%a
    taskkill /F /PID %%a >nul 2>&1
)

:: Find and terminate remaining process on port 5174
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :5174 ^| findstr LISTENING') do (
    echo Terminating Frontend on port 5174 PID %%a
    taskkill /F /PID %%a >nul 2>&1
)

echo.
echo [JewelOS] Backend and Frontend servers stopped cleanly.
echo [JewelOS] PostgreSQL Windows Service remains running in the background.
