@echo off
setlocal
cd /d "%~dp0"
if not exist "outputs\govee-blossom01" mkdir "outputs\govee-blossom01"
python sync_blossom_govee.py >> "outputs\govee-blossom01\collector.log" 2>&1
exit /b %ERRORLEVEL%
