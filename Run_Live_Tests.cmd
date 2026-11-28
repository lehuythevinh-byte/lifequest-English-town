@echo off
rem Chay kiem thu LIVE voi Claude Haiku 4.5 that (co tinh phi theo tai khoan Anthropic cua ban).
rem Can ANTHROPIC_API_KEY trong tep .env. Mac dinh toi da 220 yeu cau va 0.60 USD.
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Chua cai Node.js 20+.
  pause
  exit /b 1
)
if not exist node_modules\@anthropic-ai\sdk call npm install --omit=dev --no-audit --no-fund
node tests\run-regression.cjs --live --confirm-live --max-requests 220 --budget-usd 0.60
echo Bao cao: docs\TEST_REPORT.md
pause
