@echo off
title DeepVerify Checker - Dang chay (Khong tat cua so nay khi dang dung web)
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [LOI] May tinh chua cai Node.js! Vui long cai tai https://nodejs.org
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo Lan dau chay, dang tu dong cai dat thu vien...
    call npm.cmd install
    if %errorlevel% neq 0 (
        pause
        exit /b 1
    )
)

if not exist ".next\" (
    echo Dang chuan bi ung dung cho lan chay dau tien...
    call npm.cmd run build
    if %errorlevel% neq 0 (
        pause
        exit /b 1
    )
)

echo ==================================================
echo   DEEPVERIFY CHECKER DANG KHOI DONG...
echo   Trinh duyet se tu mo tai: http://localhost:3000
echo   LUU Y: Giu cua so nay mo trong luc su dung web.
echo   Khi khong dung nua thi bam dau X de tat.
echo ==================================================
echo.

start /b cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
call npm.cmd run start
pause
