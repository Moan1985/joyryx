@echo off
title JOYRYX
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto nonode
if not exist "node_modules\electron\package.json" goto install
if not exist "node_modules\electron\dist\electron.exe" goto repair
goto run

:install
echo.
echo First run: downloading Electron (about 100 MB, only once). Please keep this window open...
call npm install
if errorlevel 1 goto fail
if not exist "node_modules\electron\dist\electron.exe" goto repair
goto run

:repair
echo.
echo Finishing the Electron download (the last one did not complete). Please keep this window open...
if exist "node_modules\electron\dist" rmdir /s /q "node_modules\electron\dist"
if exist "node_modules\electron\path.txt" del /q "node_modules\electron\path.txt"
call node "node_modules\electron\install.js"
if exist "node_modules\electron\dist\electron.exe" goto fixpath
echo Unpacking Electron with Windows tools...
if not exist "node_modules\electron\dist" mkdir "node_modules\electron\dist"
for /r "%LOCALAPPDATA%\electron\Cache" %%f in (electron-v*-win32-x64.zip) do set "EZIP=%%f"
if not defined EZIP goto fail
tar -xf "%EZIP%" -C "node_modules\electron\dist"
:fixpath
if not exist "node_modules\electron\dist\electron.exe" goto fail
<nul set /p="electron.exe" > "node_modules\electron\path.txt"
goto run

:run
echo.
echo Starting Joyryx on the monitor your mouse is on...
call npm start
if errorlevel 1 goto fail
exit /b

:nonode
echo.
echo Node.js is not installed yet. Opening nodejs.org - install the LTS version, then run this again.
start "" https://nodejs.org
pause
exit /b

:fail
echo.
echo Joyryx could not start. The message above says why - copy it or take a photo and include it in your bug report.
echo If electron.exe keeps disappearing, your antivirus may be removing it.
pause
exit /b
