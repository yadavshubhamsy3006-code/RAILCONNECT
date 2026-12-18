@echo off
echo ======================================================
echo   RAILCONNECT - Database Connection & Schema Verification
echo ======================================================
call npm.cmd run db:verify
