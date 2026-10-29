import logging
import pandas as pd
from sklearn.metrics import accuracy_score, f1_score
from typing import Any
import re
import time
import json
import io
from datetime import datetime, timezone
from fastapi import UploadFile, File, HTTPException
from fastapi.responses import StreamingResponse
from config import DATA_DIR, MAX_UPLOAD_MB
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from config import ALLOWED_ORIGINS, MIN_UNITS_FOR_COUNTRY_ROADMAP
from store import RunStore, NoData
from schemas import (
    ErrorEnvelope, ErrorDetail, MetaResponse, MetaData, KPIs, CoverageInfo,
    CompletenessInfo, RunInfo, EDATrendResponse, EDATrendPoint, EDATrendData,
    EDAHeatmapResponse, EDAHeatmapPoint, EDAHeatmapData, EDASourcesResponse,
    EDASourcePoint, EDASourcesData, EDACountriesResponse, EDACountryPoint,
    EDACountriesData, EDAQualityResponse, EDAQualityData, TopicsResponse,
    TopicResult, TopicsData, TopicExamplesResponse, TopicExample, TopicExamplesData,
    PatentSearchResponse, PatentSearchItem, PatentSearchData, PatentDetailResponse,
    PatentDetailData, ModelsSetupResponse, ModelsSetupData, ModelsLeaderboardResponse,
    ModelsLeaderboardData, ModelsTuningResponse, ModelsTuningData, ClassifyResponse,
    ClassifyRequest, ClassifyResultData, ClassifyFlagResponse, ClassifyFlagRequest,
    ClassifyFlagResultData, ForecastResponse, ForecastScenario, ForecastFutureData,
    ForecastTableResponse, ForecastTableData, ForecastMetricsResponse,
    ForecastMetricsData, UploadPreviewResponse, UploadPreviewData, UploadAnalyzeResponse,
    UploadAnalyzeData, AtlasCountriesResponse, AtlasCountryItem, AtlasUnmappedData,
    AtlasCountriesData, AtlasCountryProfileResponse, AtlasCountryProfileData,
    AtlasCompareResponse, AtlasCompareCountryData, AtlasCompareData, ChatResponse,
    ChatRequest, ChatData, ToolCallRecord, TechMixItem
)
from invariants import check_invariants

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class AppState:
    store: RunStore = None
    classifier: Any = None

state = AppState()

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing RunStore and loading cache...")
    state.store = RunStore()
    logger.info(f"Using ACTIVE RUN: {state.store.run_id}")
    
    try:
        state.classifier = state.store.get_joblib("selected_classifier.joblib")
        logger.info("Loaded selected_classifier into memory.")
    except Exception as e:
        logger.warning(f"Could not load selected_classifier: {e}")
        state.classifier = None
        
    yield
    logger.info("Shutting down application...")
    state.store = None
    state.classifier = None

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(NoData)
async def nodata_exception_handler(request: Request, exc: NoData):
    logger.warning(f"NoData: {str(exc)}")
    return JSONResponse(
        status_code=404,
        content=ErrorEnvelope(
            error=ErrorDetail(code="NOT_FOUND", message="Requested data not found.")
        ).model_dump()
    )

@app.exception_handler(ValueError)
async def value_error_handler(request: Request, exc: ValueError):
    logger.warning(f"ValueError: {str(exc)}")
    return JSONResponse(
        status_code=400,
        content=ErrorEnvelope(
            error=ErrorDetail(code="BAD_INPUT", message=str(exc))
        ).model_dump()
    )

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unexpected system error: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content=ErrorEnvelope(
            error=ErrorDetail(code="INTERNAL", message="An internal system error occurred. Please try again later.")
        ).model_dump()
    )

