@echo off
setlocal
cd /d "%~dp0"
node -e "if(Number(process.versions.node.split('.')[0])<24)process.exit(1)" >nul 2>&1
if errorlevel 1 (
 echo Please install Node.js 24 from https://nodejs.org/
 pause
 exit /b 1
)
if not exist "node_modules\vite\package.json" (
 call npm ci
 if errorlevel 1 goto failed
)
call npm run build
if errorlevel 1 goto failed
echo Build complete. Run Start-CarbonLens.cmd to open the site.
pause
exit /b 0
:failed
echo Build failed. Check the messages above and run npm ci if dependencies changed.
pause
exit /b 1
