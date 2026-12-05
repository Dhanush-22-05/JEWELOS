@echo off
title JewelOS ERP Platform
cd /d "%~dp0"

echo [JewelOS] Launching JewelOS Platform services...
node scripts\start-jewelos.js

pause