@app.get("/api/meta", response_model=MetaResponse)
def get_meta():
    store = state.store
    if "meta_response" in store._cache:
        return store._cache["meta_response"]
        
    manifest = store.get_json("run_manifest.json")
    try:
        manifest_extra = store.get_json("manifest_extra.json")
    except NoData:
        manifest_extra = {}
    models_df = store.get_csv("round1_5_classifier_models.csv")
    units = store.get_csv("patent_unique_units.csv")
    
    raw_records = int(manifest.get("n_source_master_rows", 0))
    unique_units = int(manifest.get("n_unique_units", 0))
    models_compared = len(models_df)
    completeness_share = float(manifest_extra.get("completeness_share", 0.0))
    
    if 'publication_date' in units.columns:
        dates = pd.to_datetime(units['publication_date'], errors='coerce')
        first_date = dates.min().strftime('%Y-%m-%d') if not dates.empty and not pd.isna(dates.min()) else ""
        last_date = dates.max().strftime('%Y-%m-%d') if not dates.empty and not pd.isna(dates.max()) else ""
        years = pd.to_datetime(units['publication_date'], errors='coerce').dt.year
        partial_year = int(years.max()) if not years.empty and not pd.isna(years.max()) else None
    else:
        first_date, last_date, partial_year = "", "", None
        
    run_info = store.get_run_info(evaluated_period=f"{first_date} to {last_date}", sample_size=unique_units)
    
    import math
    def clean_floats(obj):
        if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
            return None
        if isinstance(obj, dict):
            return {k: clean_floats(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [clean_floats(v) for v in obj]
        return obj

    warnings = []
    if not manifest_extra:
        warnings.append({"code": "MISSING_ARTIFACTS", "severity": "warning", "message": "Missing manifest_extra.json. Please run build_artifacts.py script."})

    if run_info.is_demo:
        warnings.append({"code": "IS_DEMO", "severity": "warning", "message": "Demo data."})
        
    coder_metrics = clean_floats(manifest.get("coder_metrics", {}))
    label_status = coder_metrics.get("label_status")
    if label_status:
        warnings.append({"code": "LABEL_STATUS", "severity": "warning", "message": f"Label Status: {label_status}"})
        
    scope_warning = manifest.get("scope_warning")
    if scope_warning:
        warnings.append({"code": "SCOPE_WARNING", "severity": "info", "message": f"Scope: {scope_warning}"})
        
    if "invariants_failures" not in store._cache:
        store._cache["invariants_failures"] = check_invariants(store)
    failures = store._cache["invariants_failures"]
    
    for f in failures:
        warnings.append({"code": "CLASSIFIER_INVARIANT", "severity": "error", "message": f"Integrity error ({f['code']}): {f['message']} - Expected: {f['expected']}, Observed: {f['observed']}"})
        
    resp = MetaResponse(
        run=run_info,
        data=MetaData(
            kpis=KPIs(
                raw_records=raw_records,
                unique_units=unique_units,
                models_compared=models_compared,
                coverage=CoverageInfo(
                    first_date=first_date,
                    last_date=last_date,
                    partial_year=partial_year
                ),
                completeness=CompletenessInfo(
                    title_abstract_date_non_empty_share=completeness_share,
                    rule="Share of records with non-empty title, abstract, and publication date"
                )
            ),
            warnings=warnings
        )
    )
    store._cache["meta_response"] = resp
    return resp

@app.get("/api/eda/trend", response_model=EDATrendResponse)
def get_eda_trend(granularity: str = "year", country: str = None, technology: str = None):
    store = state.store
    series = []
    source_file = "eda_unique_by_year.csv"
    
    if granularity == "month":
        df = store.get_csv("eda_monthly_counts.csv")
        source_file = "eda_monthly_counts.csv"
        max_year = df['year'].astype(int).max() if not df.empty else None
        for _, row in df.iterrows():
            y = str(row['year'])
            m = int(row['month'])
            is_p = (int(row['year']) == max_year) if max_year else False
            series.append(EDATrendPoint(time=f"{y}-{m:02d}", count=int(row['n_units']), is_partial=is_p))
    else:
        unique_df = store.get_csv("eda_unique_by_year.csv")
        max_year = unique_df['publication_year'].astype(int).max() if not unique_df.empty else None

        if country or technology:
            df = store.get_csv("full_patent_ml_predictions.csv")
            source_file = "full_patent_ml_predictions.csv"
            if country:
                df = df[df['country'] == country]
            if technology:
                df = df[df['technologies'].fillna("").str.contains(technology, regex=False)]
            counts = df.groupby('publication_year').size()
            for y, c in counts.items():
                is_p = (int(y) == max_year) if max_year else False
                series.append(EDATrendPoint(time=str(y), count=int(c), is_partial=is_p))
        else:
            df = unique_df
            source_file = "eda_unique_by_year.csv"
            for _, row in df.iterrows():
                y = str(row['publication_year'])
                is_p = (int(y) == max_year) if max_year else False
                series.append(EDATrendPoint(time=y, count=int(row['n_unique_units']), is_partial=is_p))
                
    # Sắp xếp lại theo thời gian
    series = sorted(series, key=lambda x: x.time)
    
    return EDATrendResponse(
        run=store.get_run_info(),
        data=EDATrendData(series=series, source_file=source_file)
    )

@app.get("/api/eda/heatmap", response_model=EDAHeatmapResponse)
def get_eda_heatmap():
    df = state.store.get_csv("eda_monthly_counts.csv")
    pts = [EDAHeatmapPoint(year=int(row['year']), month=int(row['month']), count=int(row['n_units'])) for _, row in df.iterrows()]
    return EDAHeatmapResponse(
        run=state.store.get_run_info(),
        data=EDAHeatmapData(heatmap=pts, source_file="eda_monthly_counts.csv")
    )

@app.get("/api/eda/sources", response_model=EDASourcesResponse)
def get_eda_sources():
    df = state.store.get_csv("agg_source_year.csv")
    pts = [EDASourcePoint(source=str(row['source_systems']), year=int(row['publication_year']), count=int(row['n'])) for _, row in df.iterrows()]
    return EDASourcesResponse(
        run=state.store.get_run_info(),
        data=EDASourcesData(sources=pts, source_file="agg_source_year.csv")
    )

@app.get("/api/eda/countries", response_model=EDACountriesResponse)
def get_eda_countries(top: int = 15):
    df = state.store.get_csv("eda_countries.csv", copy=True)
    df['n_unique_units'] = pd.to_numeric(df['n_unique_units'], errors='coerce').fillna(0)
    df = df.sort_values('n_unique_units', ascending=False).head(top)
    pts = [EDACountryPoint(country=str(row['country']), count=int(row['n_unique_units'])) for _, row in df.iterrows()]
    return EDACountriesResponse(
        run=state.store.get_run_info(),
        data=EDACountriesData(countries=pts, source_file="eda_countries.csv")
    )

@app.get("/api/eda/quality", response_model=EDAQualityResponse)
def get_eda_quality():
    store = state.store
    missingness = store.get_csv("eda_missingness.csv").to_dict(orient='records')
    provenance = store.get_csv("eda_source_provenance.csv").to_dict(orient='records')
    audit_df = store.get_csv("data_quality_audit.csv")
    audit_passes = bool(audit_df['pass'].astype(str).str.upper().eq('TRUE').all())
    
    return EDAQualityResponse(
        run=store.get_run_info(),
        data=EDAQualityData(
            missingness=missingness,
            qc_flags=[],
            provenance=provenance,
            audit_passes=audit_passes,
            source_files=["eda_missingness.csv", "data_quality_audit.csv", "eda_source_provenance.csv"]
        )
    )

@app.get("/api/topics", response_model=TopicsResponse)
def get_topics():
    store = state.store
    topics_df = store.get_csv("selected_nmf_topics.csv")
    sample_df = store.get_csv("selected_nmf_assignments_sample.csv")
    counts_df = store.get_csv("round3_5_NMF_topic_counts.csv")
    
    n_topics = len(topics_df)
    score_row = counts_df[counts_df['n_topics'] == str(n_topics)]
    if not score_row.empty:
        ari = float(score_row.iloc[0]['ARI_two_seeds'])
        div = float(score_row.iloc[0]['topic_diversity'])
        score = 0.6 * ari + 0.4 * div
    else:
        score = 0.0
        
    results = []
    for _, row in topics_df.iterrows():
        terms = [t.strip() for t in str(row['top_terms']).replace('"', '').split(",")]
        results.append(TopicResult(topic_id=int(row['topic_id']), top_terms=terms))
        
    year_counts = sample_df.groupby(['publication_year', 'topic_id']).size().reset_index(name='count').to_dict(orient='records')
    
    leaderboard = counts_df.to_dict(orient='records')
    
    return TopicsResponse(
        run=store.get_run_info(sample_size=len(sample_df)),
        data=TopicsData(
            topics=results,
            year_counts=year_counts,
            selection_score_nmf=score,
            sample_size=len(sample_df),
            leaderboard=leaderboard,
            source_files=["selected_nmf_topics.csv", "selected_nmf_assignments_sample.csv", "round3_5_NMF_topic_counts.csv"]
        )
    )

@app.get("/api/topics/{topic_id}/examples", response_model=TopicExamplesResponse)
def get_topic_examples(topic_id: int, limit: int = 10):
    store = state.store
    sample_df = store.get_csv("selected_nmf_assignments_sample.csv")
    units_df = store.get_csv("patent_unique_units.csv")
    
    topic_sample = sample_df[sample_df['topic_id'] == str(topic_id)].head(limit)
    
    examples = []
    for _, row in topic_sample.iterrows():
        cid = row['canonical_unit_id']
        unit_row = units_df[units_df['canonical_unit_id'] == cid]
        title = str(unit_row.iloc[0]['title']) if not unit_row.empty else "Unknown"
        patent_lookup_url = str(unit_row.iloc[0]['patent_lookup_url']) if not unit_row.empty and 'patent_lookup_url' in unit_row.columns else ""
        examples.append(TopicExample(
            canonical_unit_id=str(cid),
            publication_year=str(row['publication_year']),
            title=title,
            patent_lookup_url=patent_lookup_url
        ))
        
    return TopicExamplesResponse(
            run=store.get_run_info(),
            data=TopicExamplesData(
                examples=examples,
                topic_id=topic_id,
                source_file="selected_nmf_assignments_sample.csv + patent_unique_units.csv"
            )
        )

@app.get("/api/patents/search", response_model=PatentSearchResponse)
def search_patents(q: str = "", year: str = None, country: str = None, label: str = None, limit: int = 20):
    if limit > 100:
        limit = 100
    conn = state.store.get_sqlite_conn()
    try:
        cursor = conn.cursor()
        
        query_parts = []
        params = []
        
        if q:
            tokens = [t for t in re.sub(r'[^a-zA-Z0-9\s]', ' ', q).split() if t]
            if tokens:
                safe_q = " ".join([f'"{t}"' for t in tokens])
                query_parts.append("patents MATCH ?")
                params.append(safe_q)
            else:
                return PatentSearchResponse(
                    run=state.store.get_run_info(),
                    data=PatentSearchData(results=[], source_file="patents.sqlite")
                )
        
        if year:
            query_parts.append("publication_year = ?")
            params.append(year)
            
        if country:
            query_parts.append("country = ?")
            params.append(country)
            
        if label:
            query_parts.append("predicted_R_label = ?")
            params.append(label)
            
        where_clause = " AND ".join(query_parts) if query_parts else ""
        sql = "SELECT record_id, canonical_unit_id, title, publication_year, country, predicted_R_label FROM patents"
        if where_clause:
            sql += f" WHERE {where_clause}"
            
        if q and tokens:
            sql += " ORDER BY rank"
            
        sql += " LIMIT ?"
        params.append(limit)
        
        cursor.execute(sql, params)
        rows = cursor.fetchall()
        results = [PatentSearchItem(**dict(row)) for row in rows]
    finally:
        conn.close()
        
    return PatentSearchResponse(
        run=state.store.get_run_info(),
        data=PatentSearchData(results=results, source_file="patents.sqlite")
    )

@app.get("/api/patents/{record_id}", response_model=PatentDetailResponse)
def get_patent(record_id: str):
    conn = state.store.get_sqlite_conn()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM patents WHERE record_id = ?", (record_id,))
        row = cursor.fetchone()
        if not row:
            raise NoData(f"Record {record_id} not found")
        record_dict = dict(row)
    finally:
        conn.close()
    
    return PatentDetailResponse(
        run=state.store.get_run_info(),
        data=PatentDetailData(record=record_dict, source_file="patents.sqlite")
    )

@app.get("/api/models/setup", response_model=ModelsSetupResponse)
def get_models_setup():
    import math
    import config
    def clean_floats(obj):
        if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
            return None
        if isinstance(obj, dict):
            return {k: clean_floats(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [clean_floats(v) for v in obj]
        return obj

    store = state.store
    metrics = store.get_json("classifier_locked_test_metrics.json")
    coder = clean_floats(store.get_json("coder_metrics.json"))
    cb_df = store.get_csv("original_codebook.csv")
    
    split_sizes = {
        "train_validation_through_2023": int(metrics.get("n_train_through_2023", 0)),
        "test_from_2024": int(metrics.get("n_test_from_2024", 0))
    }
    
    cb_records = cb_df.to_dict(orient="records")
    fallback_map = {
        "R0": {"label_meaning": "Insufficient evidence of AI-Commerce relevance", "warning": "Does not mean the patent uses no AI in any context"},
        "R1": {"label_meaning": "Shows related signs but lacks functional evidence", "warning": "High confusion rate group; requires text review"},
        "R2": {"label_meaning": "AI is directly applied in e-commerce", "warning": "Must prove AI mechanism is tied to business operations"},
        "R9": {"label_meaning": "Undetermined due to missing information", "warning": "Do not force a 3-class model to return R9 if not trained on it"}
    }
    english_map = getattr(config, "ENGLISH_CODEBOOK_MAP", fallback_map)
    for r in cb_records:
        r["english_definition"] = english_map.get(r.get("MÃ"), {})

    return ModelsSetupResponse(
        run=store.get_run_info(),
        data=ModelsSetupData(
            split_sizes=split_sizes,
            codebook=cb_records,
            coder_metrics=coder,
            label_status=coder.get("label_status", "UNKNOWN"),
            source_files=["classifier_locked_test_metrics.json", "coder_metrics.json", "original_codebook.csv"]
        )
    )

@app.get("/api/models/leaderboard", response_model=ModelsLeaderboardResponse)
def get_models_leaderboard():
    df = state.store.get_csv("round1_5_classifier_models.csv")
    return ModelsLeaderboardResponse(
        run=state.store.get_run_info(),
        data=ModelsLeaderboardData(
            round1_models=df.to_dict(orient="records"),
            source_file="round1_5_classifier_models.csv"
        )
    )

@app.get("/api/models/tuning", response_model=ModelsTuningResponse)
def get_models_tuning():
    store = state.store
    r2_df = store.get_csv("round2_5_hyperparameter_configs.csv")
    test_metrics = store.get_json("classifier_locked_test_metrics.json")
    cm_df = store.get_csv("classifier_locked_confusion_matrix.csv")
    cr_df = store.get_csv("classifier_locked_classification_report.csv")
    preds_df = store.get_csv("classifier_locked_test_predictions.csv")
    
    sel_config = test_metrics.get("selected_configuration", "")
    val_row = r2_df[r2_df['config'] == sel_config]
    val_f1 = float(val_row.iloc[0]['macro_F1_2023']) if not val_row.empty else 0.0
    test_f1 = float(test_metrics.get("test_macro_F1", 0.0))
    
    gap = {
        "validation_macro_F1_2023": val_f1,
        "test_macro_F1": test_f1,
        "absolute_difference": test_f1 - val_f1
    }
    
    per_year = []
    if not preds_df.empty:
        for y, group in preds_df.groupby("publication_year"):
            y_true = group["RELEVANCE_R0_R1_R2_R9_1"]
            y_pred = group["prediction"]
            
            acc = float(accuracy_score(y_true, y_pred))
            mac_f1 = float(f1_score(y_true, y_pred, average="macro", zero_division=0))
            per_year.append({
                "year": str(y),
                "n_samples": len(group),
                "accuracy": acc,
                "macro_F1": mac_f1
            })
            
    cm_list = cm_df.iloc[:, 1:].astype(float).astype(int).values.tolist()
    cr_dict = cr_df.set_index(cr_df.columns[0]).to_dict(orient="index")
    
    return ModelsTuningResponse(
        run=store.get_run_info(),
        data=ModelsTuningData(
            round2_configs=r2_df.to_dict(orient="records"),
            holdout_metrics=test_metrics,
            confusion_matrix=cm_list,
            classification_report=cr_dict,
            validation_vs_test_gap=gap,
            per_year_performance=per_year,
            source_files=[
                "round2_5_hyperparameter_configs.csv", 
                "classifier_locked_test_metrics.json", 
                "classifier_locked_confusion_matrix.csv", 
                "classifier_locked_classification_report.csv", 
                "classifier_locked_test_predictions.csv"
            ]
        )
    )

@app.post("/api/classify", response_model=ClassifyResponse)
def classify_patent(req: ClassifyRequest):
    start_time = time.time()
    
    text = f"{req.title or ''} {req.abstract or ''}".strip()
    
    # Loại bỏ control characters
    text = re.sub(r'[\x00-\x1f\x7f-\x9f]', '', text)
    
    if not text:
        raise ValueError("Must provide at least title or abstract.")
    if len(text) > 20000:
        raise ValueError("Text exceeds 20,000 characters.")
        
    text = text[:3200]

    if state.classifier is None:
        try:
            logger.info("Thử nạp bổ sung selected_classifier.joblib...")
            state.classifier = state.store.get_joblib("selected_classifier.joblib")
        except Exception as e:
            logger.error(f"Không thể nạp selected_classifier từ {state.store.run_path}: {e}")
            raise NoData(f"Classification model selected_classifier.joblib is not ready in {state.store.run_path}")

    pipeline = state.classifier
    pred = str(pipeline.predict([text])[0])
    
    margin = None
    if hasattr(pipeline, "decision_function"):
        margins = pipeline.decision_function([text])
        if margins.ndim > 1:
            classes = list(pipeline.classes_)
            if pred in classes:
                margin = float(margins[0, classes.index(pred)])
        else:
            margin = float(margins[0])
            
    supporting_terms = []
    try:
        vec = pipeline.named_steps['vectorizer']
        clf = pipeline.named_steps['classifier']
        
        tfidf_vec = vec.transform([text])
        class_idx = list(clf.classes_).index(pred)
        
        if hasattr(clf, "coef_"):
            coef = clf.coef_[class_idx] if clf.coef_.ndim > 1 else clf.coef_[0]
            feature_names = vec.get_feature_names_out()
            doc_indices = tfidf_vec.nonzero()[1]
            
            scores = []
            for idx in doc_indices:
                val = float(tfidf_vec[0, idx] * coef[idx])
                if val > 0:
                    scores.append((feature_names[idx], val))
            
            scores.sort(key=lambda x: x[1], reverse=True)
            supporting_terms = [t[0] for t in scores[:8]]
    except Exception as e:
        logger.warning(f"Không thể trích xuất supporting_terms: {e}") 
        
    warnings = []
    if pred == "R1":
        warnings.append("R1 is the least reliable label (often confused with R0 or R2). Human verification required.")
        
    cb = state.store.get_csv("original_codebook.csv")
    cb_row = cb[cb['MÃ'] == pred]
    meaning = str(cb_row.iloc[0]['NHÃN / CỜ']) if not cb_row.empty else "Unknown"
    
    test_metrics = state.store.get_json("classifier_locked_test_metrics.json")
    model_version = f"{test_metrics.get('selected_classifier', 'Unknown')} / {test_metrics.get('selected_configuration', 'Unknown')}"
    
    return ClassifyResponse(
        run=state.store.get_run_info(),
        data=ClassifyResultData(
            label=pred,
            label_meaning=meaning,
            model_version=model_version,
            processing_ms=(time.time() - start_time) * 1000,
            supporting_terms=supporting_terms,
            decision_margin=margin,
            warnings=warnings
        )
    )

@app.post("/api/classify/flag", response_model=ClassifyFlagResponse)
def flag_classification(req: ClassifyFlagRequest):
    if len(req.text) > 20000 or len(req.note) > 20000:
        raise ValueError("Text or note exceeds 20,000 characters limit.")
    
    flag_path = DATA_DIR / "review_flags.jsonl"
    flag_data = {
        "text": req.text[:20000],
        "label": req.label,
        "note": req.note[:20000],
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    
    with open(flag_path, "a", encoding="utf-8") as f:
        f.write(json.dumps(flag_data, ensure_ascii=False) + "\n")
        
    return ClassifyFlagResponse(
        run=state.store.get_run_info(),
        data=ClassifyFlagResultData(status="Success - Flag saved for review")
    )

@app.get("/api/forecast", response_model=ForecastResponse)
def get_forecast(scope: str = "ALL_MASTER", mode: str = "historical", domain: str = None, year: str = None, period: str = "FY"):
    store = state.store
    try:
        metrics_df = store.get_csv("forecast_locked_2024_2026_metrics.csv")
    except NoData:
        metrics_df = pd.DataFrame()

    if mode == "historical":
        df = store.get_csv("annual_domain_counts_by_ml_label.csv")
        df = df[(df['scope'] == scope) & (df['period'] == period)]
        if df.empty:
            raise NoData(f"No data found for scope={scope}, period={period}")
        if domain:
            df = df[df['domain'] == domain]
            
        return ForecastResponse(
            run=store.get_run_info(),
            data={
                "series": df.to_dict(orient="records"),
                "source_file": "annual_domain_counts_by_ml_label.csv"
            }
        )
    elif mode == "backtest":
        if not year:
            raise ValueError("Missing year parameter for backtest mode.")
            
        m_mask = (metrics_df['scope'] == scope) & (metrics_df['period'] == period) & (metrics_df['test_year'] == str(year))
        m_row = metrics_df[m_mask]
        if m_row.empty:
            raise NoData(f"No metrics combination found for scope={scope}, period={period}, year={year}")
            
        df = store.get_csv("forecast_locked_domain_errors.csv")
        df_group = df[(df['scope'] == scope) & (df['period'] == period) & (df['test_year'] == str(year))].copy()
        
        if df_group.empty:
            raise NoData(f"No error data found for scope={scope}, period={period}, year={year}")
            
        df_group['actual_num'] = pd.to_numeric(df_group['actual'], errors='coerce')
        df_group['prediction_num'] = pd.to_numeric(df_group['prediction'], errors='coerce')
        df_group['abs_error_num'] = pd.to_numeric(df_group['abs_error'], errors='coerce')
        
        n = len(df_group)
        sse = float(((df_group['actual_num'] - df_group['prediction_num'])**2).sum())
        sst = float(((df_group['actual_num'] - df_group['actual_num'].mean())**2).sum())
        r2 = float(1 - (sse / sst)) if sst != 0 else 0.0
        mae_val = df_group['abs_error_num'].mean()
        mae = float(mae_val) if pd.notna(mae_val) else 0.0
        rmse = float((sse / n)**0.5) if n > 0 else 0.0
        
        m_r2 = float(m_row['R2'].iloc[0])
        m_mae = float(m_row['MAE'].iloc[0])
        m_rmse = float(m_row['RMSE'].iloc[0])
        n_domains = int(m_row['n_domains'].iloc[0])
        locked_model = str(m_row['locked_model'].iloc[0])
        
        warning_msg = None
        if abs(r2 - m_r2) > 1e-6 or abs(mae - m_mae) > 1e-6 or abs(rmse - m_rmse) > 1e-6:
            warning_msg = {"message": "Recomputed metrics differ from file.", "recomputed": {"R2": r2, "MAE": mae, "RMSE": rmse}}
            
        if domain:
            df_group = df_group[df_group['domain'] == domain]
            
        explanation = ""
        if m_r2 < 0:
            explanation = f"A negative R² ({m_r2:.4f}) reflects SSE ({sse:.2f}) > SST ({sst:.2f}) on the same test set ({n_domains} domains); it is insufficient to prove temporal drift. This indicates the forecast performs worse than the baseline. Please review domain-level errors and the completeness of the 2026 data."
            
        return ForecastResponse(
            run=store.get_run_info(),
            data={
                "domains": df_group.to_dict(orient="records"),
                "metrics": {
                    "R2": m_r2,
                    "MAE": m_mae,
                    "RMSE": m_rmse,
                    "n_domains": n_domains,
                    "locked_model": locked_model
                },
                "explanation": explanation,
                "warning": warning_msg,
                "source_file": "forecast_locked_domain_errors.csv"
            }
        )
    elif mode == "future":
        df = store.get_csv("forecast_scenarios_2026_2030.csv")
        df = df[df['scope'] == scope]
        if domain:
            df = df[df['domain'] == domain]
        if year:
            df = df[df['target_year'] == str(year)]
            
        scenarios = []
        for _, row in df.iterrows():
            scenarios.append(ForecastScenario(
                domain=row['domain'],
                scenario=row['scenario'],
                forecast=float(row['forecast']),
                status=row['status']
            ))
            
        method = str(df.iloc[0]['method']) if not df.empty else "Unknown"
        return ForecastResponse(
            run=store.get_run_info(),
            data=ForecastFutureData(
                scenarios=scenarios,
                method=method,
                notice="Low/Base/High scenarios are illustrative multipliers, NOT statistical confidence intervals.",
                source_file="forecast_scenarios_2026_2030.csv"
            )
        )
    else:
        raise ValueError("Invalid forecast mode.")

@app.get("/api/forecast/table", response_model=ForecastTableResponse)
def get_forecast_table(scope: str = "ALL_MASTER", years: str = "2027,2028,2029,2030"):
    df = state.store.get_csv("forecast_scenarios_2026_2030.csv")
    df = df[df['scope'] == scope]
    
    target_years = [y.strip() for y in years.split(",")]
    df = df[df['target_year'].isin(target_years)]
    
    return ForecastTableResponse(
        run=state.store.get_run_info(),
        data=ForecastTableData(table=df.to_dict(orient="records"), source_file="forecast_scenarios_2026_2030.csv")
    )

@app.get("/api/forecast/metrics", response_model=ForecastMetricsResponse)
def get_forecast_metrics(scope: str = "ALL_MASTER", period: str = None):
    df = state.store.get_csv("forecast_locked_2024_2026_metrics.csv")
    df = df[df['scope'] == scope]
    if period:
        df = df[df['period'] == period]
    
    return ForecastMetricsResponse(
        run=state.store.get_run_info(),
        data=ForecastMetricsData(metrics=df.to_dict(orient="records"), source_file="forecast_locked_2024_2026_metrics.csv")
    )

@app.get("/api/forecast/download")
def download_forecast(scope: str = "ALL_MASTER", mode: str = "historical", period: str = "FY", year: str = None):
    store = state.store
    if mode == "historical":
        df = store.get_csv("annual_domain_counts_by_ml_label.csv")
        df = df[(df['scope'] == scope) & (df['period'] == period)]
        fname = "historical_counts.csv"
    elif mode == "backtest":
        df = store.get_csv("forecast_locked_domain_errors.csv")
        df = df[(df['scope'] == scope) & (df['period'] == period)]
        if year:
            df = df[df['test_year'] == str(year)]
        fname = "backtest_errors.csv"
    elif mode == "future":
        df = store.get_csv("forecast_scenarios_2026_2030.csv")
        df = df[df['scope'] == scope]
        fname = "future_scenarios.csv"
    else:
        raise ValueError("Download mode not supported.")
        
    stream = io.StringIO()
    df.to_csv(stream, index=False)
    
    response = StreamingResponse(iter([stream.getvalue()]), media_type="text/csv")
    response.headers["Content-Disposition"] = f"attachment; filename={fname}"
    return response

@app.post("/api/upload/preview", response_model=UploadPreviewResponse)
async def upload_preview(file: UploadFile = File(...)):
    filename = file.filename or ""
    if not filename.lower().endswith(".csv"):
        raise ValueError("Only CSV file format is supported.")
        
    content = await file.read()
    if len(content) > MAX_UPLOAD_MB * 1024 * 1024:
        raise ValueError(f"File exceeds allowed capacity ({MAX_UPLOAD_MB}MB).")
        
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            raise ValueError("File must be UTF-8 encoded.")
            
    try:
        df = pd.read_csv(io.StringIO(text), dtype=str, keep_default_na=False)
    except pd.errors.EmptyDataError:
        raise ValueError("CSV file is empty.")
    except pd.errors.ParserError:
        raise ValueError("CSV file structure error. Please check the format.")
        
    cols = [c.lower() for c in df.columns]
    
    if "title" not in cols and "abstract" not in cols:
        raise ValueError("CSV file must contain a 'title' or 'abstract' column.")
        
    warnings = []
    if "record_id" in df.columns:
        dups = df['record_id'].duplicated().sum()
        if dups > 0:
            warnings.append(f"Warning: Detected {dups} duplicate record_id rows.")
            
    run_info = RunInfo(
        run_id="uploaded-file",
        dataset_id="Your file (not part of the research dataset)",
        data_version="N/A",
        model_version="N/A",
        evaluated_period="N/A",
        sample_size=0,
        is_demo=False,
        label_status="N/A",
        generated_at=datetime.now(timezone.utc).isoformat()
    )
            
    return UploadPreviewResponse(
        run=run_info,
        data=UploadPreviewData(
            column_mapping={c: c for c in df.columns},
            preview=df.head(5).to_dict(orient="records"),
            warnings=warnings
        )
    )

@app.post("/api/upload/analyze", response_model=UploadAnalyzeResponse)
async def upload_analyze(file: UploadFile = File(...)):
    filename = file.filename or ""
    if not filename.lower().endswith(".csv"):
        raise ValueError("Only CSV file format is supported.")
        
    content = await file.read()
    if len(content) > MAX_UPLOAD_MB * 1024 * 1024:
        raise ValueError(f"File exceeds allowed capacity ({MAX_UPLOAD_MB}MB).")
        
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            raise ValueError("File must be UTF-8 encoded.")

    try:
        df = pd.read_csv(io.StringIO(text), dtype=str, keep_default_na=False)
    except pd.errors.EmptyDataError:
        raise ValueError("CSV file is empty.")
    except pd.errors.ParserError:
        raise ValueError("CSV file structure error. Please check the format.")
    
    # Xử lý format ngày tháng dạng serial của Excel chỉ ở endpoint này
    if "publication_date" in df.columns:
        def fix_date(d):
            if pd.notna(d) and str(d).isdigit():
                val = int(d)
                if 20000 <= val <= 60000:
                    return (pd.to_datetime('1899-12-30') + pd.to_timedelta(val, 'D')).strftime('%Y-%m-%d')
            return d
        df['publication_date'] = df['publication_date'].apply(fix_date)
        
    row_count = len(df)
    unique_units = df['canonical_unit_id'].nunique() if "canonical_unit_id" in df.columns else row_count
    
    valid_mask = pd.Series([True]*row_count)
    if "title" in df.columns:
        valid_mask &= (df["title"] != "")
    if "abstract" in df.columns:
        valid_mask &= (df["abstract"] != "")
        
    kpis = {
        "row_count": row_count,
        "columns": list(df.columns),
        "unique_units": unique_units,
        "data_quality": round(float(valid_mask.sum() / row_count * 100), 2) if row_count > 0 else 0.0,
        "missing_values_after_cleaning": int(row_count - valid_mask.sum())
    }
    
    run_info = RunInfo(
        run_id="uploaded-file",
        dataset_id="Your file (not part of the research dataset)",
        data_version="N/A",
        model_version="N/A",
        evaluated_period="N/A",
        sample_size=0,
        is_demo=False,
        label_status="N/A",
        generated_at=datetime.now(timezone.utc).isoformat()
    )
    
    return UploadAnalyzeResponse(
        run=run_info,
        data=UploadAnalyzeData(
            kpis=kpis,
            topics=[],
            sample_records=df.head(5).to_dict(orient="records"),
            summary="Independent EDA completed successfully. This data is NOT merged into the original run folder."
        )
    )

@app.get("/api/atlas/countries", response_model=AtlasCountriesResponse)
def get_atlas_countries(period: str = None, label: str = None, technology: str = None):
    try:
        df = state.store.get_csv("agg_country_year_tech_label.csv", copy=True)
    except NoData:
        df = state.store.get_csv("full_patent_ml_predictions.csv", copy=True)
        df['technologies'] = "ALL"
        df['n'] = 1
        
    if period:
        df = df[df['publication_year'] == period]
    if label:
        df = df[df['predicted_R_label'] == label]
    if technology:
        df = df[df['technologies'] == technology]
    else:
        df = df[df['technologies'] == 'ALL']
        
    df['n'] = pd.to_numeric(df['n'], errors='coerce').fillna(0)
    agg = df.groupby('country')['n'].sum().reset_index()
    
    years_df = df[df['n'] > 0].groupby('country')['publication_year'].nunique().reset_index(name='years_observed')
    agg = pd.merge(agg, years_df, on='country', how='left')
    agg['years_observed'] = agg['years_observed'].fillna(0).astype(int)
    
    from config import OFFICE_CODES
    pts = []
    unmapped_count = 0
    unmapped_offices = {}
    total_units = int(agg['n'].sum())
        
    for _, row in agg.iterrows():
        c = str(row['country']).strip()
        if not c:
            c = "Unknown"
        count = int(row['n'])
        years_obs = int(row['years_observed'])
        
        is_valid_iso2 = len(c) == 2 and c.isalpha() and c not in OFFICE_CODES
        
        if not is_valid_iso2 or c == "Unknown":
            unmapped_count += count
            if c not in unmapped_offices:
                unmapped_offices[c] = 0
            unmapped_offices[c] += count
        else:
            pts.append(AtlasCountryItem(
                country=c, 
                count=count,
                share_of_total=float(count / total_units) if total_units > 0 else 0.0,
                years_observed=years_obs,
                has_data=(count > 0)
            ))
            
    return AtlasCountriesResponse(
        run=state.store.get_run_info(),
        data=AtlasCountriesData(
            definition="Publication jurisdiction, not inventor nationality. Covers collected dataset only.",
            total_collected_units=total_units,
            countries=pts,
            unmapped=AtlasUnmappedData(count=unmapped_count, offices=unmapped_offices),
            source_file="agg_country_year_tech_label.csv"
        )
    )

@app.get("/api/atlas/country/{iso2}", response_model=AtlasCountryProfileResponse)
def get_atlas_country_profile(iso2: str):
    from store import build_country_profile
    try:
        profile_data = build_country_profile(state.store, iso2)
    except NoData as e:
        raise e
    except Exception as e:
        logger.error(f"Lỗi khi xử lý quốc gia {iso2}: {e}", exc_info=True)
        raise ValueError(f"Data error processing country {iso2}")
        
    profile_data["source_files"] = ["agg_country_year_tech_label.csv", "patents.sqlite", "patent_unique_units.csv"]
    
    return AtlasCountryProfileResponse(
        run=state.store.get_run_info(),
        data=AtlasCountryProfileData(**profile_data)
    )

@app.get("/api/atlas/compare", response_model=AtlasCompareResponse)
def get_atlas_compare(iso: str = "US,JP,CN"):
    countries = [c.strip().upper() for c in iso.split(",")]
    if len(countries) > 3:
        raise ValueError("Supports comparing a maximum of 3 countries.")
    
    store = state.store
    df = store.get_csv("agg_country_year_tech_label.csv", copy=True)
    df['n'] = pd.to_numeric(df['n'], errors='coerce').fillna(0)
    
    global_all = df[df['technologies'] == 'ALL']
    global_total = int(global_all['n'].sum())
    
    comp = {}
    for c in countries:
        c_df = df[df['country'] == c]
        all_tech = c_df[c_df['technologies'] == 'ALL']
        total = int(all_tech['n'].sum())
        
        history = all_tech.groupby('publication_year')['n'].sum().reset_index().to_dict(orient="records") if total > 0 else []
        
        tech_df = c_df[c_df['technologies'] != 'ALL'].groupby('technologies')['n'].sum().reset_index() if total > 0 else pd.DataFrame(columns=['technologies', 'n'])
        tech_mix = []
        for _, row in tech_df.iterrows():
            tech_mix.append(TechMixItem(
                technology=str(row['technologies']),
                count=int(row['n']),
                share=float(row['n'] / total) if total > 0 else 0.0
            ))
        tech_mix = sorted(tech_mix, key=lambda x: x.count, reverse=True)
        top_domain = tech_mix[0].technology if tech_mix else "No data"
        
        comp[c] = AtlasCompareCountryData(
            total_count=total,
            share_of_global=float(total / global_total) if global_total > 0 else 0.0,
            years_observed=len(history),
            yearly_history=history,
            technology_mix=tech_mix,
            top_domain=top_domain
        )
        
    min_year = str(df['publication_year'].min())
    max_year = str(df['publication_year'].max())
    common_period = f"{min_year}-{max_year}"
    
    manifest = store.get_json("run_manifest.json")
    model = manifest.get("classifier_test", {}).get("selected_classifier", "Unknown")
        
    return AtlasCompareResponse(
        run=store.get_run_info(),
        data=AtlasCompareData(
            definition="Count of canonical units per publication jurisdiction.",
            common_period=common_period,
            model=model,
            countries=comp,
            source_files=["agg_country_year_tech_label.csv"]
        )
    )

@app.post("/api/chat", response_model=ChatResponse)
async def chat_agent(req: ChatRequest, request: Request):
    from chat_tools import process_chat
    
    # Lấy IP cho Rate Limit (hỗ trợ đọc X-Forwarded-For nếu chạy sau Nginx/Render)
    client_ip = request.client.host if request.client else "127.0.0.1"
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        client_ip = forwarded.split(",")[0].strip()

    run = state.store.get_run_info()
    answer, tc_raw, refused = await process_chat(state.store, req.message, client_ip)
    tool_calls = [ToolCallRecord(**tc) for tc in tc_raw]
    
    return ChatResponse(
        run=run,
        data=ChatData(answer=answer, tool_calls=tool_calls, refused=refused)
    )