
import pandas as pd
import joblib
import time
import os
import numpy as np
from typing import Dict, Any, List
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.decomposition import NMF

# Class giả lập mô hình để code chạy được trong lúc chờ file thật
class MockModel:
    def __init__(self):
        # 6 nhãn giống hệt trong yêu cầu
        self.classes_ = ["AI/ML Research", "Market Dynamics", "Supply Chain", "Consumer Behavior", "Digital Transformation", "Risk Management"]
        
    def predict(self, X):
        # Chọn đại 1 nhãn ngẫu nhiên nhưng cố định theo độ dài chuỗi để giống thật
        idx = len(X[0]) % len(self.classes_)
        return [self.classes_[idx]]
        
    def predict_proba(self, X):
        # Sinh xác suất giả lập từ 0.70 đến 0.99
        idx = len(X[0]) % len(self.classes_)
        probs = [0.05] * len(self.classes_)
        probs[idx] = 0.70 + (len(X[0]) % 30) / 100.0
        return [probs]

def load_model_artifacts() -> Dict[str, Any]:
    """
    Khởi tạo mô hình AI để phục vụ Live Inference (Model Compare).
    Khi có model thật, chỉ cần đổi USE_REAL_MODEL = True
    """
    print("Loading live inference model...")
    
    # ĐỔI THÀNH True KHI BẠN NHẬN ĐƯỢC FILE model.joblib
    USE_REAL_MODEL = False
    model_path = "models/model.joblib" # Thư mục chứa file model thật
    
    pipeline = None
    version_name = "SGD_Mock_v1"
    
    if USE_REAL_MODEL:
        try:
            # 1. Đảm bảo thư mục tồn tại
            if not os.path.exists("models"):
                os.makedirs("models")
                
            # 2. Tải model thật
            pipeline = joblib.load(model_path)
            version_name = "SGD_Classifier_Live_v1"
            print(f"Loaded REAL model from {model_path}")
        except FileNotFoundError:
            print(f"ERROR: Không tìm thấy file {model_path}. Chuyển về Mock Model.")
            pipeline = MockModel()
        except Exception as e:
            print(f"ERROR khi load model: {e}")
            pipeline = MockModel()
    else:
        # Chạy Mock Model tạm thời
        pipeline = MockModel()
        print("Using MOCK model (waiting for real model from team).")
    
    return {
        "model": pipeline,
        "timestamp": time.time(),
        "version": version_name
    }

def clean_data(df: pd.DataFrame) -> pd.DataFrame:
    numeric_cols = df.select_dtypes(include=['number']).columns
    df[numeric_cols] = df[numeric_cols].fillna(df[numeric_cols].mean())
    object_cols = df.select_dtypes(include=['object']).columns
    df[object_cols] = df[object_cols].fillna('Unknown')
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


# ====================================================================================
# TOOL ORCHESTRATION & AGENT LOGIC (PHẦN MỚI)
# ====================================================================================

# Dữ liệu bảng Forecasting mô phỏng (trong thực tế sẽ lấy từ Database/Parquet)
FORECAST_DATA = [
  {"domain": "Recommendation", "observed": 95, "predicted": 185, "residual": -90},
  {"domain": "Pricing", "observed": 30, "predicted": 40, "residual": -10},
  {"domain": "Search", "observed": 52, "predicted": 81, "residual": -29},
  {"domain": "Generative AI", "observed": 119, "predicted": 161, "residual": -42},
  {"domain": "Trust & Fraud", "observed": 69, "predicted": 88, "residual": -19},
  {"domain": "Logistics", "observed": 62, "predicted": 92, "residual": -30},
  {"domain": "Immersive", "observed": 8, "predicted": 6, "residual": 2},
  {"domain": "Marketing", "observed": 30, "predicted": 40, "residual": -10}
]

df_forecast = pd.DataFrame(FORECAST_DATA)

# 1. Định nghĩa các Tool An Toàn (Grounded Tools)
def get_forecast_metrics(domain: str = None) -> str:
    """Truy xuất sai số dự báo cho một domain hoặc tổng quát."""
    if domain:
        match = df_forecast[df_forecast['domain'].str.contains(domain, case=False, na=False)]
        if not match.empty:
            obs = match.iloc[0]['observed']
            pred = match.iloc[0]['predicted']
            return f"Nhóm {match.iloc[0]['domain']} có thực tế là {obs}, dự báo là {pred} (sai số {match.iloc[0]['residual']})."
        return f"Không tìm thấy số liệu cho nhóm {domain}."
    
    # Tổng quát
    return f"Tổng quan: Mô hình đang dự báo cao hơn thực tế (Over-forecast) ở hầu hết {len(df_forecast)} nhóm công nghệ. R^2 score cho Jan-Aug 2026 đang là -0.3080."

def explain_model_limitation() -> str:
    """Giải thích nguyên nhân R2 âm."""
    return "Mô hình Damped Trend 3Y đang gặp hiện tượng Temporal Drift. Dữ liệu sau năm 2024 có biến động bất thường so với quá khứ, dẫn đến sai số lớn (SSE > SST)."

