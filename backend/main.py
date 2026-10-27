import logging
import pandas as pd
from sklearn.metrics import accuracy_score, f1_score
from typing import Any
import re
import time
import json
import io
from datetime import datetime
from fastapi import UploadFile, File, HTTPException
from fastapi.responses import StreamingResponse
from config import DATA_DIR, MAX_UPLOAD_MB
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from config import ALLOWED_ORIGINS, MIN_UNITS_FOR_COUNTRY_ROADMAP
from store import RunStore, NoData
from schemas import *
from invariants import check_invariants

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class AppState:
    store: RunStore = None
    classifier: Any = None

state = AppState()

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Khởi tạo RunStore và nạp dữ liệu cache...")
    state.store = RunStore()
    
    try:
        state.classifier = state.store.get_joblib("selected_classifier.joblib")
        logger.info("Đã nạp selected_classifier vào bộ nhớ.")
    except Exception as e:
        logger.warning(f"Không thể nạp selected_classifier: {e}")
        state.classifier = None
        
    yield
    logger.info("Đóng ứng dụng...")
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
            error=ErrorDetail(code="NOT_FOUND", message="Không tìm thấy dữ liệu yêu cầu.")
        ).model_dump()
    )

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Lỗi hệ thống không mong muốn: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content=ErrorEnvelope(
            error=ErrorDetail(code="INTERNAL", message="Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.")
        ).model_dump()
    )

@app.get("/api/meta", response_model=MetaResponse)
async def get_meta():
    store = state.store
    
    # 1. Đọc dữ liệu từ store
    master = store.get_csv("patent_master_rebuilt_from_source.csv")
    units = store.get_csv("patent_unique_units.csv")
    manifest = store.get_json("run_manifest.json")
    
    # 2. Tính KPIs
    raw_records = len(master)
    unique_units = len(units)
    
    if 'publication_date' in units.columns:
        dates = pd.to_datetime(units['publication_date'], errors='coerce')
        first_date = dates.min().strftime('%Y-%m-%d') if not dates.empty and not pd.isna(dates.min()) else ""
        last_date = dates.max().strftime('%Y-%m-%d') if not dates.empty and not pd.isna(dates.max()) else ""
    else:
        first_date, last_date = "", ""
    
    valid_mask = (master.get('title', pd.Series(dtype=str)) != "") & \
                 (master.get('abstract', pd.Series(dtype=str)) != "") & \
                 (master.get('publication_date', pd.Series(dtype=str)) != "")
    completeness_share = float(valid_mask.sum() / raw_records) if raw_records > 0 else 0.0
    
    # 3. Thông tin Run và Envelope
    run_info = store.get_run_info(evaluated_period=f"{first_date} to {last_date}", sample_size=unique_units)
    
    # 4. Gom nhóm Cảnh báo & Invariants
    warnings = []
    if run_info.is_demo:
        warnings.append("is_demo")
        
    label_status = manifest.get("coder_metrics", {}).get("label_status")
    if label_status:
        warnings.append(f"Label Status: {label_status}")
        
    scope_warning = manifest.get("scope_warning")
    if scope_warning:
        warnings.append(f"Scope: {scope_warning}")
        
    failures = check_invariants(store)
    for f in failures:
        warnings.append(f"Lỗi toàn vẹn ({f['code']}): {f['message']} - Kì vọng: {f['expected']}, Thực tế: {f['observed']}")
        
    return MetaResponse(
        run=run_info,
        data=MetaData(
            kpis=KPIs(
                raw_records=raw_records,
                unique_units=unique_units,
                models_compared=5,
                coverage=CoverageInfo(
                    first_date=first_date,
                    last_date=last_date,
                    partial_year=2026
                ),
                completeness=CompletenessInfo(
                    title_abstract_date_non_empty_share=completeness_share,
                    rule="Tỷ lệ hồ sơ có đầy đủ tiêu đề, tóm tắt và ngày công bố"
                )
            ),
            warnings=warnings
        )
    )

