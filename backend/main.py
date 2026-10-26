from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import pandas as pd
import io
from typing import Dict, Any

from utils import clean_data, load_model_artifacts, safe_agent_query, perform_eda_and_nmf
import logging
import numpy as np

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
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
@app.post("/api/upload-eda")
async def upload_eda(file: UploadFile = File(...)):
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Chỉ chấp nhận file CSV.")
    
    try:
        contents = await file.read()
        df = pd.read_csv(io.BytesIO(contents))
        df_cleaned = clean_data(df)
        
        # THỰC THI NMF TOPIC MODELING
        result = perform_eda_and_nmf(df_cleaned)
        
        return {
            "row_count": result["row_count"],
            "columns": [str(c) for c in df_cleaned.columns],
            "missing_values_after_cleaning": int(df_cleaned.isnull().sum().sum()),
            "unique_units": result["unique_units"],
            "data_quality": result["data_quality"],
            "topics": result["topics"],
            "sample_records": result["sample_records"],
            "summary": "EDA & NMF completed.",
        }
    except pd.errors.EmptyDataError:
        raise HTTPException(status_code=400, detail="CSV file is empty.")
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="Đã xảy ra lỗi trong quá trình phân tích dữ liệu.")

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

@app.post("/api/predict")
async def predict(data: Dict[str, Any]):
    if not ml_models.get("artifacts"):
        raise HTTPException(status_code=500, detail="Model is not loaded.")
    
    title = data.get("title", "")
    abstract = data.get("abstract", "")
    text = f"{title} {abstract}".strip()
    
    if not text:
        raise HTTPException(status_code=400, detail="Vui lòng nhập Title hoặc Abstract.")
        
    pipeline = ml_models["artifacts"]["model"]
    
    try:
        # Chạy Inference bằng model thật hoặc giả
        prediction = pipeline.predict([text])[0]
        probs = pipeline.predict_proba([text])[0]
        confidence = float(np.max(probs))
        
        return {
            "prediction": str(prediction),
            "confidence": confidence,
            "model_version": ml_models["artifacts"]["version"]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))