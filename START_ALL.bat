@echo off
title MAWAR - Full System Launcher
color 0C
echo.
echo  ██╗    ██╗ █████╗ ██████╗
echo  ██║    ██║██╔══██╗██╔══██╗
echo  ██║ █╗ ██║███████║██████╔╝
echo  ██║███╗██║██╔══██║██╔══██╗
echo  ╚███╔███╔╝██║  ██║██║  ██║
echo   ╚══╝╚══╝ ╚═╝  ╚═╝╚═╝  ╚═╝
echo.
echo  Multi-Agent AI War Strategy System
echo  ====================================
echo.

echo  [1/2] Launching Backend...
start "MAWAR Backend" cmd /k "cd /d d:\MULTI_AGENT_WAR_ANTI\backend && venv\Scripts\activate && python -m uvicorn main:app --host 0.0.0.0 --port 8001 --reload"

echo  Waiting for backend to start...
timeout /t 5 /nobreak >nul

echo  [2/2] Launching Frontend...
start "MAWAR Frontend" cmd /k "cd /d d:\MULTI_AGENT_WAR_ANTI\frontend && npm run dev"

echo  Waiting for frontend to start...
timeout /t 5 /nobreak >nul

echo.
echo  ====================================
echo   Opening browser...
echo  ====================================
start http://localhost:3000

echo.
echo  Both servers are running!
echo  - Backend:  http://localhost:8001
echo  - Frontend: http://localhost:3000
echo.
echo  Close this window — servers run in their own windows.
timeout /t 4 /nobreak >nul
