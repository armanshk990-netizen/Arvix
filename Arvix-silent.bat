@echo off
rem Same as Arvix.bat but with no black console window. Use it once Arvix.bat works.
cd /d "%~dp0"
start "" ".venv\Scripts\pythonw.exe" run_arvix.py
