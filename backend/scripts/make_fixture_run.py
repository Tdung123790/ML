import os
import json
import random
import sqlite3
import joblib
import numpy as np
import pandas as pd
from pathlib import Path
from sklearn.pipeline import Pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import SGDClassifier

def main(output_dir=None):
    if output_dir:
        base_dir = Path(output_dir)
    else:
        run_id = "fixture"
        base_dir = Path(__file__).parent.parent / "data" / "runs" / run_id
    base_dir.mkdir(parents=True, exist_ok=True)
    
    random.seed(42)
    np.random.seed(42)
    
    domains = [
        "Recommendation & Personalization", "Pricing & Promotions",
        "Search & Discovery", "Generative & Conversational AI",
        "Trust, Fraud & Payments", "Intelligent Logistics & Inventory",
        "Immersive & Virtual Commerce", "Marketing & Customer Analytics"
    ]
    
    # 1. Forecast errors & metrics (Match Mathematical Invariant)
    f_errors = []
    for year in [2024, 2025, 2026]:
        periods = ["FY", "JAN_AUG"]
        for p in periods:
            for d in domains:
                actual = random.randint(50, 1000)
                if p == "JAN_AUG" and year == 2026:
                    # Intentionally create large errors for negative R2
                    pred = actual + random.randint(500, 1000)
                else:
                    pred = actual + random.randint(-50, 50)
                f_errors.append({
                    "scope": "ALL_MASTER", "period": p, "test_year": year,
                    "domain": d, "actual": float(actual), "prediction": float(pred), "abs_error": float(abs(actual - pred))
                })
    df_err = pd.DataFrame(f_errors)
    df_err.to_csv(base_dir / "forecast_locked_domain_errors.csv", index=False)
    
    metrics = []
    for (s, p, y), g in df_err.groupby(['scope', 'period', 'test_year']):
        sse = ((g['actual'] - g['prediction'])**2).sum()
        sst = ((g['actual'] - g['actual'].mean())**2).sum()
        r2 = 1 - (sse / sst) if sst != 0 else 0.0
        mae = g['abs_error'].mean()
        rmse = float(np.sqrt(sse / len(g)))
        metrics.append({
            "scope": s, "period": p, "test_year": y, "locked_model": "Naive last-year",
            "R2": r2, "MAE": mae, "RMSE": rmse, "n_domains": 8
        })
    pd.DataFrame(metrics).to_csv(base_dir / "forecast_locked_2024_2026_metrics.csv", index=False)
    
    # 2. Classifier confusion & metrics (Khớp Invariant: trace = 206, n = 303)
    conf_data = [
        ["actual_R0", 53, 1, 11],
        ["actual_R1", 17, 16, 37],
        ["actual_R2", 10, 21, 137]
    ]
    pd.DataFrame(conf_data, columns=["", "pred_R0", "pred_R1", "pred_R2"]).to_csv(
        base_dir / "classifier_locked_confusion_matrix.csv", index=False
    )
    acc = 206 / 303
    
    cm = np.array([[53, 1, 11], [17, 16, 37], [10, 21, 137]])
    f1s = []
    for i in range(3):
        tp = cm[i, i]
        fp = cm[:, i].sum() - tp
        fn = cm[i, :].sum() - tp
        p = tp / (tp + fp) if (tp + fp) > 0 else 0
        r = tp / (tp + fn) if (tp + fn) > 0 else 0
        f1s.append(2 * p * r / (p + r) if (p + r) > 0 else 0)
    macro_f1 = float(np.mean(f1s))
    
    classifier_meta = {
        "selected_classifier": "SGD Logistic",
        "selected_configuration": "word_1_2_stronger",
        "n_train_through_2023": 603,
        "n_test_from_2024": 303,
        "test_accuracy": acc,
        "test_macro_F1": macro_f1,
        "training_policy": "Only agreed coder labels; no adjudication; 2024+ holdout never used to select model"
    }
    with open(base_dir / "classifier_locked_test_metrics.json", "w", encoding="utf-8") as f:
        json.dump(classifier_meta, f, indent=2)

    # 3. Phân bổ quốc gia để test Atlas: US >= 200, JP < 200, EP/WO unmapped
    country_alloc = ["US"] * 215 + ["JP"] * 45 + ["CN"] * 25 + ["EP"] * 15 + ["WO"] * 3
    years_pool = [2015, 2018, 2020, 2022, 2024, 2025, 2026]
    
    records = []
    for i in range(303):
        c_code = country_alloc[i]
        pub_year = str(years_pool[i % len(years_pool)])
        records.append({
            "record_id": f"WIPO:US{1000 + i}",
            "canonical_unit_id": f"WIPO_APP:US{1000 + i}",
            "record_scope": "WIPO_APPLICATION_PUBLICATION",
            "publication_year": pub_year,
            "publication_date": f"{pub_year}-06-15",
            "country": c_code,
            "title": f"Machine Learning Method and System for Commerce Node {i}",
            "abstract": f"A computer-implemented method for intelligent recommendation and automated inventory routing {i}.",
            "assignee": "Tech Global Inc",
            "source_systems": "WIPO+USPTO" if c_code == "US" else "WIPO",
            "patent_lookup_url": f"https://patents.google.com/?q=US{1000 + i}"
        })
    df_master = pd.DataFrame(records)
    df_master.to_csv(base_dir / "patent_master_rebuilt_from_source.csv", index=False)
    df_master.to_csv(base_dir / "patent_unique_units.csv", index=False)
    
    # 4. Predictions & Annual Domains
    preds = []
    domain_counts = []
    for idx, row in df_master.iterrows():
        # Đảm bảo phân bổ đều công nghệ để test Atlas
        techs = [domains[idx % len(domains)], domains[(idx + 1) % len(domains)]]
        preds.append({
            "record_id": row["record_id"],
            "canonical_unit_id": row["canonical_unit_id"],
            "publication_year": row["publication_year"],
            "publication_date": row["publication_date"],
            "country": row["country"],
            "title": row["title"],
            "predicted_R_label": "R2" if idx % 2 == 0 else ("R1" if idx % 3 == 0 else "R0"),
            "technologies": " | ".join(techs)
        })
    df_preds = pd.DataFrame(preds)
    df_preds.to_csv(base_dir / "full_patent_ml_predictions.csv", index=False)
    
    for y in ["2015", "2018", "2020", "2022", "2024", "2025", "2026"]:
        periods = ["FY", "JAN_AUG"]
        for p in periods:
            for d in domains:
                domain_counts.append({
                    "scope": "ALL_MASTER", "period": p, "year": y,
                    "domain": d, "n_patents": random.randint(10, 100)
                })
    pd.DataFrame(domain_counts).to_csv(base_dir / "annual_domain_counts_by_ml_label.csv", index=False)
    
    # 5. Sinh agg_country_year_tech_label.csv
    preds_copy = df_preds.copy()
    preds_copy['tech_list'] = preds_copy['technologies'].apply(lambda x: x.split(" | ") if x else [])
    preds_exp = preds_copy.explode('tech_list')
    preds_exp = preds_exp[preds_exp['tech_list'] != ""]
    
    agg_tech = preds_exp.groupby(['country', 'publication_year', 'tech_list', 'predicted_R_label']).size().reset_index(name='n')
    agg_tech.rename(columns={'tech_list': 'technologies'}, inplace=True)
    
    agg_all = preds_copy.groupby(['country', 'publication_year', 'predicted_R_label']).size().reset_index(name='n')
    agg_all['technologies'] = 'ALL'
    
    agg_final = pd.concat([agg_tech, agg_all], ignore_index=True)
    agg_final.to_csv(base_dir / "agg_country_year_tech_label.csv", index=False)

    # 6. NMF Topics & Selection Score
    nmf_counts = [
        {"n_topics": "6", "ARI_two_seeds": "0.932989", "topic_diversity": "0.95", "selection_score": "0.939793", "reconstruction_error": "48.59"},
        {"n_topics": "8", "ARI_two_seeds": "0.700511", "topic_diversity": "0.925", "selection_score": "0.790306", "reconstruction_error": "48.35"}
    ]
    pd.DataFrame(nmf_counts).to_csv(base_dir / "round3_5_NMF_topic_counts.csv", index=False)
    
    nmf_topics = [
        {"topic_id": 1, "top_terms": "recommendation, personalization, user, preference, item, neural, collaborative, ranking"},
        {"topic_id": 2, "top_terms": "pricing, discount, dynamic pricing, elasticity, promotion, demand, auction, optimal"},
        {"topic_id": 3, "top_terms": "search, discovery, query, ranking, semantic, retrieval, relevance, index"},
        {"topic_id": 4, "top_terms": "generative, llm, prompt, conversational, dialogue, agent, assistant, text"},
        {"topic_id": 5, "top_terms": "fraud, payment, transaction, trust, risk, security, detection, anomaly"},
        {"topic_id": 6, "top_terms": "logistics, inventory, warehouse, routing, supply chain, delivery, order, stock"}
    ]
    pd.DataFrame(nmf_topics).to_csv(base_dir / "selected_nmf_topics.csv", index=False)
    
    nmf_assignments = []
    for _, row in df_master.head(200).iterrows():
        nmf_assignments.append({
            "canonical_unit_id": row["canonical_unit_id"],
            "publication_year": row["publication_year"],
            "topic_id": random.randint(1, 6)
        })
    pd.DataFrame(nmf_assignments).to_csv(base_dir / "selected_nmf_assignments_sample.csv", index=False)

    # 7. Classifier Leaderboard, Tuning & Holdout Predictions
    pd.DataFrame([
        {"model": "SGD Logistic", "macro_F1_2023": "0.7928", "accuracy_2023": "0.848"},
        {"model": "Linear SVM", "macro_F1_2023": "0.7831", "accuracy_2023": "0.840"},
        {"model": "Ridge Classifier", "macro_F1_2023": "0.7712", "accuracy_2023": "0.835"},
        {"model": "Logistic Regression", "macro_F1_2023": "0.7850", "accuracy_2023": "0.842"},
        {"model": "Complement NB", "macro_F1_2023": "0.7120", "accuracy_2023": "0.780"}
    ]).to_csv(base_dir / "round1_5_classifier_models.csv", index=False)

    pd.DataFrame([
        {"config": "word_1_2_stronger", "macro_F1_2023": "0.8011469", "accuracy_2023": "0.856"},
        {"config": "word_1_2", "macro_F1_2023": "0.7928228", "accuracy_2023": "0.848"},
        {"config": "word_1_1", "macro_F1_2023": "0.7750000", "accuracy_2023": "0.832"}
    ]).to_csv(base_dir / "round2_5_hyperparameter_configs.csv", index=False)

    pd.DataFrame([
        {"": "R0", "precision": "0.6883", "recall": "0.8153", "f1-score": "0.7464", "support": "65.0"},
        {"": "R1", "precision": "0.3902", "recall": "0.2285", "f1-score": "0.2882", "support": "70.0"},
        {"": "R2", "precision": "0.7326", "recall": "0.8154", "f1-score": "0.7718", "support": "168.0"}
    ]).to_csv(base_dir / "classifier_locked_classification_report.csv", index=False)

    pred_pairs = (
        [("R0", "R0")] * 53 + [("R0", "R1")] * 1 + [("R0", "R2")] * 11 +
        [("R1", "R0")] * 17 + [("R1", "R1")] * 16 + [("R1", "R2")] * 37 +
        [("R2", "R0")] * 10 + [("R2", "R1")] * 21 + [("R2", "R2")] * 137
    )
    test_preds = []
    for idx, (act, pr) in enumerate(pred_pairs):
        test_preds.append({
            "record_id": f"TEST:{1000 + idx}",
            "publication_year": "2024" if idx % 2 == 0 else "2025",
            "RELEVANCE_R0_R1_R2_R9_1": act,
            "prediction": pr
        })
    pd.DataFrame(test_preds).to_csv(base_dir / "classifier_locked_test_predictions.csv", index=False)

    pd.DataFrame([
        {"MÃ": "R0", "NHÃN / CỜ": "Không đủ bằng chứng", "QUY TẮC THỰC HIỆN": "Không tìm thấy AI hoặc Commerce rõ rệt", "GIỚI HẠN": "Chỉ gợi ý tự động"},
        {"MÃ": "R1", "NHÃN / CỜ": "Có liên quan nhưng chưa đủ bằng chứng", "QUY TẮC THỰC HIỆN": "AI hoặc E-Commerce xuất hiện rời rạc", "GIỚI HẠN": "Không ép R1 lên R2"},
        {"MÃ": "R2", "NHÃN / CỜ": "AI-Commerce trực tiếp", "QUY TẮC THỰC HIỆN": "AI áp dụng trực tiếp trong quy trình thương mại", "GIỚI HẠN": "Chỉ gợi ý tự động"}
    ]).to_csv(base_dir / "original_codebook.csv", index=False)

    # 8. Huấn luyện mô hình
    pipeline = Pipeline([
        ('vectorizer', TfidfVectorizer()),
        ('classifier', SGDClassifier(loss='log_loss', random_state=42))
    ])
    pipeline.fit(
        ["ai recommender for retail product catalog", "hardware device battery storage", "conversational shopping assistant"],
        ["R2", "R0", "R1"]
    )
    joblib.dump(pipeline, base_dir / "selected_classifier.joblib")

    # 9. Data Quality, Manifest
    pd.DataFrame([
        {"metric": "source_wipo_rows", "observed": 303, "expected": 303, "pass": "True"}
    ]).to_csv(base_dir / "data_quality_audit.csv", index=False)
    
    with open(base_dir / "run_manifest.json", "w", encoding="utf-8") as f:
        json.dump({
            "source_sha256": {"WIPO": "demo", "USPTO": "demo", "BIGQUERY": "demo"},
            "dataset_id": "demo_dataset",
            "n_source_master_rows": 303,
            "n_unique_units": 303,
            "coder_metrics": {"label_status": "CLEAN_DEMO"},
            "classifier_test": classifier_meta,
            "scope_warning": "ML_R2 labels are predicted."
        }, f, indent=2)
        
    with open(base_dir / "manifest_extra.json", "w", encoding="utf-8") as f:
        json.dump({"is_demo": True}, f, indent=2)

    with open(base_dir / "coder_metrics.json", "w", encoding="utf-8") as f:
        json.dump({
            "n_overlap": 1000,
            "agreement_rate": 0.906,
            "cohen_kappa": 0.857,
            "disagreements": 94,
            "simulated_marker_rows": 0,
            "label_status": "CLEAN_DEMO"
        }, f, indent=2)

    # 10. EDA Auxiliary CSVs & Roadmap
    pd.DataFrame([{"field": "title", "missing_n": "0", "missing_pct": "0.0"}]).to_csv(base_dir / "eda_missingness.csv", index=False)
    pd.DataFrame([{"source_systems": "WIPO+USPTO", "n": "303"}]).to_csv(base_dir / "eda_source_provenance.csv", index=False)
    
    y_counts = df_master.groupby('publication_year').size().reset_index(name='n_unique_units')
    y_counts.to_csv(base_dir / "eda_unique_by_year.csv", index=False)
    
    m_counts = []
    for y in [2015, 2018, 2020, 2022, 2024, 2025, 2026]:
        for m in range(1, 13):
            if y == 2026 and m > 8:
                continue
            m_counts.append({"year": y, "month": m, "n_units": random.randint(5, 50)})
    pd.DataFrame(m_counts).to_csv(base_dir / "eda_monthly_counts.csv", index=False)
    
    c_counts = df_master.groupby('country').size().reset_index(name='n_unique_units')
    c_counts.to_csv(base_dir / "eda_countries.csv", index=False)

    pd.DataFrame([{"scope": "ALL_MASTER", "period": "FY", "model": "Naive last-year", "dev_MSE_2020_2023": "5341.0"}]).to_csv(base_dir / "round4_5_forecasting_models.csv", index=False)
    
    scenarios = []
    for d in domains:
        for sc in ["low", "base", "high"]:
            for y in [2026, 2027, 2028, 2029, 2030]:
                scenarios.append({
                    "scope": "ALL_MASTER", "target_year": y, "domain": d,
                    "scenario": sc, "forecast": 100.0, "method": "Naive last-year",
                    "status": "SCENARIO_NOT_VALIDATED_OUT_OF_SAMPLE"
                })
    pd.DataFrame(scenarios).to_csv(base_dir / "forecast_scenarios_2026_2030.csv", index=False)

    pd.DataFrame([
        {"technology": d, "priority_score": str(round(0.95 - idx*0.05, 3)), "patents_2025": str(150 - idx*10), "ratio_2025_to_2022": str(round(2.0 - idx*0.15, 2)), "roadmap_phase": "2027 validate" if idx < 3 else ("2028 pilot" if idx < 6 else "2029-2030 monitor"), "source": "Demo"}
        for idx, d in enumerate(domains)
    ]).to_csv(base_dir / "technology_roadmap_2027_2030.csv", index=False)

    agg_source = df_master.groupby(['source_systems', 'publication_year']).size().reset_index(name='n')
    agg_source.to_csv(base_dir / "agg_source_year.csv", index=False)

    # 11. DB SQLite FTS5
    db_path = base_dir / "patents.sqlite"
    if db_path.exists():
        db_path.unlink()
    conn = sqlite3.connect(db_path)
    
    merged = pd.merge(df_master, df_preds[['canonical_unit_id', 'predicted_R_label']], on='canonical_unit_id', how='left')
    
    all_cols = list(merged.columns)
    fts_cols = []
    for c in all_cols:
        if c in ['title', 'abstract']:
            fts_cols.append(f"{c}")
        else:
            fts_cols.append(f"{c} UNINDEXED")
            
    fts_cols_str = ",\n            ".join(fts_cols)
    
    conn.execute(f'''
        CREATE VIRTUAL TABLE patents USING fts5(
            {fts_cols_str}
        );
    ''')

    merged.fillna("").to_sql('patents_temp', conn, if_exists='replace', index=False)
    
    cols_insert = ", ".join(all_cols)
    conn.execute(f'INSERT INTO patents SELECT {cols_insert} FROM patents_temp')
    conn.execute('DROP TABLE patents_temp')
    conn.commit()
    conn.close()

    print(f"Successfully created fixture run at: {base_dir}")

if __name__ == "__main__":
    main()