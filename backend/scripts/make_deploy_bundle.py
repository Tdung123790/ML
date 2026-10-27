"""
Build a slim, GitHub-safe copy of a run folder for deployment.
 
The API only needs a small part of the notebook results. The big files (raw master CSV,
full unique-units CSV with abstracts, the full SQLite index) are slimmed or skipped so that
every file stays below GitHub's 100 MB limit.
 
Usage (from the backend/ folder):
  python scripts/make_deploy_bundle.py --run run_20261025
  python scripts/make_deploy_bundle.py --run run_20261025 --abstract-chars 300
 
Output: backend/deploy_data/runs/<run>/   (commit this folder)
On the server set:  RUNS_SUBDIR=deploy_data/runs   ACTIVE_RUN=<run>
"""
import argparse
import shutil
import sqlite3
import sys
from pathlib import Path
 
import pandas as pd
 
BACKEND = Path(__file__).resolve().parent.parent
 
# Small files copied unchanged.
COPY_FILES = [
    "run_manifest.json", "manifest_extra.json", "coder_metrics.json",
    "classifier_locked_test_metrics.json", "selected_classifier.joblib",
    "forecast_locked_domain_errors.csv", "forecast_scenarios_2026_2030.csv",
    "forecast_locked_2024_2026_metrics.csv", "annual_domain_counts_by_ml_label.csv",
    "agg_country_year_tech_label.csv", "agg_source_year.csv",
    "round1_5_classifier_models.csv", "round2_5_hyperparameter_configs.csv",
    "round3_5_NMF_topic_counts.csv", "original_codebook.csv",
    "classifier_locked_confusion_matrix.csv", "classifier_locked_classification_report.csv",
    "classifier_locked_test_predictions.csv", "technology_roadmap_2027_2030.csv",
    "selected_nmf_topics.csv", "selected_nmf_assignments_sample.csv",
    "eda_monthly_counts.csv", "eda_unique_by_year.csv", "eda_source_provenance.csv",
    "eda_missingness.csv", "eda_countries.csv", "data_quality_audit.csv",
]
 
# Columns the API reads from the big files.
UNITS_COLS = ["record_id", "canonical_unit_id", "country", "publication_date", "publication_year",
              "title", "abstract", "assignee", "source_systems", "temporal_qc_flags", "patent_lookup_url"]
PRED_COLS = ["record_id", "canonical_unit_id", "publication_year", "publication_date", "country",
             "predicted_R_label", "technologies"]
FTS_COLS = ["record_id", "canonical_unit_id", "title", "abstract", "publication_year", "publication_date",
            "country", "assignee", "source_systems", "predicted_R_label", "patent_lookup_url"]
CHUNK = 50_000
 
 
def header(path: Path) -> list:
    return list(pd.read_csv(path, nrows=0, dtype=str).columns)
 
 
def slim_units(src: Path, dst: Path, abstract_chars: int) -> None:
    """Keep only the used columns. The abstract is replaced by a '1' flag (non-empty) or ''."""
    cols = [c for c in UNITS_COLS if c in header(src)]
    first = True
    for chunk in pd.read_csv(src, usecols=cols, dtype=str, keep_default_na=False, chunksize=CHUNK):
        if "abstract" in chunk.columns:
            nonempty = chunk["abstract"].ne("")
            chunk["abstract"] = nonempty.map({True: "1", False: ""})
        chunk.to_csv(dst, mode="w" if first else "a", header=first, index=False)
        first = False
 
 
def slim_predictions(src: Path, dst: Path) -> None:
    cols = [c for c in PRED_COLS if c in header(src)]
    first = True
    for chunk in pd.read_csv(src, usecols=cols, dtype=str, keep_default_na=False, chunksize=CHUNK):
        chunk.to_csv(dst, mode="w" if first else "a", header=first, index=False)
        first = False
 
 
