@echo off
setlocal
cd /d "%~dp0" || exit /b 1

call :check_port
if errorlevel 2 goto port_busy
if errorlevel 1 start "USACO Practice VM" "%ComSpec%" /d /c call "Start Practice.cmd"

echo Waiting for USACO Practice...
for /l %%i in (1,1,45) do (
  curl.exe --noproxy "*" --silent --fail --max-time 2 http://127.0.0.1:5050/api/health | findstr.exe /l /c:"USACO IDE 2.0" >nul
  if not errorlevel 1 goto open_browser
  timeout.exe /t 1 /nobreak >nul
)
echo Practice did not start. Check the USACO Practice VM window.
pause
exit /b 1

:open_browser
call :check_port
if errorlevel 1 goto port_busy
start "" "http://127.0.0.1:5050/"
exit /b %errorlevel%

:port_busy
echo Port 5050 is in use by another app or is no longer available.
pause
exit /b 1

:check_port
powershell.exe -NoProfile -NonInteractive -Command "$listeners = @(Get-NetTCPConnection -LocalPort 5050 -State Listen -ErrorAction SilentlyContinue); if (!$listeners.Count) { exit 1 }; if ($listeners.Count -ne 1 -or $listeners[0].LocalAddress -ne '127.0.0.1') { exit 2 }; $process = Get-Process -Id $listeners[0].OwningProcess -ErrorAction SilentlyContinue; $expected = (Resolve-Path -LiteralPath '.\qemu\qemu-system-x86_64.exe').Path; if ($process.Path -ne $expected) { exit 2 }; exit 0"
exit /b %errorlevel%
