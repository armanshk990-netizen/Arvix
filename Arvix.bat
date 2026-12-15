@echo off
rem Double-click to start Arvix in its own window.
cd /d "%~dp0"
call .venv\Scripts\activate.bat
python run_arvix.py
pause
