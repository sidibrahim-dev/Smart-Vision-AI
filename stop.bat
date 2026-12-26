@echo off
cd /d "%~dp0"
title Smart Vision AI - stop
node scripts/stop.mjs
timeout /t 4 >nul
