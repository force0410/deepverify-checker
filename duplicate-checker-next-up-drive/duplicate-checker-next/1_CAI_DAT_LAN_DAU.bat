@echo off
title Cai dat lan dau - DeepVerify Checker
cd /d "%~dp0"

echo ==================================================
echo   CAI DAT LAN DAU - DEEPVERIFY CHECKER
echo ==================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [LOI] May tinh cua ban chua cai Node.js!
    echo.
    echo Hay cai Node.js truoc:
    echo   1. Mo trinh duyet vao trang: https://nodejs.org
    echo   2. Bam nut mau xanh co chu LTS de tai ve
    echo   3. Mo file vua tai, bam Next lien tuc den khi xong
    echo   4. Chay lai file 1_CAI_DAT_LAN_DAU.bat nay.
    echo.
    pause
    exit /b 1
)

echo [1/2] Dang tai thu vien can thiet (mat khoang 1-2 phut)...
call npm.cmd install
if %errorlevel% neq 0 (
    echo.
    echo [LOI] Khong tai duoc thu vien. Vui long kiem tra ket noi mang!
    pause
    exit /b 1
)

echo.
echo [2/2] Dang dong goi ung dung de chay nhanh...
call npm.cmd run build
if %errorlevel% neq 0 (
    echo.
    echo [LOI] Qua trinh dong goi gap su co.
    pause
    exit /b 1
)

echo.
echo ==================================================
echo   CAI DAT THANH CONG!
echo   Tu gio ban chi can bam dup file 2_CHAY_WEB.bat
echo   de su dung website.
echo ==================================================
echo.
pause
