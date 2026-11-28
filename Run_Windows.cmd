@echo off
rem ============================================================================
rem CHAY GAME LIFEQUEST TREN WINDOWS (nhap dup file nay)
rem  1. Build game (ghep 10 phan thanh index.html).
rem  2. Chay server tai http://127.0.0.1:10000 - chi may nay truy cap duoc.
rem Muon bat AI: tao file .env tu .env.example (xem README.md).
rem ============================================================================
rem Chuyen vao thu muc chua file nay, de chay dung du nhap dup tu dau.
cd /d "%~dp0"
rem Uu tien lenh "py -3" (Python Launcher), neu khong co thi dung "python".
where py >nul 2>&1
if errorlevel 1 (
  set "PY=python"
) else (
  set "PY=py -3"
)
%PY% v113\build.py
if errorlevel 1 goto fail
rem Chi lang nghe tren may local, khong mo ra mang ngoai.
set HOST=127.0.0.1
if not defined PORT set PORT=10000
 echo Open http://127.0.0.1:%PORT% in your browser.
%PY% v113\server.py
:fail
rem Giu cua so lai de doc thong bao loi (neu co).
pause
