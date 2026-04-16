@echo off
title MAWAR - Backend Server
color 0A
echo.
echo  ================================
echo   MAWAR BACKEND STARTING...
echo  ================================
echo.

cd /d d:\MULTI_AGENT_WAR_ANTI\backend

:: Activate virtual environment
call venv\Scripts\activate.bat

:: Install any missing packages silently
pip install -r requirements.txt -q --no-warn-script-location

echo  [OK] Starting backend on port 8001...
echo  [OK] API Docs: http://localhost:8001/docs
echo.

python -m uvicorn main:app --host 0.0.0.0 --port 8001 --reload