def build_sqlite(master: Path, preds: Path, dst: Path, abstract_chars: int) -> int:
    labels = pd.read_csv(preds, usecols=["canonical_unit_id", "predicted_R_label"], dtype=str,
                         keep_default_na=False)
    label_map = dict(zip(labels["canonical_unit_id"], labels["predicted_R_label"]))
 
    if dst.exists():
        dst.unlink()
    conn = sqlite3.connect(dst)
    defs = ", ".join(c if c in ("title", "abstract") else f"{c} UNINDEXED" for c in FTS_COLS)
    conn.execute(f"CREATE VIRTUAL TABLE patents USING fts5({defs})")
 
    have = header(master)
    use = [c for c in FTS_COLS if c in have]
    placeholders = ", ".join("?" for _ in FTS_COLS)
    total = 0
    for chunk in pd.read_csv(master, usecols=use, dtype=str, keep_default_na=False, chunksize=CHUNK):
        chunk["predicted_R_label"] = chunk["canonical_unit_id"].map(label_map).fillna("")
        if "abstract" in chunk.columns:
            chunk["abstract"] = chunk["abstract"].str.slice(0, abstract_chars) if abstract_chars > 0 else ""
        for col in FTS_COLS:
            if col not in chunk.columns:
                chunk[col] = ""
        rows = chunk[FTS_COLS].values.tolist()
        conn.executemany(f"INSERT INTO patents ({', '.join(FTS_COLS)}) VALUES ({placeholders})", rows)
        total += len(rows)
    conn.commit()
    conn.execute("INSERT INTO patents(patents) VALUES('optimize')")
    conn.commit()
    conn.execute("VACUUM")
    conn.close()
    return total
 
 
def main() -> int:
    ap = argparse.ArgumentParser(description="Build a slim deploy bundle from a run folder.")
    ap.add_argument("--run", required=True, help="Run folder name under --runs-dir")
    ap.add_argument("--runs-dir", default=str(BACKEND / "data" / "runs"))
    ap.add_argument("--out-dir", default=str(BACKEND / "deploy_data" / "runs"))
    ap.add_argument("--abstract-chars", type=int, default=0,
                    help="Characters of each abstract kept in the search index (0 = titles only)")
    ap.add_argument("--max-mb", type=float, default=95.0, help="Fail if any output file is larger")
    args = ap.parse_args()
 
    src = Path(args.runs_dir) / args.run
    dst = Path(args.out_dir) / args.run
    if not src.exists():
        print(f"Run folder not found: {src}")
        return 1
    dst.mkdir(parents=True, exist_ok=True)
 
    missing = []
    for name in COPY_FILES:
        if (src / name).exists():
            shutil.copy2(src / name, dst / name)
        else:
            missing.append(name)
 
    for name in ("patent_unique_units.csv", "full_patent_ml_predictions.csv", "patent_master_rebuilt_from_source.csv"):
        if not (src / name).exists():
            print(f"Missing required source file: {name}")
            return 1
 
    print("Slimming patent_unique_units.csv ...")
    slim_units(src / "patent_unique_units.csv", dst / "patent_unique_units.csv", args.abstract_chars)
    print("Slimming full_patent_ml_predictions.csv ...")
    slim_predictions(src / "full_patent_ml_predictions.csv", dst / "full_patent_ml_predictions.csv")
    print("Building patents.sqlite ...")
    rows = build_sqlite(src / "patent_master_rebuilt_from_source.csv", dst / "full_patent_ml_predictions.csv",
                        dst / "patents.sqlite", args.abstract_chars)
    print(f"  rows indexed: {rows}")
 
    print("\nOutput files:")
    too_big = []
    for f in sorted(dst.iterdir(), key=lambda p: p.stat().st_size, reverse=True):
        mb = f.stat().st_size / (1024 * 1024)
        flag = "  <-- over limit" if mb > args.max_mb else ("  (large)" if mb > 50 else "")
        print(f"  {mb:8.1f} MB  {f.name}{flag}")
        if mb > args.max_mb:
            too_big.append(f.name)
    total = sum(f.stat().st_size for f in dst.iterdir()) / (1024 * 1024)
    print(f"\nTotal: {total:.1f} MB -> {dst}")
    if missing:
        print("\nWarning, not found in the source run (the API may need them): " + ", ".join(missing))
    if too_big:
        print("\nFiles over the limit (GitHub rejects files above 100 MB): " + ", ".join(too_big))
        return 2
    return 0
 
 
if __name__ == "__main__":
    sys.exit(main())
 