@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 goto :neednode
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 goto :neednode
node server.mjs --open
if errorlevel 1 pause
exit /b
:neednode
echo Install Node.js 24 or newer, then run start.cmd again.
echo https://nodejs.org/en/download
pause
exit /b 1
