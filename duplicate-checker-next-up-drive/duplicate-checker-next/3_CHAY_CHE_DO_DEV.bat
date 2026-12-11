@echo off
title DeepVerify Checker - Che do Dev (Tu dong cap nhat khi sua code/UI)
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [LOI] May tinh chua cai Node.js! Vui long cai tai https://nodejs.org
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo Lan dau chay, dang tu dong tai thu vien...
    call npm.cmd install
    if %errorlevel% neq 0 (
        pause
        exit /b 1
    )
)

echo ==================================================
echo   DANG BAT CHE DO DEV (SUA CODE / GIAO DIEN UX-UI)
echo   Trinh duyet se tu mo tai: http://localhost:3000
echo   Moi thay doi code se tu dong cap nhat tren web!
echo ==================================================
echo.

start /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm.cmd run dev
pause
