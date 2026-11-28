@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Chua cai Node.js 20+. Tai tai https://nodejs.org/ roi chay lai.
  pause
  exit /b 1
)
set NEED_INSTALL=
if not exist node_modules\@anthropic-ai\sdk set NEED_INSTALL=1
if not exist node_modules\pg set NEED_INSTALL=1
if defined NEED_INSTALL (
  echo Dang cai thu vien Claude SDK va PostgreSQL...
  call npm install --omit=dev --no-audit --no-fund
)
if not exist dist\index.html (
  node v114\build.cjs
  if errorlevel 1 goto fail
)
set HOST=127.0.0.1
if not defined PORT set PORT=10000
echo Mo http://127.0.0.1:%PORT% trong trinh duyet (Chrome hoac Edge de dung micro).
start "" http://127.0.0.1:%PORT%
node server_v114.cjs
:fail
pause
