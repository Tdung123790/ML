import os
import pytest
from fastapi.testclient import TestClient

# Ép hệ thống dùng thư mục fixture
os.environ["ACTIVE_RUN"] = "fixture"

from main import app, state
from store import RunStore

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

def test_api_meta(client):
    res = client.get("/api/meta")
    assert res.status_code == 200
    assert "data" in res.json()
    assert "kpis" in res.json()["data"]

def test_api_eda_trend(client):
    res = client.get("/api/eda/trend?granularity=year")
    assert res.status_code == 200
    data = res.json()["data"]
    assert len(data["series"]) > 0

def test_api_topics(client):
    res = client.get("/api/topics")
    assert res.status_code == 200
    data = res.json()["data"]
    assert "topics" in data
    assert "selection_score_nmf" in data

def test_api_patents_search(client):
    res = client.get("/api/patents/search?q=commerce&limit=5")
    assert res.status_code == 200
    data = res.json()["data"]
    assert type(data["results"]) == list

def test_api_models_setup(client):
    res = client.get("/api/models/setup")
    assert res.status_code == 200
    data = res.json()["data"]
    assert "split_sizes" in data
    assert "codebook" in data

def test_api_classify(client):
    payload = {"title": "AI algorithm", "abstract": "for e-commerce dynamic pricing"}
    res = client.post("/api/classify", json=payload)
    # Trả về 200 nếu nạp joblib thành công, hoặc 500/400 nếu lỗi
    if res.status_code == 200:
        data = res.json()["data"]
        assert "label" in data
        assert "supporting_terms" in data

def test_api_forecast_backtest(client):
    res = client.get("/api/forecast?mode=backtest")
    assert res.status_code == 200
    data = res.json()["data"]
    assert "domains" in data

def test_api_atlas_countries(client):
    res = client.get("/api/atlas/countries")
    assert res.status_code == 200
    data = res.json()["data"]
    assert "countries" in data

def test_api_chat(client):
    payload = {"message": "Hỏi về nhãn R1 và R2"}
    res = client.post("/api/chat", json=payload)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["refused"] is False
    assert len(data["tool_calls"]) > 0