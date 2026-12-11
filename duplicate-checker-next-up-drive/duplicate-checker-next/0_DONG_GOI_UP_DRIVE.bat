@echo off
title Dong goi du an de up len Google Drive
cd /d "%~dp0"

echo ==================================================
echo   DANG DONG GOI DU AN SACH SE (BO QUA FILE NANG)
echo ==================================================
echo.

set "PARENT_DIR=%~dp0.."
for %%I in ("%~dp0.") do set "FOLDER_NAME=%%~nxI"
set "ZIP_PATH=%PARENT_DIR%\%FOLDER_NAME%-up-drive.zip"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$src = (Get-Location).Path; " ^
  "$tmp = Join-Path $env:TEMP ('pack_' + [guid]::NewGuid().ToString('N')); " ^
  "robocopy $src $tmp /E /XD node_modules .next .cache | Out-Null; " ^
  "if (Test-Path '%ZIP_PATH%') { Remove-Item '%ZIP_PATH%' -Force }; " ^
  "Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath '%ZIP_PATH%' -Force; " ^
  "Remove-Item $tmp -Recurse -Force; " ^
  "Write-Host 'Da tao file thanh cong!' -ForegroundColor Green"

echo.
echo File dong goi nam o day:
echo   %ZIP_PATH%
echo.
echo Ban chi can keo file .zip nay tai len Google Drive la xong!
echo.
pause
