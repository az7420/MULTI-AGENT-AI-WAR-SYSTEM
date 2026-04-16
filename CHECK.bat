@echo off
echo ========================================
echo   MAWAR - Diagnostic Check
echo ========================================
echo.

echo Checking Python...
python --version
if errorlevel 1 (
    echo [FAIL] Python NOT found in PATH
) else (
    echo [OK] Python found
)

echo.
echo Checking Node.js...
node --version
if errorlevel 1 (
    echo [FAIL] Node.js NOT found in PATH
) else (
    echo [OK] Node.js found
)

echo.
echo Checking npm...
npm --version
if errorlevel 1 (
    echo [FAIL] npm NOT found
) else (
    echo [OK] npm found
)

echo.
echo Checking project files...
if exist "d:\MULTI_AGENT_WAR_ANTI\frontend\package.json" (
    echo [OK] Frontend found
) else (
    echo [FAIL] Frontend NOT found
)

if exist "d:\MULTI_AGENT_WAR_ANTI\backend\main.py" (
    echo [OK] Backend found
) else (
    echo [FAIL] Backend NOT found
)

echo.
echo ========================================
echo   Copy the output above and share it
echo ========================================
pause
