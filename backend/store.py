import os
import json
import pandas as pd
import hashlib
import sqlite3
import joblib
from pathlib import Path
from datetime import datetime, timezone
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
                raise NoData(f"RUNS_DIR not found at {RUNS_DIR}")
            
            runs = [d for d in RUNS_DIR.iterdir() if d.is_dir()]
            if not runs:
                raise NoData("No run folder in the system.")
            
            # Ưu tiên run folder mới nhất không phải demo
            runs.sort(key=lambda d: d.stat().st_mtime, reverse=True)
            selected_run = None
            for r in runs:
                me_path = r / "manifest_extra.json"
                is_demo = False
                if me_path.exists():
                    try:
                        with open(me_path, "r", encoding="utf-8") as f:
                            is_demo = json.load(f).get("is_demo", False)
                    except Exception:
                        pass
                if not is_demo:
                    selected_run = r.name
                    break
            self.run_id = selected_run if selected_run else runs[0].name
            
        self.run_path = RUNS_DIR / self.run_id
        if not self.run_path.exists():
            raise NoData(f"Run folder {self.run_id} does not exist.")
        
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
            raise NoData(f"Missing JSON file: {filename}")
            
        with open(filepath, 'r', encoding='utf-8') as f:
            data = json.load(f)
            
        self._cache[filename] = data
        return data

    def get_csv(self, filename: str, copy: bool = False) -> pd.DataFrame:
        """
        Callers must not mutate the returned DataFrame unless copy=True.
        """
        if filename in self._cache:
            return self._cache[filename].copy() if copy else self._cache[filename]
            
        filepath = self.run_path / filename
        if not filepath.exists():
            raise NoData(f"Missing CSV file: {filename}")
            
        # Đọc tất cả dưới dạng string trước, tránh việc Pandas vô ý chuyển mã ID thành số hay format sai Datetime
        df = pd.read_csv(filepath, dtype=str, keep_default_na=False)
        self._cache[filename] = df
        return df.copy() if copy else df

    def get_sqlite_conn(self) -> sqlite3.Connection:
        db_path = self.run_path / "patents.sqlite"
        if not db_path.exists():
            raise NoData("DB patents.sqlite not found. Please run build_artifacts.py.")
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def get_joblib(self, filename: str) -> Any:
        filepath = self.run_path / filename
        if not filepath.exists():
            raise NoData(f"Missing Joblib file: {filename}")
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
            generated_at=datetime.now(timezone.utc).isoformat()
        )

