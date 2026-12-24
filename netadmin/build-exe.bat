@echo off
REM ============================================================
REM  Build netadmin.exe on Windows (requires Python 3.9+)
REM  Double-click this file. The .exe appears in the dist\ folder.
REM ============================================================
cd /d "%~dp0"

echo [1/4] Kiem tra Python...
python --version || (echo Chua cai Python 3.9+ tu python.org & pause & exit /b 1)

echo [2/4] Cai PyInstaller + thu vien tuy chon...
python -m pip install --upgrade pip
python -m pip install pyinstaller paramiko requests psutil || (echo Cai that bai & pause & exit /b 1)

echo [3/4] Dong goi (dung netadmin.spec)...
python -m PyInstaller --noconfirm netadmin.spec || (echo Build that bai & pause & exit /b 1)

echo [4/4] Sao chep thu muc profiles canh file exe (de de them thiet bi moi)...
if not exist "dist\profiles" xcopy /E /I /Y profiles "dist\profiles" >nul

echo.
echo ================================================================
echo  XONG! File chay:  dist\netadmin.exe
echo  Them dong thiet bi moi: chi can bo them file .json vao dist\profiles\
echo ================================================================
echo.
pause
