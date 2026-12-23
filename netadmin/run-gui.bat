@echo off
REM Double-click this file on Windows to open the netadmin graphical interface.
REM Requires Python 3.9+ from python.org (Tkinter is included).
cd /d "%~dp0"
python -m netadmin.gui
if errorlevel 1 (
  echo.
  echo Khong mo duoc GUI. Kiem tra:
  echo   1^) Da cai Python 3.9+ tu python.org chua? Go: python --version
  echo   2^) Cai thu vien tuy chon:  pip install -e ".[all]"
  echo.
  pause
)
