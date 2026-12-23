@echo off
setlocal
cd /d "%~dp0"
set "PYTHONUTF8=1"
set "PYTHON_TEST=import struct, sys; sys.exit(sys.version_info[:2] != (3, 12) or struct.calcsize('P') != 8)"

if exist ".venv\.smartjunction-installed" (
    ".venv\Scripts\python.exe" -c "%PYTHON_TEST%" >nul 2>&1
    if not errorlevel 1 goto run
)

echo SmartJunction ilk kurulum yapiliyor. Internet baglantisi gerekiyor.
py -3.12 -c "%PYTHON_TEST%" >nul 2>&1
if not errorlevel 1 (
    py -3.12 -m venv .venv
    goto install
)
python -c "%PYTHON_TEST%" >nul 2>&1
if errorlevel 1 goto python_missing
python -m venv .venv

:install
if errorlevel 1 goto failed
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
type nul > ".venv\.smartjunction-installed"

:run
".venv\Scripts\python.exe" serve_panel.py --open
if errorlevel 1 goto failed
exit /b 0

:python_missing
echo Python 3.12 64-bit gerekli. README.md dosyasindaki kurulum adimina bakin.
pause
exit /b 1

:failed
echo SmartJunction baslatilamadi. Yukaridaki hatayi ve README.md dosyasini kontrol edin.
pause
exit /b 1