@app.get("/api/eda/trend", response_model=EDATrendResponse)
async def get_eda_trend(granularity: str = "year", country: str = None, source: str = None, technology: str = None):
    store = state.store
    series = []
    source_file = "eda_unique_by_year.csv"
    
    if granularity == "month":
        df = store.get_csv("eda_monthly_counts.csv")
        source_file = "eda_monthly_counts.csv"
        for _, row in df.iterrows():
            y = str(row['year'])
            m = int(row['month'])
            series.append(EDATrendPoint(time=f"{y}-{m:02d}", count=int(row['n_units']), is_partial=(y == "2026")))
    else:
        if country or technology:
            df = store.get_csv("full_patent_ml_predictions.csv")
            source_file = "full_patent_ml_predictions.csv"
            if country:
                df = df[df['country'] == country]
            if technology:
                df = df[df['technologies'].fillna("").str.contains(technology, regex=False)]
            counts = df.groupby('publication_year').size()
            for y, c in counts.items():
                series.append(EDATrendPoint(time=str(y), count=int(c), is_partial=(str(y) == "2026")))
        else:
            df = store.get_csv("eda_unique_by_year.csv")
            for _, row in df.iterrows():
                y = str(row['publication_year'])
                series.append(EDATrendPoint(time=y, count=int(row['n_unique_units']), is_partial=(y == "2026")))
                
    # Sắp xếp lại theo thời gian
    series = sorted(series, key=lambda x: x.time)
    
    return EDATrendResponse(
        run=store.get_run_info(),
        data=EDATrendData(series=series, source_file=source_file)
    )

@app.get("/api/eda/heatmap", response_model=EDAHeatmapResponse)
async def get_eda_heatmap():
    df = state.store.get_csv("eda_monthly_counts.csv")
    pts = [EDAHeatmapPoint(year=int(row['year']), month=int(row['month']), count=int(row['n_units'])) for _, row in df.iterrows()]
    return EDAHeatmapResponse(
        run=state.store.get_run_info(),
        data=EDAHeatmapData(heatmap=pts, source_file="eda_monthly_counts.csv")
    )

@app.get("/api/eda/sources", response_model=EDASourcesResponse)
async def get_eda_sources():
    df = state.store.get_csv("agg_source_year.csv")
    pts = [EDASourcePoint(source=str(row['source_systems']), year=int(row['publication_year']), count=int(row['n'])) for _, row in df.iterrows()]
    return EDASourcesResponse(
        run=state.store.get_run_info(),
        data=EDASourcesData(sources=pts, source_file="agg_source_year.csv")
    )

@app.get("/api/eda/countries", response_model=EDACountriesResponse)
async def get_eda_countries(top: int = 15):
    df = state.store.get_csv("eda_countries.csv")
    df['n_unique_units'] = pd.to_numeric(df['n_unique_units'], errors='coerce').fillna(0)
    df = df.sort_values('n_unique_units', ascending=False).head(top)
    pts = [EDACountryPoint(country=str(row['country']), count=int(row['n_unique_units'])) for _, row in df.iterrows()]
    return EDACountriesResponse(
        run=state.store.get_run_info(),
        data=EDACountriesData(countries=pts, source_file="eda_countries.csv")
    )

@app.get("/api/eda/quality", response_model=EDAQualityResponse)
async def get_eda_quality():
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
async def get_topics():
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
    
    return TopicsResponse(
        run=store.get_run_info(sample_size=len(sample_df)),
        data=TopicsData(
            topics=results,
            year_counts=year_counts,
            selection_score_nmf=score,
            sample_size=len(sample_df),
            source_files=["selected_nmf_topics.csv", "selected_nmf_assignments_sample.csv", "round3_5_NMF_topic_counts.csv"]
        )
    )

