@echo off
echo ==========================================
echo STARTING AI-COMMERCE SYSTEM
echo ==========================================

:: 1. Setup and run Backend (FastAPI)
echo [1/2] Processing Backend...
cd backend
if not exist "venv\Scripts\activate.bat" (
    echo Creating virtual environment for backend...
    python -m venv venv
)
call venv\Scripts\activate.bat
echo Installing Python dependencies...
pip install -r requirements.txt
echo Starting FastAPI (Port 8000)...
:: To force a specific run folder, enter its name below (e.g., set ACTIVE_RUN=run_2026)
set ACTIVE_RUN=
start "FastAPI Backend" cmd /c "venv\Scripts\activate.bat && uvicorn main:app --reload --port 8000"
cd ..

:: 2. Setup and run Frontend (Next.js)
echo [2/2] Processing Frontend...
cd frontend
if not exist "node_modules" (
    echo Installing Node.js dependencies...
    call npm install
)
echo Starting Next.js (Port 3000)...
start "Next.js Frontend" cmd /c "npm run dev"
cd ..

echo ==========================================
echo System is running!
echo Backend API: http://localhost:8000
echo Frontend UI: http://localhost:3000
echo ==========================================
pause