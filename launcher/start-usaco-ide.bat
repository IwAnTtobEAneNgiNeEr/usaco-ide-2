@echo off
setlocal
if "%USACO_IDE_USER_DATA_DIR%"=="" (
  echo Set USACO_IDE_USER_DATA_DIR to your Practice data directory first. See README.md.
  exit /b 1
)
set "USACO_IDE_HOST=127.0.0.1"
set "USACO_COMPANION_PORT=0"
call npm.cmd --prefix "%~dp0.." start
exit /b %errorlevel%
