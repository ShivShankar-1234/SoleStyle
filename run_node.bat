@echo off
title SoleStyle Web Server
echo ====================================================
echo             SOLESTYLE WEB APPLICATION
echo ====================================================
echo.
echo Starting SoleStyle Node Server on port 8080...
echo.
cd /d "%~dp0"
start "" http://localhost:8080
node server.js
pause
