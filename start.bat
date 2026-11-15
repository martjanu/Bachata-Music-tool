@echo off
rem Start Bachata Musicality on Windows.
rem Runs the server through python -m bachata instead of the bachata.exe
rem launcher, which Smart App Control blocks because it is unsigned.
setlocal
cd /d "%~dp0"

rem Always rebuild, so the served UI is never older than the source.
echo Building the web interface...
pushd web
call npm run build || (popd & echo Build failed. & pause & exit /b 1)
popd

rem Quadro P620 (Pascal, 2 GB) is not supported by the CUDA 12.8 PyTorch build.
if "%BACHATA_DEVICE%"=="" set BACHATA_DEVICE=cpu
if "%BACHATA_PORT%"=="" set BACHATA_PORT=8000
start "" cmd /c "timeout /t 5 >nul & start http://127.0.0.1:%BACHATA_PORT%"

cd server
uv run python -m bachata
pause
