import pandas as pd
import joblib
import time
from typing import Dict, Any

def clean_data(df: pd.DataFrame) -> pd.DataFrame:
    """
    Dữ liệu người dùng upload lên qua frontend bắt buộc phải đi qua hàm làm sạch (data cleaning)
    trước khi chạy EDA hoặc inference.
    """
    # 1. Xử lý giá trị null
    # Điền giá trị trung bình cho cột số, 'Unknown' cho cột object
    numeric_cols = df.select_dtypes(include=['number']).columns
    df[numeric_cols] = df[numeric_cols].fillna(df[numeric_cols].mean())
    
    object_cols = df.select_dtypes(include=['object']).columns
    df[object_cols] = df[object_cols].fillna('Unknown')
    
    # 2. Chuẩn hóa text: lowercase và strip khoảng trắng
    for col in object_cols:
        df[col] = df[col].astype(str).str.lower().str.strip()
        
    return df

def load_model_artifacts() -> Dict[str, Any]:
    """
    Backend ML Inference: Load model artifact (.joblib) và vectorizer một lần duy nhất lúc startup.
    Mô phỏng việc load file .joblib.
    """
    print("Loading ML artifacts...")
    # Mô phỏng artifact
    artifacts = {
        "model": "SimulatedModel_v1",
        "vectorizer": "SimulatedVectorizer_v1",
        "timestamp": time.time()
    }
    return artifacts

# Khai báo cấu hình whitelist và từ khóa cho Chatbot Router
WHITELIST_DATA: Dict[str, Dict[str, Any]] = {
    "forecast": {
        "result": "Dự báo tăng trưởng 15% trong quý tới dựa trên dữ liệu lịch sử.",
        "source": "BigQuery: sales_forecast_2024",
        "confidence": 0.89,
    },
    "inventory": {
        "result": "Mức tồn kho hiện tại ổn định, đủ cho 45 ngày vận hành.",
        "source": "BigQuery: inventory_status_realtime",
        "confidence": 0.95,
    },
}

FALLBACK: Dict[str, Any] = {
    "result": "Xin lỗi, tôi chỉ có thể trả lời các câu hỏi về dự báo (forecast) hoặc tồn kho (inventory).",
    "source": "System Policy",
    "confidence": 1.0,
}

KEYWORDS = {
    "forecast": ("forecast", "dự báo"),
    "inventory": ("inventory", "tồn kho"),
}

def safe_agent_query(topic: str) -> Dict[str, Any]:
    """
    AI Chatbot TUYỆT ĐỐI KHÔNG sinh hay thực thi arbitrary Python/SQL. 
    Chỉ được giao tiếp qua Router chứa các Tools định sẵn (whitelist functions)
    để đọc dữ liệu kiểm chứng và trả về kèm trích dẫn nguồn (evidence-grounded).
    """
    text = topic.lower()
    for key, words in KEYWORDS.items():
        if any(w in text for w in words):
            return WHITELIST_DATA[key]
    return FALLBACK