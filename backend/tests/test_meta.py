import os
import pytest
import shutil
import pandas as pd
from pathlib import Path
from fastapi.testclient import TestClient

# Ép hệ thống dùng thư mục fixture
os.environ["ACTIVE_RUN"] = "fixture"

from main import app, state
from store import RunStore
from invariants import check_invariants
from config import RUNS_DIR

# Safeguard: gán trước store trong trường hợp lifespan chưa kích hoạt
if state.store is None:
    try:
        state.store = RunStore("fixture")
    except Exception:
        pass

@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c

def test_api_meta_envelope(client):
    response = client.get("/api/meta")
    assert response.status_code == 200
    payload = response.json()
    
    # Kiểm tra envelope đúng chuẩn SPEC
    assert "run" in payload
    assert "data" in payload
    
    run_info = payload["run"]
    assert run_info["is_demo"] is True
    assert run_info["run_id"] == "fixture"
    
    data_info = payload["data"]
    assert "kpis" in data_info
    assert "warnings" in data_info
    
    kpis = data_info["kpis"]
    assert kpis["raw_records"] == 303
    assert kpis["unique_units"] == 303
    
    warnings = data_info["warnings"]
    assert any("is_demo" in w for w in warnings)

def test_invariants_pass_clean_fixture():
    store = RunStore("fixture")
    failures = check_invariants(store)
    # Fixture nguyên bản (sạch) phải pass toàn bộ bài kiểm tra khoa học
    assert len(failures) == 0, f"Expected 0 failures, got: {failures}"

def test_invariants_fail_corrupted_fixture():
    clean_dir = RUNS_DIR / "fixture"
    corrupt_dir = RUNS_DIR / "fixture_corrupt"
    
    if corrupt_dir.exists():
        shutil.rmtree(corrupt_dir)
        
    shutil.copytree(clean_dir, corrupt_dir)
    
    try:
        # Tấn công dữ liệu: Sửa giá trị TP của R0 thành 999 để phá vỡ tính toán Accuracy & F1
        matrix_path = corrupt_dir / "classifier_locked_confusion_matrix.csv"
        df = pd.read_csv(matrix_path)
        df.loc[0, 'pred_R0'] = 999 
        df.to_csv(matrix_path, index=False)
        
        store = RunStore("fixture_corrupt")
        failures = check_invariants(store)
        
        # Invariants phải phát hiện được sự bất đồng nhất
        assert len(failures) > 0
        codes = [f["code"] for f in failures]
        assert "CLASSIFIER_N_MISMATCH" in codes or "CLASSIFIER_ACC_MISMATCH" in codes
    finally:
        if corrupt_dir.exists():
            shutil.rmtree(corrupt_dir)