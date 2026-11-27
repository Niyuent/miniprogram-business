@echo off
rem ============================================================
rem  Stop the local stack started by scripts\start-local.bat
rem  Only touches processes LISTENING on 5173 / 3000 / 3306.
rem ============================================================
setlocal enabledelayedexpansion
chcp 65001 >nul

for %%P in (5173 3000 3306) do (
  set "FOUND="
  for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":%%P" ^| findstr LISTENING') do (
    if not "%%A"=="0" (
      echo stopping PID %%A on port %%P
      taskkill /f /pid %%A >nul 2>&1
      set "FOUND=1"
    )
  )
  if not defined FOUND echo port %%P was idle
)

echo.
echo done.
endlocal
