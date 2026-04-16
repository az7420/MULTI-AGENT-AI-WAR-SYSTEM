@echo off
title MAWAR - Frontend Server
color 0B
echo.
echo  ================================
echo   MAWAR FRONTEND STARTING...
echo  ================================
echo.

cd /d d:\MULTI_AGENT_WAR_ANTI\frontend

echo  [OK] Starting frontend on port 3000...
echo  [OK] Open: http://localhost:3000
echo.

npm run dev
