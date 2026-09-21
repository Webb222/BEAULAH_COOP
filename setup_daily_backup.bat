@echo off
REM Daily Database Backup Script for Windows Task Scheduler
REM This file will be scheduled to run daily at 2:00 AM

REM Change to app directory
cd /d "%~dp0"

REM Activate virtual environment (if using one)
REM call venv\Scripts\activate.bat

REM Run backup script
python backup_database.py

REM Log completion
echo Backup completed at %date% %time% >> backup_schedule.log
