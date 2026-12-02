@echo off
setlocal
cd /d "%~dp0"
if exist ".git" if exist "server.mjs" if exist "update-and-start.cmd" (
  call update-and-start.cmd
  exit /b
)
where git.exe >nul 2>nul || goto :tools
if exist "aeroguard-local" (
  if not exist "aeroguard-local\.git" goto :occupied
  pushd "aeroguard-local"
  git remote get-url origin | findstr /I /X /L /C:"https://github.com/xwxlll/aeroguard-local.git" >nul || goto :occupied
  git pull --ff-only || goto :failed
) else (
  git clone https://github.com/xwxlll/aeroguard-local.git aeroguard-local || goto :failed
  pushd "aeroguard-local"
)
call start.cmd
exit /b
:occupied
echo Existing directory is not the expected repository. Choose another folder.
goto :failed
:tools
echo Install Git for Windows and Node.js 24 or newer before running this launcher.
:failed
pause
exit /b 1
