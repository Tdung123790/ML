@echo off
echo ==========================================
echo KHOI DONG HE THONG AI-COMMERCE
echo ==========================================

:: 1. Thiet lap va chay Backend (FastAPI)
echo [1/2] Dang xu ly Backend...
cd backend
if not exist "venv\Scripts\activate.bat" (
    echo Tao moi truong ao venv cho backend...
    python -m venv venv
)
call venv\Scripts\activate.bat
echo Cai dat thu vien Python (neu chua co)...
pip install fastapi uvicorn scikit-learn pandas joblib google-cloud-bigquery langchain openai
echo Khoi dong FastAPI (Port 8000)...
start "FastAPI Backend" cmd /c "venv\Scripts\activate.bat && uvicorn main:app --reload --port 8000"
cd ..

:: 2. Thiet lap va chay Frontend (Next.js)
echo [2/2] Dang xu ly Frontend...
cd frontend
if not exist "node_modules" (
    echo Cai dat thu vien Node.js...
    call npm install
    call npm install framer-motion lucide-react three @react-three/fiber @react-three/drei
)
echo Khoi dong Next.js (Port 3000)...
start "Next.js Frontend" cmd /c "npm run dev"
cd ..

echo ==========================================
echo He thong dang chay!
echo Backend API: http://localhost:8000
echo Frontend UI: http://localhost:3000
echo ==========================================
pause