def build_country_profile(store: RunStore, iso2: str) -> dict:
    iso2 = iso2.upper()
    try:
        df = store.get_csv("agg_country_year_tech_label.csv")
    except NoData:
        df = pd.DataFrame(columns=['country', 'technologies', 'n', 'publication_year', 'predicted_R_label'])
        
    c_df = df[df['country'] == iso2].copy()
    if c_df.empty:
        c_df = pd.DataFrame(columns=['country', 'technologies', 'n', 'publication_year', 'predicted_R_label'])
        
    c_df['n'] = pd.to_numeric(c_df['n'], errors='coerce').fillna(0)
    all_tech = c_df[c_df['technologies'] == 'ALL']
    total_units = int(all_tech['n'].sum())
    
    if total_units == 0:
        return {
            "iso2": iso2,
            "overview": {
                "total_units": 0, "share_of_global": 0.0,
                "years_observed": 0, "first_year": None, "last_year": None,
                "data_completeness": 0.0
            },
            "yearly_history": [],
            "technology_mix": [],
            "technology_mix_notice": "No data available for this country.",
            "top_sources": [],
            "quality_warnings": [],
            "representative_patents": [],
            "forecast_available": False,
            "forecast_notice": "No national level forecast available.",
            "country_roadmap_available": False,
            "roadmap": [],
            "roadmap_notice": "No roadmap available due to insufficient data.",
            "roadmap_formula": ""
        }
        
    global_all = df[df['technologies'] == 'ALL'].copy()
        
    global_all['n'] = pd.to_numeric(global_all['n'], errors='coerce').fillna(0)
    global_total = int(global_all['n'].sum())
    share = float(total_units / global_total) if global_total > 0 else 0.0
    
    history = all_tech.groupby('publication_year')['n'].sum().reset_index().to_dict(orient="records")
    
    tech_df = c_df[c_df['technologies'] != 'ALL'].groupby('technologies')['n'].sum().reset_index()
    tech_mix = []
    for _, row in tech_df.iterrows():
        tech_mix.append({
            "technology": str(row['technologies']),
            "count": int(row['n']),
            "share": float(row['n'] / total_units) if total_units > 0 else 0.0
        })
    tech_mix = sorted(tech_mix, key=lambda x: x['count'], reverse=True)
    
    roadmap_items = []
    from config import MIN_UNITS_FOR_COUNTRY_ROADMAP
    if total_units >= MIN_UNITS_FOR_COUNTRY_ROADMAP:
        r2_df = c_df[(c_df['predicted_R_label'] == 'R2') & (c_df['technologies'] != 'ALL')]
        r2_tech_year = r2_df.groupby(['technologies', 'publication_year'])['n'].sum().reset_index()
        metrics = []
        for t in r2_tech_year['technologies'].unique():
            t_df = r2_tech_year[r2_tech_year['technologies'] == t]
            v25 = int(t_df[t_df['publication_year'] == '2025']['n'].sum()) if '2025' in t_df['publication_year'].values else 0
            v22 = int(t_df[t_df['publication_year'] == '2022']['n'].sum()) if '2022' in t_df['publication_year'].values else 0
            ratio = float(v25 / v22) if v22 > 0 else float(v25)
            metrics.append({'technology': t, 'vol_25': v25, 'ratio': ratio})
            
        if metrics:
            m_df = pd.DataFrame(metrics)
            m_df['pct_25'] = m_df['vol_25'].rank(pct=True)
            m_df['pct_ratio'] = m_df['ratio'].rank(pct=True)
            m_df['score'] = 0.6 * m_df['pct_25'] + 0.4 * m_df['pct_ratio']
            m_df = m_df.sort_values('score', ascending=False)
            
            for idx, row in m_df.iterrows():
                rank = len(roadmap_items)
                phase = "2027 validate" if rank < 3 else ("2028 pilot" if rank < 6 else "2029-2030 monitor")
                roadmap_items.append({
                    "technology": row['technology'], "priority_score": round(row['score'], 4),
                    "patents_2025": int(row['vol_25']), "ratio_2025_to_2022": round(row['ratio'], 4),
                    "roadmap_phase": phase, "source": "Local"
                })
        c_avail = True
    else:
        try:
            g_df = store.get_csv("technology_roadmap_2027_2030.csv")
            for _, row in g_df.iterrows():
                roadmap_items.append(row.to_dict())
        except NoData:
            pass
        c_avail = False
        
    reps = []
    try:
        conn = store.get_sqlite_conn()
        try:
            c = conn.cursor()
            c.execute("SELECT record_id, canonical_unit_id, title, publication_year, predicted_R_label, patent_lookup_url FROM patents WHERE country = ? AND predicted_R_label = 'R2' LIMIT 3", (iso2,))
            for r in c.fetchall():
                reps.append(dict(r))
        finally:
            conn.close()
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning(f"Lỗi khi lấy representative patents cho {iso2}: {e}")
        
    units_df = store.get_csv("patent_unique_units.csv")
    c_units = units_df[units_df['country'] == iso2]
    data_completeness = 0.0
    top_sources = []
    quality_warnings = []
    
    if not c_units.empty:
        valid_mask = (c_units.get('title', pd.Series(dtype=str)) != "") & \
                     (c_units.get('abstract', pd.Series(dtype=str)) != "") & \
                     (c_units.get('publication_date', pd.Series(dtype=str)) != "")
        data_completeness = float(valid_mask.sum() / len(c_units))
        
        src_counts = c_units.groupby('source_systems').size().reset_index(name='n')
        top_sources = src_counts.sort_values('n', ascending=False).to_dict(orient="records")
        
        if 'temporal_qc_flags' in c_units.columns:
            flags = c_units[c_units['temporal_qc_flags'].astype(str) != ""]["temporal_qc_flags"].astype(str)
            if not flags.empty:
                flag_counts = flags.value_counts().reset_index()
                flag_counts.columns = ['flag', 'count']
                quality_warnings = [f"{row['flag']} ({row['count']})" for _, row in flag_counts.iterrows()]
                
    years_observed = len(history)
    first_year = min([int(h['publication_year']) for h in history]) if history else None
    last_year = max([int(h['publication_year']) for h in history]) if history else None
    
    return {
        "iso2": iso2,
        "overview": {
            "total_units": total_units, "share_of_global": share,
            "years_observed": years_observed, "first_year": first_year, "last_year": last_year,
            "data_completeness": data_completeness
        },
        "yearly_history": history,
        "technology_mix": tech_mix,
        "technology_mix_notice": "Technology groups may overlap.",
        "top_sources": top_sources,
        "quality_warnings": quality_warnings,
        "representative_patents": reps,
        "forecast_available": False,
        "forecast_notice": "No national level backtest available.",
        "country_roadmap_available": c_avail,
        "roadmap": roadmap_items,
        "roadmap_notice": "Roadmap is suggested by the model, not an official national strategy.",
        "roadmap_formula": "Priority Score = 0.6 * percentile(patents_2025) + 0.4 * percentile(ratio_2025_to_2022)"
    }