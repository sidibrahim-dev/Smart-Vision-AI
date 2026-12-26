@echo off
cd /d "%~dp0"
title Smart Vision AI
where node >nul 2>nul || (echo Node.js 22.18 or newer is required: https://nodejs.org & pause & exit /b 1)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)" || (echo Please update Node.js to 22.18 or newer: https://nodejs.org & pause & exit /b 1)
if not exist node_modules\vite (echo Installing the site, first run only... & call npm ci --no-audit --no-fund || (pause & exit /b 1))
if not exist admin\node_modules\vite (echo Installing the panel, first run only... & call npm ci --prefix admin --ignore-scripts --no-audit --no-fund || (pause & exit /b 1))
if not exist dist\index.html (echo Building the site, first run only... & call npm run build || (pause & exit /b 1))
if not exist admin\dist\index.html (echo Building the panel, first run only... & call npm run build --prefix admin || (pause & exit /b 1))
node --disable-warning=ExperimentalWarning scripts/ready.mjs
rem The panel opens only with a password that the owner chooses. Not chosen yet: its page opens in a second window.
node --disable-warning=ExperimentalWarning scripts/admin.mjs --check || start "Smart Vision AI - panel" cmd /c .\set-admin.bat
node --disable-warning=ExperimentalWarning server/index.ts --open
pause
