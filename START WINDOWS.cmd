@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo This launcher needs Node.js 20 or newer.
  echo Install Node.js LTS from https://nodejs.org/ then reopen this file.
  pause
  exit /b 1
)
node server.mjs %*
pause
