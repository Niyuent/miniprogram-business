@echo off
rem ============================================================
rem  Shangmeng local stack launcher (no Docker required)
rem  MySQL 8.0.28 portable + NestJS server + Vite web console
rem  Double-click this file from Explorer to start the product.
rem  ASCII-only by design: avoid code page corruption in cmd.
rem ============================================================
setlocal
chcp 65001 >nul
set "ROOT=%~dp0.."
set "MYSQL_HOME=D:\mysql-portable\mysql-8.0.28-winx64"
set "MYSQL_INI=D:\mysql-portable\my.ini"

echo.
echo [1/3] MySQL  : checking port 3306
netstat -ano | findstr ":3306" | findstr LISTENING >nul
if errorlevel 1 (
  if not exist "%MYSQL_HOME%\bin\mysqld.exe" (
    echo        ERROR: portable MySQL not found at %MYSQL_HOME%
    pause
    exit /b 1
  )
  echo        starting portable mysqld ...
  start "MySQL-8.0.28" /min "%MYSQL_HOME%\bin\mysqld.exe" --defaults-file="%MYSQL_INI%" --console
  timeout /t 8 /nobreak >nul
) else (
  echo        already running, skipped
)

echo [2/3] SERVER : building + starting on port 3000
pushd "%ROOT%\server"
call npm run build >nul 2>&1
popd
start "Shangmeng-Server-3000" cmd /k "cd /d %ROOT%\server && node dist/main"
timeout /t 8 /nobreak >nul

echo [3/3] WEB    : starting Vite dev server on port 5173
start "Shangmeng-Web-5173" cmd /k "cd /d %ROOT% && npm run dev:web"
timeout /t 8 /nobreak >nul

echo.
echo   Web console : http://localhost:5173
echo   API base    : http://localhost:3000/api/v1
echo   API docs    : http://localhost:3000/api/docs
echo   Health      : http://localhost:3000/api/v1/health
echo.
echo   Demo login  : admin / Test@123456
echo   Stop        : run scripts\stop-local.bat
echo.
start "" http://localhost:5173
endlocal