# 2. Parser & Router (Giả lập LLM Agent hoặc chạy bằng LLM API thật)
def parse_and_route(question: str) -> Dict[str, Any]:
    """
    Đây là Router thay thế LLM thực. Nó kiểm tra intent của câu hỏi để gọi Tool thích hợp.
    (Trong hệ thống thật, LLM sẽ tự động chọn tool dựa trên prompt description).
    """
    question_lower = question.lower()
    
    # Kịch bản 1: Hỏi về lý do sai số/R2 âm
    if "r2" in question_lower or "r²" in question_lower or "âm" in question_lower or "sai số" in question_lower:
        explanation = explain_model_limitation()
        metrics = get_forecast_metrics()
        
        return {
            "result": f"{explanation} {metrics}",
            "source": "Tool: explain_model_limitation & get_forecast_metrics (forecast_locked_domain_errors.csv)",
            "confidence": 0.98
        }
    
    # Kịch bản 2: Hỏi cụ thể về một Domain (VD: Generative AI, Search...)
    for domain in ["Recommendation", "Generative AI", "Search", "Logistics", "Marketing"]:
        if domain.lower() in question_lower:
            data_result = get_forecast_metrics(domain)
            return {
                "result": data_result,
                "source": f"Tool: get_forecast_metrics (Domain: {domain})",
                "confidence": 0.95
            }
            
    # Kịch bản 3: Fallback Policy
    return {
        "result": "Xin lỗi, câu hỏi này nằm ngoài phạm vi phân tích của công cụ (Out-of-scope). Tôi chỉ được phép truy xuất dữ liệu forecast đã xác thực.",
        "source": "System Guardrail",
        "confidence": 1.0
    }

def safe_agent_query(topic: str) -> Dict[str, Any]:
    """
    AI Chatbot TUYỆT ĐỐI KHÔNG sinh hay thực thi arbitrary Python/SQL. 
    Chỉ được giao tiếp qua Router chứa các Tools định sẵn (whitelist functions)
    để đọc dữ liệu kiểm chứng và trả về kèm trích dẫn nguồn (evidence-grounded).
    """
    # Giao tiếp qua Parser/Router (Orchestration Hub)
    return parse_and_route(topic)

def perform_eda_and_nmf(df: pd.DataFrame, n_topics=6, n_top_words=5) -> Dict[str, Any]:
    """Thực thi EDA và NMF Topic Modeling thật trên tệp CSV"""
    # 1. Tính toán KPI thật
    row_count = len(df)
    unique_units = df.iloc[:, 0].nunique() if len(df.columns) > 0 else row_count
    data_quality = round((1 - df.isnull().sum().sum() / (df.shape[0] * df.shape[1])) * 100, 2)
    
    # 2. Xử lý văn bản (Gộp tất cả cột chữ để phân tích NMF)
    object_cols = df.select_dtypes(include=['object', 'string']).columns
    if len(object_cols) == 0:
        return {"row_count": row_count, "unique_units": unique_units, "data_quality": data_quality, "topics": [], "sample_records": []}
    
    # Gom văn bản
    df['combined_text'] = df[object_cols].astype(str).agg(' '.join, axis=1)
    
    topics = []
    sample_records = []
    
    try:
        # Chạy TF-IDF và NMF thật
        tfidf_vectorizer = TfidfVectorizer(max_df=0.95, min_df=2, stop_words='english', max_features=1000)
        tfidf = tfidf_vectorizer.fit_transform(df['combined_text'])
        
        nmf_model = NMF(n_components=n_topics, random_state=42, init='nndsvda', max_iter=200)
        W = nmf_model.fit_transform(tfidf)
        H = nmf_model.components_
        feature_names = tfidf_vectorizer.get_feature_names_out()
        
        # Tạo label mẫu cho Topic
        topic_names = ["Cluster Alpha", "Cluster Beta", "Cluster Gamma", "Cluster Delta", "Cluster Epsilon", "Cluster Zeta"]
        
        for topic_idx, topic in enumerate(H):
            top_features_ind = topic.argsort()[:-n_top_words - 1:-1]
            top_features = [feature_names[i] for i in top_features_ind]
            topics.append({
                "id": topic_idx + 1,
                "name": topic_names[topic_idx],
                "keywords": top_features,
                "weight": round(float(W[:, topic_idx].mean()), 4)
            })
            
        # Tính W-Score và lấy Top 8 records tiêu biểu nhất
        top_indices = W.max(axis=1).argsort()[-8:][::-1]
        for i, idx in enumerate(top_indices):
            title_val = df[object_cols[0]].iloc[idx]
            title_val = title_val[:50] + "..." if len(title_val) > 50 else title_val
            sample_records.append({
                "id": f"Row-{idx}",
                "title": str(title_val),
                "w_score": round(float(W[idx].max()), 4),
                "category": "Strategic"
            })
    except Exception as e:
        print(f"NMF Error: {e}")
        
    return {
        "row_count": row_count,
        "unique_units": int(unique_units),
        "data_quality": data_quality,
        "topics": topics,
        "sample_records": sample_records
    }