import os
import pytest
from fastapi.testclient import TestClient

# Thiết lập môi trường để dùng thư mục fixture
os.environ["ACTIVE_RUN"] = "fixture"

from main import app, state
from store import RunStore
from chat_tools import verify_numeric_grounding

if state.store is None:
    try:
        state.store = RunStore("fixture")
        if state.classifier is None:
            state.classifier = state.store.get_joblib("selected_classifier.joblib")
    except Exception:
        pass

@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c

# ==========================================
# TEST ATLAS ENDPOINTS
# ==========================================

def test_atlas_countries(client):
    res = client.get("/api/atlas/countries")
    assert res.status_code == 200
    data = res.json()["data"]
    assert "countries" in data
    assert "unmapped" in data
    assert data["unmapped"]["count"] >= 18 # EP (15) + WO (3)
    assert any(c["country"] == "US" for c in data["countries"])
    assert any(c["country"] == "JP" for c in data["countries"])

def test_atlas_country_us_has_roadmap(client):
    # US có 215 units (>= 200), phải có country_roadmap
    res = client.get("/api/atlas/country/US")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["iso2"] == "US"
    assert data["country_roadmap_available"] is True
    assert len(data["roadmap"]) > 0

def test_atlas_country_jp_fallback_roadmap(client):
    # JP có 45 units (< 200), phải fallback về global roadmap
    res = client.get("/api/atlas/country/JP")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["iso2"] == "JP"
    assert data["country_roadmap_available"] is False
    assert len(data["roadmap"]) > 0 # Vẫn trả về roadmap toàn cầu

def test_atlas_compare(client):
    res = client.get("/api/atlas/compare?iso=US,JP,CN")
    assert res.status_code == 200
    data = res.json()["data"]
    assert "US" in data["countries"]
    assert "JP" in data["countries"]
    assert "CN" in data["countries"]
    assert data["countries"]["US"]["total_count"] == 215

# ==========================================
# TEST CHAT AGENT (DETERMINISTIC ROUTER)
# ==========================================

def test_chat_negative_r2(client):
    payload = {"message": "Vì sao R² dự báo AI-Commerce Jan-Aug 2026 lại âm?"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "explain_negative_r2"
    assert "SSE lớn hơn SST" in data["answer"]

def test_chat_codebook(client):
    payload = {"message": "Phân biệt nhãn R1 và R2 dựa trên codebook"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "get_codebook"
    assert "R1" in data["answer"] and "R2" in data["answer"]

def test_chat_models(client):
    payload = {"message": "So sánh SGD Logistic và Linear SVM trên tập validation"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "compare_models"
    assert "SGD Logistic" in data["answer"]

def test_chat_jp_groups(client):
    payload = {"message": "Nhóm sáng chế nổi bật tại Nhật Bản trong dữ liệu là gì?"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "get_country_profile"
    assert "Nhật Bản (JP)" in data["answer"]

def test_chat_us_roadmap(client):
    payload = {"message": "Roadmap đề xuất 2027-2030 của Hoa Kỳ dựa trên chứng cứ nào?"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "get_roadmap"
    assert "Priority Score" in data["answer"]

def test_chat_out_of_scope(client):
    payload = {"message": "Dự báo thời tiết và doanh thu cổ phiếu ngày mai?"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is True
    assert len(data["tool_calls"]) == 0

# ==========================================
# TEST NUMERIC POST-CHECK (LLM HALLUCINATION)
# ==========================================

def test_numeric_grounding():
    # Giả lập công cụ trả về số liệu chính xác
    tool_results = [{"data": {"test_accuracy": 0.85, "n": 303}}]
    
    # 1. Câu trả lời sử dụng số liệu có thật -> Hợp lệ
    valid_answer = "Độ chính xác là 0.85 trên tổng số 303 mẫu của năm 2026."
    assert verify_numeric_grounding(valid_answer, tool_results, "Query có chữ 2026") is True
    
    # 2. Câu trả lời bịa đặt số liệu (99%, 1000 mẫu) -> Bị chặn
    hallucinated_answer = "Mô hình đạt độ chính xác 0.99 trên 1000 mẫu."
    assert verify_numeric_grounding(hallucinated_answer, tool_results, "") is False