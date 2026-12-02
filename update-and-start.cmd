@echo off
setlocal
cd /d "%~dp0"
if not exist ".git" (
  echo This folder is a ZIP extract. Use start.cmd, or clone the repository first.
  pause
  exit /b 1
)
git pull --ff-only
if errorlevel 1 (
  echo Update failed. Check your GitHub access, network or local changes.
  pause
  exit /b 1
)
call start.cmd
