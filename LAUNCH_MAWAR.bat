@echo off
title MAWAR - Multi-Agent AI War Strategy System

echo.
echo  ███╗   ███╗ █████╗ ██╗    ██╗ █████╗ ██████╗ 
echo  ████╗ ████║██╔══██╗██║    ██║██╔══██╗██╔══██╗
echo  ██╔████╔██║███████║██║ █╗ ██║███████║██████╔╝
echo  ██║╚██╔╝██║██╔══██║██║███╗██║██╔══██║██╔══██╗
echo  ██║ ╚═╝ ██║██║  ██║╚███╔███╔╝██║  ██║██║  ██║
echo  ╚═╝     ╚═╝╚═╝  ╚═╝ ╚══╝╚══╝ ╚═╝  ╚═╝╚═╝  ╚═╝
echo.
echo  Multi-Agent AI War Strategy System
echo  ====================================
echo.

:: ── Check Python ────────────────────────────────────────────────────────────
python --version >nul 2>&1
if errorlevel 1 (
    echo  [ERROR] Python is not installed!
    echo  Please download Python from: https://python.org/downloads
    echo  Make sure to check "Add Python to PATH" during install.
    pause
    exit /b
)

:: ── Check Node ───────────────────────────────────────────────────────────────
node --version >nul 2>&1
if errorlevel 1 (
    echo  [ERROR] Node.js is not installed!
    echo  Please download Node.js from: https://nodejs.org
    pause
    exit /b
)

echo  [OK] Python found
echo  [OK] Node.js found
echo.

:: ── BACKEND SETUP ────────────────────────────────────────────────────────────
echo  [1/4] Setting up backend...

cd /d d:\MULTI_AGENT_WAR_ANTI\backend

if not exist "venv\" (
    echo        Creating Python environment...
    python -m venv venv
)

echo        Installing Python packages (first time = 5 mins)...
call venv\Scripts\activate.bat
pip install -r requirements.txt -q --no-warn-script-location

echo  [OK] Backend ready!
echo.

:: ── FRONTEND SETUP ───────────────────────────────────────────────────────────
echo  [2/4] Setting up frontend...

cd /d d:\MULTI_AGENT_WAR_ANTI\frontend

if not exist "node_modules\" (
    echo        Installing packages (first time = 2 mins)...
    npm install --silent
)

echo  [OK] Frontend ready!
echo.

:: ── START SERVERS ────────────────────────────────────────────────────────────
echo  [3/4] Starting backend server...
start "MAWAR Backend" cmd /k "cd /d d:\MULTI_AGENT_WAR_ANTI\backend && venv\Scripts\activate && python -m uvicorn main:app --host 0.0.0.0 --port 8001 --reload"

echo        Waiting for backend to start...
timeout /t 5 /nobreak >nul

echo  [4/4] Starting frontend...
start "MAWAR Frontend" cmd /k "cd /d d:\MULTI_AGENT_WAR_ANTI\frontend && npm run dev"

echo        Waiting for frontend to start...
timeout /t 6 /nobreak >nul

:: ── OPEN BROWSER ─────────────────────────────────────────────────────────────
echo.
echo  ====================================
echo  Opening browser...
echo  App: http://localhost:3000
echo  ====================================
echo.
start http://localhost:3000

echo  Done! Your app is running.
echo  Close this window anytime.
echo.
pause
