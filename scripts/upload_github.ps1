# LifeQuest V114 - đưa mã nguồn lên GitHub an toàn (không force push, không đẩy .env hay tệp sinh ra).
# Các phần v113/parts/*.bin mỗi tệp 16 MB (< giới hạn 100 MB của GitHub) nên không cần Git LFS.
# Cách dùng (PowerShell, trong thư mục dự án):
#   powershell -ExecutionPolicy Bypass -File scripts\upload_github.ps1 -Repo https://github.com/<tài-khoản>/<repo>.git -Branch v114-adaptive-education
param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [string]$Branch = "v114-adaptive-education",
  [string]$Message = "LifeQuest V114 - Adaptive Education & AI Research Engine"
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Chưa cài Git. Tải tại https://git-scm.com/" }
# 1. Kiểm tra toàn vẹn trước khi đẩy
node scripts/verify_sha256.cjs
if ($LASTEXITCODE -ne 0) { throw "Kiểm tra SHA-256 thất bại - dừng." }
# 2. Không bao giờ đẩy bí mật hoặc tệp sinh ra
foreach ($f in @(".env", "dist/index.html", "dist/index.html.gz")) { if (Test-Path $f) { Write-Host "Bỏ qua (đã có trong .gitignore): $f" } }
$big = Get-ChildItem -Recurse -File -Exclude *.bin | Where-Object { $_.FullName -notmatch "\\(node_modules|dist|\.git)\\" -and $_.Length -gt 50MB }
if ($big) { $big | ForEach-Object { Write-Warning "Tệp lớn > 50 MB: $($_.FullName)" }; throw "Có tệp quá lớn ngoài v113/parts - kiểm tra lại." }
if (-not (Test-Path ".git")) { git init | Out-Null }
# .gitignore là tệp gốc của V113 (không có node_modules/, dist/, .data/ của V114) nên thêm loại trừ cục bộ
# vào .git/info/exclude (không phải tệp được commit, không sửa .gitignore gốc).
$exclude = ".git/info/exclude"; New-Item -ItemType Directory -Force ".git/info" | Out-Null
$have = if (Test-Path $exclude) { Get-Content $exclude } else { @() }
foreach ($p in @("node_modules/", "dist/", ".data/", "tests/.last-export-dir")) { if ($have -notcontains $p) { Add-Content -Path $exclude -Value $p -Encoding utf8 } }
git checkout -B $Branch
git add -A
git status --short
$staged = git diff --cached --name-only
if ($staged -match "(^|/)\.env$") { throw ".env đang được thêm vào commit - dừng." }
if ($staged -match "^(node_modules|dist|\.data)/") { throw "node_modules/, dist/ hoặc .data/ đang được thêm vào commit - dừng." }
git commit -m $Message
if (-not (git remote | Select-String -SimpleMatch "origin")) { git remote add origin $Repo }
# 3. Đẩy lên nhánh riêng (không ghi đè lịch sử main). Tạo Pull Request trên GitHub để gộp.
git push -u origin $Branch
Write-Host "Đã đẩy nhánh $Branch. Mở GitHub để tạo Pull Request vào main."
