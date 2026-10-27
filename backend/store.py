import os
import json
import pandas as pd
import hashlib
import sqlite3
import joblib
from pathlib import Path
from datetime import datetime
from typing import Dict, Any, Optional

from config import RUNS_DIR, ACTIVE_RUN
from schemas import RunInfo

class NoData(Exception):
    """Lỗi tiêu chuẩn khi thiếu folder hoặc file dữ liệu, thay vì trả về mock data."""
    pass

class RunStore:
    def __init__(self, run_id: Optional[str] = None):
        if run_id:
            self.run_id = run_id
        elif ACTIVE_RUN:
            self.run_id = ACTIVE_RUN
        else:
            if not RUNS_DIR.exists():
                raise NoData(f"Không tìm thấy thư mục RUNS_DIR tại {RUNS_DIR}")
            
            runs = [d for d in RUNS_DIR.iterdir() if d.is_dir()]
            if not runs:
                raise NoData("Không có run folder nào trong hệ thống.")
            
            # Ưu tiên run folder mới nhất
            runs.sort(key=lambda d: d.stat().st_mtime, reverse=True)
            self.run_id = runs[0].name
            
        self.run_path = RUNS_DIR / self.run_id
        if not self.run_path.exists():
            raise NoData(f"Run folder {self.run_id} không tồn tại.")
        
        self._cache: Dict[str, Any] = {}
        
        # Load luôn manifest để phục vụ hàm dựng block run
        self._manifest = self.get_json("run_manifest.json")
        try:
            self._manifest_extra = self.get_json("manifest_extra.json")
        except NoData:
            self._manifest_extra = {}

    def get_json(self, filename: str) -> Dict[str, Any]:
        if filename in self._cache:
            return self._cache[filename]
        
        filepath = self.run_path / filename
        if not filepath.exists():
            raise NoData(f"Thiếu file JSON: {filename}")
            
        with open(filepath, 'r', encoding='utf-8') as f:
            data = json.load(f)
            
        self._cache[filename] = data
        return data

    def get_csv(self, filename: str) -> pd.DataFrame:
        if filename in self._cache:
            return self._cache[filename].copy()
            
        filepath = self.run_path / filename
        if not filepath.exists():
            raise NoData(f"Thiếu file CSV: {filename}")
            
        # Đọc tất cả dưới dạng string trước, tránh việc Pandas vô ý chuyển mã ID thành số hay format sai Datetime
        df = pd.read_csv(filepath, dtype=str, keep_default_na=False)
        self._cache[filename] = df
        return df.copy()

    def get_sqlite_conn(self) -> sqlite3.Connection:
        db_path = self.run_path / "patents.sqlite"
        if not db_path.exists():
            raise NoData("Không tìm thấy DB patents.sqlite. Hãy chạy build_artifacts.py.")
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def get_joblib(self, filename: str) -> Any:
        filepath = self.run_path / filename
        if not filepath.exists():
            raise NoData(f"Thiếu file Joblib: {filename}")
        return joblib.load(filepath)

    def get_run_info(self, evaluated_period: str = "All", sample_size: int = 0) -> RunInfo:
        sources = self._manifest.get("source_sha256", {})
        wipo = sources.get("WIPO", "")
        uspto = sources.get("USPTO", "")
        bq = sources.get("BIGQUERY", "")
        combined_hash_input = (wipo + uspto + bq).encode('utf-8')
        data_version = hashlib.sha256(combined_hash_input).hexdigest()[:12] if combined_hash_input else "unknown"

        c_test = self._manifest.get("classifier_test", {})
        clf = c_test.get("selected_classifier", "unknown")
        config = c_test.get("selected_configuration", "unknown")
        model_version = f"{clf} / {config}"

        dataset_id = self._manifest.get("dataset_id", "patent_unique_units")
        label_status = self._manifest.get("coder_metrics", {}).get("label_status", "UNKNOWN")
        is_demo = self._manifest_extra.get("is_demo", False)

        return RunInfo(
            run_id=self.run_id,
            dataset_id=dataset_id,
            data_version=data_version,
            model_version=model_version,
            evaluated_period=evaluated_period,
            sample_size=sample_size,
            is_demo=is_demo,
            label_status=label_status,
            generated_at=datetime.utcnow().isoformat() + "Z"
        )