import argparse
import pandas as pd
import sqlite3
import json
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description="Build derived artifacts for a run folder.")
    parser.add_argument("--run", required=False, help="Run ID folder name")
    parser.add_argument("--dir", required=False, help="Explicit directory path")
    args = parser.parse_args()

    if args.dir:
        run_dir = Path(args.dir)
    elif args.run:
        run_dir = Path(__file__).parent / "data" / "runs" / args.run
    else:
        print("Error: Must provide --run or --dir")
        return

    if not run_dir.exists():
        print(f"Error: Run directory not found at {run_dir}")
        return

    print("Building agg_source_year.csv...")
    master = pd.read_csv(run_dir / "patent_master_rebuilt_from_source.csv", dtype=str, keep_default_na=False)
    
    raw_records = len(master)
    valid_mask = (master.get('title', pd.Series(dtype=str)) != "") & \
                 (master.get('abstract', pd.Series(dtype=str)) != "") & \
                 (master.get('publication_date', pd.Series(dtype=str)) != "")
    completeness_share = float(valid_mask.sum() / raw_records) if raw_records > 0 else 0.0

    agg_source = master.groupby(['source_systems', 'publication_year']).size().reset_index(name='n')
    agg_source.to_csv(run_dir / "agg_source_year.csv", index=False)
    print(f"  -> Rows: {len(agg_source)}")

    print("Building agg_country_year_tech_label.csv...")
    preds = pd.read_csv(run_dir / "full_patent_ml_predictions.csv", dtype=str, keep_default_na=False)
    
    # Tách chuỗi technologies (phân cách bởi " | ")
    preds['technologies'] = preds['technologies'].apply(lambda x: x.split(" | ") if x else [])
    preds_exp = preds.explode('technologies')
    preds_exp = preds_exp[preds_exp['technologies'] != ""]
    
    # Gom nhóm theo từng technology
    agg_tech = preds_exp.groupby(['country', 'publication_year', 'technologies', 'predicted_R_label']).size().reset_index(name='n')
    
    # Tạo row "ALL" cho tổng hợp công nghệ
    agg_all = preds.groupby(['country', 'publication_year', 'predicted_R_label']).size().reset_index(name='n')
    agg_all['technologies'] = 'ALL'
    
    agg_final = pd.concat([agg_tech, agg_all], ignore_index=True)
    agg_final.to_csv(run_dir / "agg_country_year_tech_label.csv", index=False)
    print(f"  -> Rows: {len(agg_final)}")

    print("Building patents.sqlite (FTS5)...")
    db_path = run_dir / "patents.sqlite"
    if db_path.exists():
        db_path.unlink()
    
    conn = sqlite3.connect(db_path)
    
    # Lấy master đã load ở trên thay vì units để đáp ứng /api/patents/{record_id}
    merged = pd.merge(master, preds[['canonical_unit_id', 'predicted_R_label']], on='canonical_unit_id', how='left')
    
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
            
    # Load qua bảng tạm để insert vào bảng ảo FTS5
    merged.fillna("").to_sql('patents_temp', conn, if_exists='replace', index=False)
    
    cols_insert = ", ".join(all_cols)
    conn.execute(f'INSERT INTO patents SELECT {cols_insert} FROM patents_temp')
    conn.execute('DROP TABLE patents_temp')
    conn.commit()
    print(f"  -> Rows indexed: {len(merged)}")
    conn.close()

    print("Updating manifest_extra.json...")
    me_path = run_dir / "manifest_extra.json"
    me = {}
    if me_path.exists():
        with open(me_path, "r", encoding='utf-8') as f:
            me = json.load(f)
            
    me['completeness_share'] = completeness_share
    me['artifacts_built_at'] = pd.Timestamp.now(tz="UTC").isoformat()
    
    with open(me_path, "w", encoding='utf-8') as f:
        json.dump(me, f, indent=2)
    print("Done!")

if __name__ == "__main__":
    main()