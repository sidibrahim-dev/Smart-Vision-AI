@echo off
cd /d "%~dp0"
title Smart Vision AI - panel
if not exist admin\node_modules\vite (echo Installing the panel, first run only... & call npm ci --prefix admin --ignore-scripts --no-audit --no-fund || (pause & exit /b 1))
if not exist admin\dist\index.html (echo Building the panel, first run only... & call npm run build --prefix admin || (pause & exit /b 1))
node --disable-warning=ExperimentalWarning scripts/panel.mjs
pause
