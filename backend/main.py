from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import pandas as pd
import io
from typing import Dict, Any

from .utils import clean_data, load_model_artifacts, safe_agent_query

import logging

logger = logging.getLogger(__name__)

# 1. ML Inference: Load model artifact một lần duy nhất lúc startup qua lifespan context manager
ml_models = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Load model
    ml_models["artifacts"] = load_model_artifacts()
    yield
    # Shutdown: Clean up
    ml_models.clear()

app = FastAPI(lifespan=lifespan)

# 2. Cấu hình CORSMiddleware cho localhost:3000
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# 1. ML Inference: Load model artifact một lần duy nhất lúc startup qua lifespan context manager
async def upload_eda(file: UploadFile = File(...)):
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Chỉ chấp nhận file CSV.")
    
    try:
        contents = await file.read()
        df = pd.read_csv(io.BytesIO(contents))
        df_cleaned = clean_data(df)
        return {
            "row_count": int(len(df_cleaned)),
            "columns": [str(c) for c in df_cleaned.columns],
            "missing_values_after_cleaning": int(df_cleaned.isnull().sum().sum()),
            "summary": "Data cleaned and processed successfully.",
        }
    except pd.errors.EmptyDataError:
        raise HTTPException(status_code=400, detail="CSV file is empty.")
    except Exception:
        logger.exception("Error processing CSV upload")
        raise HTTPException(status_code=500, detail="Đã xảy ra lỗi trong quá trình xử lý file.")

@app.post("/api/predict")
async def predict(data: Dict[str, Any]):
    # Sử dụng model đã load ở lifespan
    if not ml_models.get("artifacts"):
        raise HTTPException(status_code=500, detail="Model is not loaded.")
    
    # Mô phỏng dự đoán pattern
    return {
        "prediction": "pattern_alpha",
        "confidence": 0.85,
        "model_version": ml_models["artifacts"]["model"]
    }

@app.post("/api/chat")
async def chat(request: Dict[str, str]):
    topic = request.get("message", "")
    if not topic:
        raise HTTPException(status_code=400, detail="Message is required.")
    
    # Sử dụng safe_agent_query (Safe AI Agent Tooling)
    result = safe_agent_query(topic)
    return result

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