@app.get("/api/topics/{topic_id}/examples", response_model=TopicExamplesResponse)
async def get_topic_examples(topic_id: int, limit: int = 10):
    store = state.store
    sample_df = store.get_csv("selected_nmf_assignments_sample.csv")
    units_df = store.get_csv("patent_unique_units.csv")
    
    topic_sample = sample_df[sample_df['topic_id'] == str(topic_id)].head(limit)
    
    examples = []
    for _, row in topic_sample.iterrows():
        cid = row['canonical_unit_id']
        unit_row = units_df[units_df['canonical_unit_id'] == cid]
        title = str(unit_row.iloc[0]['title']) if not unit_row.empty else "Unknown"
        examples.append(TopicExample(
            canonical_unit_id=str(cid),
            publication_year=str(row['publication_year']),
            title=title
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
async def search_patents(q: str = "", year: str = None, country: str = None, label: str = None, limit: int = 20):
    conn = state.store.get_sqlite_conn()
    cursor = conn.cursor()
    
    query_parts = []
    params = []
    
    if q:
        query_parts.append("patents MATCH ?")
        params.append(q)
    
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
    sql += " LIMIT ?"
    
    params.append(limit)
    cursor.execute(sql, params)
    rows = cursor.fetchall()
    conn.close()
    
    results = [PatentSearchItem(**dict(row)) for row in rows]
    return PatentSearchResponse(
        run=state.store.get_run_info(),
        data=PatentSearchData(results=results, source_file="patents.sqlite")
    )

@app.get("/api/patents/{record_id}", response_model=PatentDetailResponse)
async def get_patent(record_id: str):
    df = state.store.get_csv("patent_master_rebuilt_from_source.csv")
    row = df[df['record_id'] == record_id]
    if row.empty:
        raise NoData(f"Không tìm thấy hồ sơ {record_id}")
    
    return PatentDetailResponse(
        run=state.store.get_run_info(),
        data=PatentDetailData(record=row.iloc[0].to_dict(), source_file="patent_master_rebuilt_from_source.csv")
    )

@app.get("/api/models/setup", response_model=ModelsSetupResponse)
async def get_models_setup():
    store = state.store
    metrics = store.get_json("classifier_locked_test_metrics.json")
    coder = store.get_json("coder_metrics.json")
    cb_df = store.get_csv("original_codebook.csv")
    
    split_sizes = {
        "train_validation_through_2023": int(metrics.get("n_train_through_2023", 0)),
        "test_from_2024": int(metrics.get("n_test_from_2024", 0))
    }
    
    return ModelsSetupResponse(
        run=store.get_run_info(),
        data=ModelsSetupData(
            split_sizes=split_sizes,
            codebook=cb_df.to_dict(orient="records"),
            coder_metrics=coder,
            label_status=coder.get("label_status", "UNKNOWN"),
            source_files=["classifier_locked_test_metrics.json", "coder_metrics.json", "original_codebook.csv"]
        )
    )

@app.get("/api/models/leaderboard", response_model=ModelsLeaderboardResponse)
async def get_models_leaderboard():
    df = state.store.get_csv("round1_5_classifier_models.csv")
    return ModelsLeaderboardResponse(
        run=state.store.get_run_info(),
        data=ModelsLeaderboardData(
            round1_models=df.to_dict(orient="records"),
            source_file="round1_5_classifier_models.csv"
        )
    )

@app.get("/api/models/tuning", response_model=ModelsTuningResponse)
async def get_models_tuning():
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
async def classify_patent(req: ClassifyRequest):
    start_time = time.time()
    
    text = f"{req.title or ''} {req.abstract or ''}".strip()
    if not text:
        raise ValueError("Phải cung cấp ít nhất title hoặc abstract.")
    if len(text) > 20000:
        raise ValueError("Văn bản vượt quá 20.000 ký tự.")
        
    # Loại bỏ control characters
    text = re.sub(r'[\x00-\x1f\x7f-\x9f]', '', text)
    
    if not text:
        return JSONResponse(
            status_code=400,
            content=ErrorEnvelope(error=ErrorDetail(code="BAD_INPUT", message="Phải cung cấp ít nhất title hoặc abstract.")).model_dump()
        )
    if len(text) > 20000:
        return JSONResponse(
            status_code=400,
            content=ErrorEnvelope(error=ErrorDetail(code="BAD_INPUT", message="Văn bản vượt quá 20.000 ký tự.")).model_dump()
        )

    if state.classifier is None:
        try:
            logger.info("Thử nạp bổ sung selected_classifier.joblib...")
            state.classifier = state.store.get_joblib("selected_classifier.joblib")
        except Exception as e:
            logger.error(f"Không thể nạp selected_classifier từ {state.store.run_path}: {e}")
            raise NoData(f"Mô hình phân loại selected_classifier.joblib chưa sẵn sàng trong {state.store.run_path}")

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
        warnings.append("R1 là nhãn có độ tin cậy thấp nhất (thường nhầm lẫn với R0 hoặc R2). Cần con người kiểm chứng.")
        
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
async def flag_classification(req: ClassifyFlagRequest):
    flag_path = DATA_DIR / "review_flags.jsonl"
    flag_data = {
        "text": req.text,
        "label": req.label,
        "note": req.note,
        "timestamp": datetime.utcnow().isoformat() + "Z"
    }
    
    with open(flag_path, "a", encoding="utf-8") as f:
        f.write(json.dumps(flag_data, ensure_ascii=False) + "\n")
        
    return ClassifyFlagResponse(
        run=state.store.get_run_info(),
        data=ClassifyFlagResultData(status="Success - Saved to review_flags.jsonl")
    )

@app.get("/api/forecast", response_model=ForecastResponse)
async def get_forecast(scope: str = "ALL_MASTER", mode: str = "historical", domain: str = None, year: str = None):
    store = state.store
    if mode == "historical":
        df = store.get_csv("annual_domain_counts_by_ml_label.csv")
        df = df[df['scope'] == scope]
        if domain:
            df = df[df['domain'] == domain]
            
        return ForecastResponse(
            run=store.get_run_info(),
            data=ForecastHistoricalData(series=df.to_dict(orient="records"), source_file="annual_domain_counts_by_ml_label.csv")
        )
    elif mode == "backtest":
        df = store.get_csv("forecast_locked_domain_errors.csv")
        df = df[df['scope'] == scope]
        if year:
            df = df[df['test_year'] == str(year)]
        if domain:
            df = df[df['domain'] == domain]
            
        return ForecastResponse(
            run=store.get_run_info(),
            data=ForecastBacktestData(domains=df.to_dict(orient="records"), source_file="forecast_locked_domain_errors.csv")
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
                notice="Kịch bản Low/Base/High mang tính chất minh họa (illustrative scenario multiplier), KHÔNG phải là khoảng tin cậy thống kê (confidence intervals).",
                source_file="forecast_scenarios_2026_2030.csv"
            )
        )
    else:
        raise ValueError("Mode forecast không hợp lệ.")

@app.get("/api/forecast/table", response_model=ForecastTableResponse)
async def get_forecast_table(scope: str = "ALL_MASTER", years: str = "2027,2028,2029,2030"):
    df = state.store.get_csv("forecast_scenarios_2026_2030.csv")
    df = df[df['scope'] == scope]
    
    target_years = [y.strip() for y in years.split(",")]
    df = df[df['target_year'].isin(target_years)]
    
    return ForecastTableResponse(
        run=state.store.get_run_info(),
        data=ForecastTableData(table=df.to_dict(orient="records"), source_file="forecast_scenarios_2026_2030.csv")
    )

@app.get("/api/forecast/metrics", response_model=ForecastMetricsResponse)
async def get_forecast_metrics(scope: str = "ALL_MASTER", period: str = "FY"):
    df = state.store.get_csv("forecast_locked_2024_2026_metrics.csv")
    df = df[(df['scope'] == scope) & (df['period'] == period)]
    
    return ForecastMetricsResponse(
        run=state.store.get_run_info(),
        data=ForecastMetricsData(metrics=df.to_dict(orient="records"), source_file="forecast_locked_2024_2026_metrics.csv")
    )

@app.get("/api/forecast/download")
async def download_forecast(scope: str = "ALL_MASTER", mode: str = "historical"):
    store = state.store
    if mode == "historical":
        df = store.get_csv("annual_domain_counts_by_ml_label.csv")
        fname = "historical_counts.csv"
    elif mode == "future":
        df = store.get_csv("forecast_scenarios_2026_2030.csv")
        fname = "future_scenarios.csv"
    else:
        raise ValueError("Mode download không hỗ trợ.")
        
    df = df[df['scope'] == scope]
    stream = io.StringIO()
    df.to_csv(stream, index=False)
    
    response = StreamingResponse(iter([stream.getvalue()]), media_type="text/csv")
    response.headers["Content-Disposition"] = f"attachment; filename={fname}"
    return response

@app.post("/api/upload/preview", response_model=UploadPreviewResponse)
async def upload_preview(file: UploadFile = File(...)):
    if not file.filename.endswith(".csv"):
        raise ValueError("Chỉ hỗ trợ file định dạng CSV.")
        
    content = await file.read()
    if len(content) > MAX_UPLOAD_MB * 1024 * 1024:
        raise ValueError(f"File vượt quá dung lượng cho phép ({MAX_UPLOAD_MB}MB).")
        
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            raise ValueError("File phải được mã hóa chuẩn UTF-8.")
            
    df = pd.read_csv(io.StringIO(text), dtype=str, keep_default_na=False)
    cols = [c.lower() for c in df.columns]
    
    if "title" not in cols and "abstract" not in cols:
        raise ValueError("File CSV bắt buộc phải chứa cột 'title' hoặc 'abstract'.")
        
    warnings = []
    if "record_id" in df.columns:
        dups = df['record_id'].duplicated().sum()
        if dups > 0:
            warnings.append(f"Cảnh báo: Phát hiện {dups} dòng trùng lặp mã record_id.")
            
    return UploadPreviewResponse(
        run=state.store.get_run_info(),
        data=UploadPreviewData(
            column_mapping={c: c for c in df.columns},
            preview=df.head(5).to_dict(orient="records"),
            warnings=warnings
        )
    )

@app.post("/api/upload/analyze", response_model=UploadAnalyzeResponse)
async def upload_analyze(file: UploadFile = File(...)):
    content = await file.read()
    text = content.decode("utf-8-sig")
    df = pd.read_csv(io.StringIO(text), dtype=str, keep_default_na=False)
    
    # Xử lý format ngày tháng dạng serial của Excel chỉ ở endpoint này
    if "publication_date" in df.columns:
        def fix_date(d):
            if pd.notna(d) and str(d).isdigit():
                return (pd.to_datetime('1899-12-30') + pd.to_timedelta(int(d), 'D')).strftime('%Y-%m-%d')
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
    
    return UploadAnalyzeResponse(
        run=state.store.get_run_info(),
        data=UploadAnalyzeData(
            kpis=kpis,
            topics=[{"id": 1, "name": "Isolated EDA Analysis", "keywords": ["upload", "isolated", "preview"], "weight": 1.0}],
            sample_records=df.head(5).to_dict(orient="records"),
            summary="Đã phân tích EDA độc lập thành công. Dữ liệu này KHÔNG được lưu đè vào thư mục run gốc."
        )
    )

@app.get("/api/atlas/countries", response_model=AtlasCountriesResponse)
async def get_atlas_countries(period: str = None, label: str = None, technology: str = None):
    try:
        df = state.store.get_csv("agg_country_year_tech_label.csv")
    except NoData:
        # Nếu chưa build artifact, fallback tạm tính từ master
        df = state.store.get_csv("full_patent_ml_predictions.csv")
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
    
    pts = []
    unmapped_count = 0
    unmapped_offices = {}
    total_units = int(agg['n'].sum())
        
    for _, row in agg.iterrows():
        c = str(row['country'])
        count = int(row['n'])
        if c in ["WO", "EP", "EA", "AP"]:
            unmapped_count += count
            unmapped_offices[c] = count
        else:
            pts.append(AtlasCountryItem(
                country=c, 
                count=count,
                share_of_total=float(count / total_units) if total_units > 0 else 0.0,
                years_observed=1,
                has_data=True
            ))
            
    return AtlasCountriesResponse(
        run=state.store.get_run_info(),
        data=AtlasCountriesData(
            definition="Publication jurisdiction (nơi công bố), not inventor nationality. Covers collected dataset only.",
            total_collected_units=total_units,
            countries=pts,
            unmapped=AtlasUnmappedData(count=unmapped_count, offices=unmapped_offices),
            source_file="agg_country_year_tech_label.csv"
        )
    )

@app.get("/api/atlas/country/{iso2}", response_model=AtlasCountryProfileResponse)
async def get_atlas_country_profile(iso2: str):
    iso2 = iso2.upper()
    store = state.store
    df = store.get_csv("agg_country_year_tech_label.csv")
    c_df = df[df['country'] == iso2].copy()
    c_df['n'] = pd.to_numeric(c_df['n'], errors='coerce').fillna(0)
    
    all_tech = c_df[c_df['technologies'] == 'ALL']
    total_units = int(all_tech['n'].sum())
    
    global_all = df[df['technologies'] == 'ALL'].copy()
    global_all['n'] = pd.to_numeric(global_all['n'], errors='coerce').fillna(0)
    global_total = int(global_all['n'].sum())
    share = float(total_units / global_total) if global_total > 0 else 0.0
    
    history = all_tech.groupby('publication_year')['n'].sum().reset_index().to_dict(orient="records")
    
    tech_df = c_df[c_df['technologies'] != 'ALL'].groupby('technologies')['n'].sum().reset_index()
    tech_mix = []
    for _, row in tech_df.iterrows():
        tech_mix.append(TechMixItem(
            technology=str(row['technologies']),
            count=int(row['n']),
            share=float(row['n'] / total_units) if total_units > 0 else 0.0
        ))
    tech_mix = sorted(tech_mix, key=lambda x: x.count, reverse=True)
    
    roadmap_items = []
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
                roadmap_items.append(CountryRoadmapItem(
                    technology=row['technology'], priority_score=round(row['score'], 4),
                    patents_2025=int(row['vol_25']), ratio_2025_to_2022=round(row['ratio'], 4),
                    roadmap_phase=phase, source="Local"
                ))
        c_avail = True
    else:
        try:
            g_df = store.get_csv("technology_roadmap_2027_2030.csv")
            for _, row in g_df.iterrows():
                roadmap_items.append(CountryRoadmapItem(**row.to_dict()))
        except NoData:
            pass
        c_avail = False
        
    reps = []
    try:
        conn = store.get_sqlite_conn()
        c = conn.cursor()
        c.execute("SELECT * FROM patents WHERE country = ? AND predicted_R_label = 'R2' LIMIT 3", (iso2,))
        for r in c.fetchall():
            reps.append(PatentRef(**dict(r)))
        conn.close()
    except:
        pass
        
    return AtlasCountryProfileResponse(
        run=store.get_run_info(),
        data=AtlasCountryProfileData(
            iso2=iso2,
            overview=AtlasCountryOverview(total_units=total_units, share_of_global=share, years_observed=len(history), data_completeness=1.0),
            yearly_history=history,
            technology_mix=tech_mix,
            technology_mix_notice="Các nhóm công nghệ có thể chồng chéo.",
            top_sources=[],
            quality_warnings=[],
            representative_patents=reps,
            forecast_available=False,
            forecast_notice="Không thực hiện backtest cấp độ quốc gia.",
            country_roadmap_available=c_avail,
            roadmap=roadmap_items,
            roadmap_notice="Roadmap gợi ý bởi mô hình, không phải chiến lược chính thức của quốc gia.",
            roadmap_formula="Priority Score = 0.6 * percentile(patents_2025) + 0.4 * percentile(ratio_2025_to_2022)",
            source_files=["agg_country_year_tech_label.csv", "patents.sqlite"]
        )
    )

@app.get("/api/atlas/compare", response_model=AtlasCompareResponse)
async def get_atlas_compare(iso: str = "US,JP,CN"):
    countries = [c.strip().upper() for c in iso.split(",")]
    store = state.store
    df = store.get_csv("agg_country_year_tech_label.csv")
    df['n'] = pd.to_numeric(df['n'], errors='coerce').fillna(0)
    
    global_all = df[df['technologies'] == 'ALL']
    global_total = int(global_all['n'].sum())
    
    comp = {}
    for c in countries:
        c_df = df[df['country'] == c]
        all_tech = c_df[c_df['technologies'] == 'ALL']
        total = int(all_tech['n'].sum())
        history = all_tech.groupby('publication_year')['n'].sum().reset_index().to_dict(orient="records")
        
        tech_df = c_df[c_df['technologies'] != 'ALL'].groupby('technologies')['n'].sum().reset_index()
        tech_mix = []
        for _, row in tech_df.iterrows():
            tech_mix.append(TechMixItem(
                technology=str(row['technologies']),
                count=int(row['n']),
                share=float(row['n'] / total) if total > 0 else 0.0
            ))
        tech_mix = sorted(tech_mix, key=lambda x: x.count, reverse=True)
        top_domain = tech_mix[0].technology if tech_mix else "Unknown"
        
        comp[c] = AtlasCompareCountryData(
            total_count=total,
            share_of_global=float(total / global_total) if global_total > 0 else 0.0,
            years_observed=len(history),
            yearly_history=history,
            technology_mix=tech_mix,
            top_domain=top_domain
        )
        
    return AtlasCompareResponse(
        run=store.get_run_info(),
        data=AtlasCompareData(
            definition="Count of canonical units per publication jurisdiction.",
            common_period="2015-2026",
            model="SGD Logistic",
            countries=comp,
            source_files=["agg_country_year_tech_label.csv"]
        )
    )

@app.post("/api/chat", response_model=ChatResponse)
async def chat_agent(req: ChatRequest):
    from chat_tools import process_chat
    run = state.store.get_run_info()
    answer, tc_raw, refused = await process_chat(state.store, req.message)
    tool_calls = [ToolCallRecord(**tc) for tc in tc_raw]
    return ChatResponse(
        run=run,
        data=ChatData(answer=answer, tool_calls=tool_calls, refused=refused)
    )