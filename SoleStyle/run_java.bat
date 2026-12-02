@echo off
title SoleStyle Java Server
echo ====================================================
echo         SOLESTYLE JAVA & MYSQL APPLICATION
echo ====================================================
echo.
echo Make sure MySQL server is running on localhost:3306!
echo Database: solestyle_db
echo.
cd /d "%~dp0"
echo Compiling Java source files...
javac -cp "lib/mysql-connector-java-8.0.30.jar;src" -d src src/*.java
if %errorlevel% neq 0 (
    echo Compilation failed! Please verify your JDK installation.
    pause
    exit /b %errorlevel%
)
echo Starting Java HttpServer on http://localhost:8080 ...
start "" http://localhost:8080
java -cp "lib/mysql-connector-java-8.0.30.jar;src" Main
pause
