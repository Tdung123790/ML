import argparse
import pandas as pd
import sqlite3
import json
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description="Build derived artifacts for a run folder.")
    parser.add_argument("--run", required=True, help="Run ID folder name")
    args = parser.parse_args()

    run_dir = Path(__file__).parent / "data" / "runs" / args.run
    if not run_dir.exists():
        print(f"Lỗi: Không tìm thấy thư mục run tại {run_dir}")
        return

    print("Building agg_source_year.csv...")
    master = pd.read_csv(run_dir / "patent_master_rebuilt_from_source.csv", dtype=str, keep_default_na=False)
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
    conn.execute('''
        CREATE VIRTUAL TABLE patents USING fts5(
            record_id UNINDEXED, 
            canonical_unit_id UNINDEXED, 
            title, 
            abstract, 
            publication_year UNINDEXED, 
            country UNINDEXED, 
            assignee, 
            patent_lookup_url UNINDEXED, 
            predicted_R_label UNINDEXED
        );
    ''')
    
    units = pd.read_csv(run_dir / "patent_unique_units.csv", dtype=str, keep_default_na=False)
    merged = pd.merge(units, preds[['canonical_unit_id', 'predicted_R_label']], on='canonical_unit_id', how='left')
    
    cols = ['record_id', 'canonical_unit_id', 'title', 'abstract', 'publication_year', 'country', 'assignee', 'patent_lookup_url', 'predicted_R_label']
    for c in cols:
        if c not in merged.columns:
            merged[c] = ""
            
    # Load qua bảng tạm để insert vào bảng ảo FTS5
    merged[cols].fillna("").to_sql('patents_temp', conn, if_exists='replace', index=False)
    conn.execute('INSERT INTO patents SELECT record_id, canonical_unit_id, title, abstract, publication_year, country, assignee, patent_lookup_url, predicted_R_label FROM patents_temp')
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
            
    me['artifacts_built_at'] = pd.Timestamp.utcnow().isoformat()
    
    with open(me_path, "w", encoding='utf-8') as f:
        json.dump(me, f, indent=2)
    print("Hoàn tất!")

if __name__ == "__main__":
    main()