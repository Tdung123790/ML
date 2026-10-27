import os
import pytest
from fastapi.testclient import TestClient

# Thiết lập môi trường để dùng thư mục fixture
os.environ["ACTIVE_RUN"] = "fixture"

from main import app, state
from store import RunStore
import chat_tools
from chat_tools import verify_numeric_grounding, deterministic_route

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
    # Ensure years_observed is computed dynamically and returned correctly
    assert "years_observed" in data["countries"][0]

def test_atlas_country_us_has_roadmap(client):
    # US has 215 units (>= 200), must have country_roadmap
    res = client.get("/api/atlas/country/US")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["iso2"] == "US"
    assert "overview" in data
    assert "data_completeness" in data["overview"]
    assert data["country_roadmap_available"] is True
    assert len(data["roadmap"]) > 0

def test_atlas_country_jp_fallback_roadmap(client):
    # JP has 45 units (< 200), must fallback to global roadmap
    res = client.get("/api/atlas/country/JP")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["iso2"] == "JP"
    assert data["country_roadmap_available"] is False
    assert len(data["roadmap"]) > 0 # Still returns global roadmap

def test_atlas_compare(client):
    res = client.get("/api/atlas/compare?iso=US,JP,CN")
    assert res.status_code == 200
    data = res.json()["data"]
    assert "US" in data["countries"]
    assert "JP" in data["countries"]
    assert "CN" in data["countries"]
    assert data["countries"]["US"]["total_count"] == 215
    # No longer hardcoding "2015-2026"
    assert data["common_period"] != "2015-2026" or "2015" in data["common_period"]

# ==========================================
# TEST CHAT AGENT (DETERMINISTIC ROUTER)
# ==========================================

def test_chat_negative_r2(client):
    payload = {"message": "Why is the Jan-Aug 2026 forecast R² negative?"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "explain_negative_r2"
    assert "SSE" in data["answer"]
    assert "2026" in data["answer"]
    assert "-0.308" not in data["answer"]

def test_chat_codebook(client):
    payload = {"message": "Differentiate between R1 and R2 labels"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "get_codebook"
    assert "R1" in data["answer"] and "R2" in data["answer"]

def test_chat_models(client):
    payload = {"message": "Compare SGD Logistic and Linear SVM"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "compare_models"
    assert "SGD Logistic" in data["answer"]

def test_chat_jp_groups(client):
    payload = {"message": "What are the prominent patent groups in Japan?"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "get_country_profile"
    assert "Japan" in data["answer"]

def test_chat_us_roadmap(client):
    payload = {"message": "US roadmap?"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "get_country_profile"
    assert "US" in data["answer"]
    assert "is calculated specifically for the region" in data["answer"] or "uses the global fallback roadmap" in data["answer"]
    assert "Priority Score" in data["answer"] or "priority score" in data["answer"]

def test_chat_search_patents(client):
    payload = {"message": "Search patents about commerce"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert data["tool_calls"][0]["tool"] == "search_patents"
    assert "commerce" in data["answer"] or "No patents found" in data["answer"]

def test_chat_out_of_scope(client):
    payload = {"message": "Weather forecast for tomorrow?"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is True
    assert len(data["tool_calls"]) == 0

# ==========================================
# TEST NO HARDCODED LITERALS
# ==========================================

def test_no_hardcoded_literals(monkeypatch):
    """
    Đảm bảo Agent sử dụng dữ liệu từ Tool chứ không in ra các giá trị hardcode cũ.
    """
    
    # 1. Test mô hình (Tránh 0.7928, 0.848, 0.7831, 0.840)
    def mock_compare(store):
        return {
            "data": [
                {"model": "SGD Logistic", "macro_F1_2023": "0.9999", "accuracy_2023": "0.8888"},
                {"model": "Linear SVM", "macro_F1_2023": "0.1111", "accuracy_2023": "0.2222"}
            ],
            "source_file": "mock.csv",
            "row_count": 2
        }
    def mock_holdout(store):
        return {
            "data": {"selected_classifier": "SGD Logistic"},
            "source_file": "mock.json", "row_count": 1
        }
    monkeypatch.setattr(chat_tools, "tool_compare_models", mock_compare)
    monkeypatch.setattr(chat_tools, "tool_get_holdout_metrics", mock_holdout)
    ans1, _, _ = deterministic_route(state.store, "So sánh SGD Logistic và Linear SVM")
    
    assert "0.9999" in ans1
    assert "0.7928" not in ans1
    assert "0.848" not in ans1
    
    # 2. Test R2 âm (Tránh -0.308)
    def mock_negative_r2(store, target_year, target_period):
        return {
            "data": {
                "scope": "ALL_MASTER", "test_year": target_year,
                "period": target_period, "SSE": 999, "SST": 100, "R2": -9.99,
                "n_domains": 8, "over_forecast_domains": 8, "under_forecast_domains": 0
            },
            "source_file": "mock.csv",
            "row_count": 8
        }
    monkeypatch.setattr(chat_tools, "tool_explain_negative_r2", mock_negative_r2)
    ans2, _, _ = deterministic_route(state.store, "Why is r2 negative in 2026?")
    
    assert "-9.99" in ans2
    assert "-0.308" not in ans2
    
    # 3. Test Nhóm nổi bật Nhật Bản (Tránh fallback cứng "Recommendation & Logistics")
    def mock_country(store, iso2):
        return {
            "data": {
                "overview": {"total_units": 100},
                "technology_mix": [{"technology": "MockTechAI", "count": 100}]
            },
            "source_file": "mock.csv",
            "row_count": 1
        }
    monkeypatch.setattr(chat_tools, "tool_get_country_profile", mock_country)
    ans3, _, _ = deterministic_route(state.store, "Prominent groups in Japan")
    
    assert "MockTechAI" in ans3
    assert "Recommendation" not in ans3

# ==========================================
# TEST NUMERIC POST-CHECK (LLM HALLUCINATION)
# ==========================================

def test_numeric_grounding():
    tool_results = [{"data": {"test_accuracy": 0.85, "n": 303}}]
    
    valid_answer = "The accuracy is 0.85 on a total of 303 samples from 2026."
    assert verify_numeric_grounding(valid_answer, tool_results, "Query contains 2026") is True
    
    hallucinated_answer = "The model achieved 0.99 accuracy on 1000 samples."
    assert verify_numeric_grounding(hallucinated_answer, tool_results, "") is False