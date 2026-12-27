@echo off
setlocal
cd /d "%~dp0backend"
where node >nul 2>nul
if errorlevel 1 (
 echo Install Node.js LTS from https://nodejs.org and run this file again.
 pause
 exit /b 1
)
node -e "require('express');require('sharp')" >nul 2>nul
if errorlevel 1 (
 call npm ci
 if errorlevel 1 (
  echo Dependency installation failed. Check your internet connection.
  pause
  exit /b 1
 )
)
echo Open http://localhost:3000 after the server starts.
echo If you changed PORT in backend/.env, use that port instead.
node server.js
pause
