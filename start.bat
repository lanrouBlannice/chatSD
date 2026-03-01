@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "node_modules" call npm install --silent
if not exist "dist\src\server.js" call npx tsc --silent

start "" http://127.0.0.1:4342
node dist/src/server.js
