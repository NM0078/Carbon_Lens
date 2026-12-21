@echo off
setlocal
cd /d "%~dp0"
node -e "if(Number(process.versions.node.split('.')[0])<24)process.exit(1)" >nul 2>&1
if errorlevel 1 (
 echo Please install Node.js 24 from https://nodejs.org/ then restart this file.
 pause
 exit /b 1
)
if not exist "web\index.html" (
 echo Run Rebuild-CarbonLens.cmd first.
 pause
 exit /b 1
)
echo Keep this window open. If needed, open the address below in your browser.
if exist ".env" (
 node --env-file=.env local/start.mjs --open
) else (
 node local/start.mjs --open
)
if errorlevel 1 pause
