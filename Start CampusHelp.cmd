@echo off
setlocal
cd /d "%~dp0"
set "PORT=4243"
set "RUNTIME=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%RUNTIME%" set "RUNTIME=node.exe"
echo Open http://127.0.0.1:4243 in a browser.
echo If the port is already in use, the preview may already be running.
"%RUNTIME%" server.mjs
if errorlevel 1 pause
