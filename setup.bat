@echo off
echo ======================================================
echo   RAILCONNECT - Windows Setup Helper
echo ======================================================
echo.
if not exist "backend\.env" (
  echo Creating backend\.env from backend\.env.example...
  copy "backend\.env.example" "backend\.env" >nul
  echo IMPORTANT: Edit backend\.env with your MariaDB/MySQL password before running db:setup!
  echo.
)

echo [1/3] Installing root dependencies...
call npm.cmd install
if errorlevel 1 goto :error

echo [2/3] Installing backend dependencies...
call npm.cmd install --prefix backend
if errorlevel 1 goto :error

echo [3/3] Installing frontend dependencies...
call npm.cmd install --prefix frontend
if errorlevel 1 goto :error

echo.
echo Setup complete! Next steps:
echo   1. Ensure MariaDB or MySQL 8.0 service is running on port 3306.
echo   2. Update DB_USER, DB_PASSWORD, and DB_ADMIN_PASSWORD in backend\.env.
echo   3. Run: npm.cmd run db:setup
echo   4. Run: npm.cmd run db:seed
echo   5. Run: npm.cmd run db:verify
echo   6. Run: start.bat  (or npm.cmd run dev)
goto :eof

:error
echo Setup failed with exit code %errorlevel%.
exit /b %errorlevel%
