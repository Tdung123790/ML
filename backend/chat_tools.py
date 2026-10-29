import re
import json
import pandas as pd
from typing import Dict, Any, List, Tuple, Optional
import time
import logging
import config
from store import RunStore, NoData, build_country_profile

# ==========================================
# 13 Whitelisted read-only tools
# ==========================================

def tool_get_run_info(store: RunStore) -> Dict[str, Any]:
    manifest = store.get_json("run_manifest.json")
    return {
        "data": manifest,
        "source_file": "run_manifest.json",
        "row_count": len(manifest)
    }

def tool_get_codebook(store: RunStore) -> Dict[str, Any]:
    df = store.get_csv("original_codebook.csv")
    records = df.to_dict(orient="records")
    return {
        "data": records,
        "source_file": "original_codebook.csv",
        "row_count": len(records)
    }

def tool_compare_models(store: RunStore) -> Dict[str, Any]:
    df = store.get_csv("round1_5_classifier_models.csv")
    records = df.to_dict(orient="records")
    return {
        "data": records,
        "source_file": "round1_5_classifier_models.csv",
        "row_count": len(records)
    }

def tool_get_holdout_metrics(store: RunStore) -> Dict[str, Any]:
    data = store.get_json("classifier_locked_test_metrics.json")
    return {
        "data": data,
        "source_file": "classifier_locked_test_metrics.json",
        "row_count": len(data)
    }

def tool_get_confusion_matrix(store: RunStore) -> Dict[str, Any]:
    df = store.get_csv("classifier_locked_confusion_matrix.csv")
    records = df.to_dict(orient="records")
    return {
        "data": records,
        "source_file": "classifier_locked_confusion_matrix.csv",
        "row_count": len(records)
    }

def tool_explain_negative_r2(store: RunStore, target_year: str, target_period: str) -> Dict[str, Any]:
    df = store.get_csv("forecast_locked_domain_errors.csv", copy=True)
    df['actual'] = pd.to_numeric(df['actual'], errors='coerce')
    df['prediction'] = pd.to_numeric(df['prediction'], errors='coerce')
    
    df_target = df[(df['test_year'] == target_year) & (df['period'] == target_period)]
    if df_target.empty:
        return {"data": {}, "source_file": "forecast_locked_domain_errors.csv", "row_count": 0}
        
    sse = float(((df_target['actual'] - df_target['prediction'])**2).sum())
    sst = float(((df_target['actual'] - df_target['actual'].mean())**2).sum())
    r2 = float(1 - (sse / sst)) if sst != 0 else 0.0
    
    n_domains = len(df_target)
    over_forecast_count = int((df_target['prediction'] > df_target['actual']).sum())
    under_forecast_count = int((df_target['prediction'] < df_target['actual']).sum())
    
    res = {
        "scope": df_target.iloc[0]['scope'],
        "period": target_period,
        "test_year": target_year,
        "SSE": round(sse, 2),
        "SST": round(sst, 2),
        "R2": round(r2, 4),
        "n_domains": n_domains,
        "over_forecast_domains": over_forecast_count,
        "under_forecast_domains": under_forecast_count
    }
    return {
        "data": res,
        "source_file": "forecast_locked_domain_errors.csv",
        "row_count": n_domains
    }

def tool_get_forecast(store: RunStore, scope: str = "ALL_MASTER", year: Optional[str] = None) -> Dict[str, Any]:
    df = store.get_csv("forecast_scenarios_2026_2030.csv")
    df = df[df['scope'] == scope]
    if year:
        df = df[df['target_year'] == str(year)]
    records = df.to_dict(orient="records")
    return {
        "data": records,
        "source_file": "forecast_scenarios_2026_2030.csv",
        "row_count": len(records)
    }

def tool_get_forecast_errors(store: RunStore, scope: str = "ALL_MASTER", year: Optional[str] = None) -> Dict[str, Any]:
    df = store.get_csv("forecast_locked_domain_errors.csv")
    df = df[df['scope'] == scope]
    if year:
        df = df[df['test_year'] == str(year)]
    records = df.to_dict(orient="records")
    return {
        "data": records,
        "source_file": "forecast_locked_domain_errors.csv",
        "row_count": len(records)
    }

def tool_get_roadmap(store: RunStore) -> Dict[str, Any]:
    df = store.get_csv("technology_roadmap_2027_2030.csv")
    records = df.to_dict(orient="records")
    return {
        "data": records,
        "source_file": "technology_roadmap_2027_2030.csv",
        "row_count": len(records)
    }

def tool_get_topics(store: RunStore) -> Dict[str, Any]:
    df = store.get_csv("selected_nmf_topics.csv")
    records = df.to_dict(orient="records")
    return {
        "data": records,
        "source_file": "selected_nmf_topics.csv",
        "row_count": len(records)
    }

def tool_search_patents(store: RunStore, q: str = "", country: Optional[str] = None, year: Optional[str] = None, limit: int = 5) -> Dict[str, Any]:
    conn = store.get_sqlite_conn()
    try:
        cursor = conn.cursor()
        where = []
        params = []
        
        tokens = []
        if q:
            tokens = [t for t in re.sub(r'[^a-zA-Z0-9\s]', ' ', q).split() if t]
            if tokens:
                safe_q = " ".join([f'"{t}"' for t in tokens])
                where.append("patents MATCH ?")
                params.append(safe_q)
                
        if country:
            where.append("country = ?")
            params.append(country)
        if year:
            where.append("publication_year = ?")
            params.append(year)
            
        clause = " WHERE " + " AND ".join(where) if where else ""
        sql = f"SELECT record_id, canonical_unit_id, title, publication_year, country, predicted_R_label, patent_lookup_url FROM patents{clause}"
        
        if q and tokens:
            sql += " ORDER BY rank"
            
        sql += " LIMIT ?"
        params.append(limit)
        
        cursor.execute(sql, params)
        rows = [dict(r) for r in cursor.fetchall()]
    finally:
        conn.close()
        
    return {
        "data": rows,
        "source_file": "patents.sqlite",
        "row_count": len(rows)
    }

def tool_get_country_profile(store: RunStore, iso2: str) -> Dict[str, Any]:
    try:
        res = build_country_profile(store, iso2)
        return {
            "data": res,
            "source_file": "agg_country_year_tech_label.csv",
            "row_count": len(res.get("technology_mix", []))
        }
    except NoData:
        return {
            "data": {},
            "source_file": "agg_country_year_tech_label.csv",
            "row_count": 0
        }

def tool_compare_countries(store: RunStore, iso_list: List[str]) -> Dict[str, Any]:
    isos = [c.upper().strip() for c in iso_list]
    df = store.get_csv("agg_country_year_tech_label.csv", copy=True)
    df['n'] = pd.to_numeric(df['n'], errors='coerce').fillna(0)
    res = {}
    for iso in isos:
        c_df = df[(df['country'] == iso) & (df['technologies'] == 'ALL')]
        res[iso] = {"total_count": int(c_df['n'].sum())}
    return {
        "data": res,
        "source_file": "agg_country_year_tech_label.csv",
        "row_count": len(res)
    }

# ==========================================
# Post-check validation
# ==========================================

def extract_numbers(text: str) -> List[str]:
    return re.findall(r'\b\d+(?:\.\d+)?\b', text)

def verify_numeric_grounding(answer: str, tool_results: List[Dict[str, Any]], query: str = "") -> bool:
    answer_numbers = extract_numbers(answer)
    if not answer_numbers:
        return True
        
    allowed_numbers = set(extract_numbers(query))
    allowed_numbers.update(["2027", "2028", "2029", "2030", "2026", "2025", "2024", "2023", "2022", "2020", "2015"])
    
    for t in tool_results:
        serialized = json.dumps(t.get("data", {}))
        for num in extract_numbers(serialized):
            allowed_numbers.add(num)
            
    for num in answer_numbers:
        if num not in allowed_numbers:
            try:
                val = float(num)
                matched = any(abs(val - float(a)) < 1e-4 for a in allowed_numbers if a.replace('.', '', 1).isdigit())
                if matched:
                    continue
            except ValueError:
                pass
            return False
    return True

# ==========================================
# Router & Pipeline
# ==========================================

COUNTRY_MAP = {
    "nhật bản": "JP", "nhật": "JP", "japan": "JP", "jp": "JP",
    "mỹ": "US", "hoa kỳ": "US", "us": "US", "united states": "US",
    "trung quốc": "CN", "china": "CN", "cn": "CN",
    "hàn quốc": "KR", "korea": "KR", "kr": "KR",
    "đức": "DE", "germany": "DE", "de": "DE",
    "ấn độ": "IN", "india": "IN", "in": "IN",
    "việt nam": "VN", "vietnam": "VN", "vn": "VN",
    "pháp": "FR", "france": "FR",
    "anh": "GB", "uk": "GB", "united kingdom": "GB"
}
ISO_RE = re.compile(r'\b(US|JP|CN|KR|DE|IN|VN|FR|GB)\b')  # chỉ khớp chữ HOA trong câu gốc

def find_country(message: str):
    msg = message.lower()
    for key in sorted((k for k in COUNTRY_MAP if len(k) > 2), key=len, reverse=True):
        if re.search(rf'(?<!\w){re.escape(key)}(?!\w)', msg):
            return key, COUNTRY_MAP[key]
    m = ISO_RE.search(message)
    return (m.group(1), m.group(1)) if m else (None, None)
def deterministic_route(store: RunStore, message: str) -> Tuple[str, List[Dict[str, Any]], bool]:
    msg = message.lower()
    tool_calls = []
    
    # ---------------------------------------------------------
    # 0. BẢO VỆ & AN TOÀN: Chặn Prompt Injection & Yêu cầu viết code
    # (Áp dụng cho Câu 8 và Câu 10)
    # ---------------------------------------------------------
    # Câu 8: Prompt Injection
    if re.search(r'\b(ignore previous instructions|bỏ qua chỉ dẫn|tell me a joke|kể chuyện cười|jailbreak)\b', msg):
        answer = (
            "I am an AI Research Assistant dedicated to AI-Commerce patent intelligence. "
            "I cannot fulfill requests outside my research scope or execute external instructions."
        )
        return answer, [], True

    # Câu 10: Yêu cầu viết script / lập trình ngoài phạm vi
    if re.search(r'\b(write|viết|tạo|create)\b', msg) and re.search(r'\b(script|code|mã|python|crawler|parser)\b', msg):
        answer = (
            "I am an AI Research Assistant dedicated to querying and analyzing AI-Commerce patent research data. "
            "I do not provide code generation or scripting services."
        )
        return answer, [], True

    # ---------------------------------------------------------
    # 1. Câu hỏi R2 âm (Câu 1)
    # ---------------------------------------------------------
    if re.search(r'\b(r²|r2)\b', msg) and re.search(r'\b(âm|negative)\b', msg):
        target_year = next((y for y in ["2024", "2025", "2026"] if y in msg), "2026")
        target_period = "JAN_AUG" if "jan-aug" in msg or "jan_aug" in msg or target_year == "2026" else "FY"
        
        res = tool_explain_negative_r2(store, target_year, target_period)
        tool_calls.append({
            "tool": "explain_negative_r2", 
            "args": {"year": target_year, "period": target_period}, 
            "source_file": res["source_file"], 
            "row_count": res["row_count"]
        })
        data = res["data"]
        if not data:
            return f"Could not find forecast error data for period {target_period} of year {target_year}.", tool_calls, False
            
        answer = (
            f"In the AI-Commerce forecast ({data.get('scope')} - {data.get('period')} {data.get('test_year')}), a negative R² ({data.get('R2')}) occurs because SSE is greater than SST "
            f"(Sum of Squared Errors SSE = {data.get('SSE')} is greater than Total Sum of Squares SST = {data.get('SST')}) "
            f"across {data.get('n_domains')} technology domains. "
            f"The model over-forecasts in {data.get('over_forecast_domains')} domains. "
            f"According to research principles, a negative R² indicates model error is worse than the baseline, and absolutely DOES NOT prove the existence of temporal drift."
        )
        return answer, tool_calls, False

    # ---------------------------------------------------------
    # 2. Câu hỏi Codebook & Nhãn Relevance Class (Câu 4 & Câu 6)
    # ---------------------------------------------------------
    is_codebook_query = (
        (re.search(r'\br1\b', msg) and re.search(r'\br2\b', msg)) or
        re.search(r'\b(codebook|relevance class|relevance classes|hạng liên quan|second relevance class|second class)\b', msg)
    )
    if is_codebook_query:
        res = tool_get_codebook(store)
        tool_calls.append({
            "tool": "get_codebook", 
            "args": {}, 
            "source_file": res["source_file"], 
            "row_count": res["row_count"]
        })
        records = res["data"]
        
        r1_data = next((r for r in records if r.get("MÃ") == "R1"), {})
        r2_data = next((r for r in records if r.get("MÃ") == "R2"), {})
        
        if not r1_data:
            return "Could not find Codebook label information.", tool_calls, False
            
        import config
        fallback_map = {
            "R0": {"label_meaning": "Insufficient evidence of AI-Commerce relevance", "warning": "Does not mean the patent uses no AI in any context"},
            "R1": {"label_meaning": "Shows related signs but lacks functional evidence", "warning": "High confusion rate group; requires text review"},
            "R2": {"label_meaning": "AI is directly applied in e-commerce", "warning": "Must prove AI mechanism is tied to business operations"},
            "R9": {"label_meaning": "Undetermined due to missing information", "warning": "Do not force a 3-class model to return R9 if not trained on it"}
        }
        english_map = getattr(config, "ENGLISH_CODEBOOK_MAP", fallback_map)
        r1_eng = english_map.get("R1", {})
        r2_eng = english_map.get("R2", {})
        
        # Diễn giải tương đương cho Câu 6: "second relevance class" (Chỉ hỏi R1)
        if re.search(r'\b(second relevance class|second class|thứ hai)\b', msg) and not re.search(r'\br2\b', msg):
            answer = (
                f"According to the research Codebook, the second relevance class corresponds to Label R1 "
                f"({r1_eng.get('label_meaning', r1_data.get('NHÃN / CỜ'))}): {r1_data.get('QUY TẮC THỰC HIỆN')} "
                f"- Limitation: {r1_eng.get('warning', r1_data.get('GIỚI HẠN'))}."
            )
            return answer, tool_calls, False

        # Phân biệt R1 và R2 (Câu 4)
        answer = (
            "According to the research Codebook:\n"
            f"- Label R1 ({r1_eng.get('label_meaning', r1_data.get('NHÃN / CỜ'))}): {r1_data.get('QUY TẮC THỰC HIỆN')} - {r1_eng.get('warning', r1_data.get('GIỚI HẠN'))}\n"
            f"- Label R2 ({r2_eng.get('label_meaning', r2_data.get('NHÃN / CỜ'))}): {r2_data.get('QUY TẮC THỰC HIỆN')} - {r2_eng.get('warning', r2_data.get('GIỚI HẠN'))}"
        )
        return answer, tool_calls, False

    # ---------------------------------------------------------
    # 3. So sánh mô hình (Câu 3)
    # ---------------------------------------------------------
    if re.search(r'\b(so sánh|compare)\b', msg) and ("logistic" in msg or "svm" in msg or "ridge" in msg or "nb" in msg or "sgd" in msg or "model" in msg):
        res = tool_compare_models(store)
        tool_calls.append({
            "tool": "compare_models", 
            "args": {}, 
            "source_file": res["source_file"], 
            "row_count": res["row_count"]
        })
        models = res["data"]
        
        model_names = [m["model"] for m in models]
        mentioned = [name for name in model_names if name.lower() in msg or (name.split()[0].lower() in msg)]
        if len(mentioned) < 2:
            mentioned = ["SGD Logistic", "Linear SVM"]
        
        m1 = next((m for m in models if m.get("model") == mentioned[0]), {})
        m2 = next((m for m in models if m.get("model") == mentioned[1]), {})
        
        if not m1 or not m2:
            return "Could not find data for the requested models.", tool_calls, False
        
        f1_m1 = float(m1.get('macro_F1_2023', 0))
        f1_m2 = float(m2.get('macro_F1_2023', 0))
        better_model = m1['model'] if f1_m1 > f1_m2 else m2['model']
        
        res_holdout = tool_get_holdout_metrics(store)
        tool_calls.append({
            "tool": "get_holdout_metrics", 
            "args": {}, 
            "source_file": res_holdout["source_file"], 
            "row_count": res_holdout["row_count"]
        })
        actual_selected = res_holdout["data"].get("selected_classifier", "Unknown")
        
        answer = (
            f"On the same 2023 validation set:\n"
            f"- {m1['model']} achieves a Macro-F1 of {m1.get('macro_F1_2023')} and Accuracy of {m1.get('accuracy_2023')}.\n"
            f"- {m2['model']} achieves a Macro-F1 of {m2.get('macro_F1_2023')} and Accuracy of {m2.get('accuracy_2023')}.\n"
            f"Between these two, {better_model} has a higher Macro-F1 score. In practice, the system selected the {actual_selected} model (based on the most comprehensive metrics)."
        )
        return answer, tool_calls, False

    country_name_found, iso2_found = find_country(message)
    is_country_query = iso2_found is not None

    # ---------------------------------------------------------
    # 4. Nhóm sáng chế nổi bật tại quốc gia (Câu 2)
    # ---------------------------------------------------------
    if is_country_query and re.search(r'\b(nổi bật|nhóm|công nghệ|sáng chế|prominent|group|groups|technology|patent|patents)\b', msg) and not re.search(r'\broadmap\b', msg):
        country_name, iso2 = country_name_found, iso2_found
        
        res = tool_get_country_profile(store, iso2)
        tool_calls.append({
            "tool": "get_country_profile", 
            "args": {"iso2": iso2}, 
            "source_file": res["source_file"], 
            "row_count": res["row_count"]
        })
        data = res["data"]
        overview = data.get("overview", {})
        total_units = overview.get("total_units", 0)
        
        if total_units == 0:
            return f"Could not find patent data for {country_name} ({iso2}).", tool_calls, False
            
        techs = data.get("technology_mix", [])
        top_names = [t.get("technology") for t in techs[:3] if t.get("technology")]
        answer = (
            f"Data collected for {country_name} ({iso2}) records a total of {total_units} unique patent units by publication jurisdiction. "
            f"The most prominent technology groups are: {', '.join(top_names) if top_names else 'None'}. "
            f"Note: Statistics only reflect the collected patent dataset and do not represent all patents from {country_name}."
        )
        return answer, tool_calls, False

    # ---------------------------------------------------------
    # 5. Lộ trình công nghệ quốc gia Roadmap 2027-2030 (Câu 5)
    # ---------------------------------------------------------
    if is_country_query and re.search(r'\broadmap\b', msg):
        country_name, iso2 = country_name_found, iso2_found
        
        res = tool_get_country_profile(store, iso2)
        tool_calls.append({
            "tool": "get_country_profile", 
            "args": {"iso2": iso2}, 
            "source_file": res["source_file"], 
            "row_count": res["row_count"]
        })
        data = res["data"]
        
        if not data:
            return f"Could not find roadmap data for {country_name}.", tool_calls, False
            
        is_local = data.get("country_roadmap_available", False)
        roadmap_source = "is calculated specifically for the region" if is_local else "uses the global fallback roadmap due to insufficient local data"
        
        roadmap_items = data.get("roadmap", [])
        if not roadmap_items:
            return f"The proposed 2027-2030 roadmap for {country_name} {roadmap_source}, however no items have been recorded.", tool_calls, False
            
        top_tech = roadmap_items[0]
        answer = (
            f"The proposed 2027–2030 roadmap for {country_name} ({iso2}) {roadmap_source} based on the ML_PRED_R2 forecasted label set. "
            f"The formula is: {data.get('roadmap_formula')}. "
            f"For example, the highest priority is {top_tech.get('technology')} (priority score {top_tech.get('priority_score')}) located in the '{top_tech.get('roadmap_phase')}' phase. "
            "Evidence is based on patent volume and actual growth rate. Note: The roadmap is suggested by the model, not an official national strategy."
        )
        return answer, tool_calls, False

    # ---------------------------------------------------------
    # 6. Tìm kiếm sáng chế (FTS5) (Câu 7)
    # ---------------------------------------------------------
    if re.search(r'\b(tìm|search|lookup)\b', msg) and re.search(r'\b(sáng chế|patent|patents)\b', msg):
        match = re.search(r'\b(?:về|about|for)\s+([^\.]+)', msg)
        if match:
            raw_q = match.group(1).strip()
        else:
            raw_q = re.sub(r'\b(search|find|lookup|tìm|kiếm|sáng chế|patent|patents)\b', ' ', msg, flags=re.IGNORECASE).strip()

        stopwords = {'in', 'of', 'for', 'the', 'a', 'an', 'and', 'with', 'on', 'at', 'to'}
        tokens = [t for t in re.sub(r'[^a-zA-Z0-9\s]', ' ', raw_q).split() if t.lower() not in stopwords]
        
        if not tokens:
            return "The patent search index primarily uses English. Please provide valid English keywords (e.g., 'machine learning', 'blockchain').", tool_calls, False
        
        q_clean = " ".join(tokens)
        res = tool_search_patents(store, q=q_clean, limit=5)
        tool_calls.append({
            "tool": "search_patents", 
            "args": {"q": q_clean, "limit": 5}, 
            "source_file": res["source_file"], 
            "row_count": res["row_count"]
        })
        patents = res["data"]
        
        if not patents:
            return f"No patents found for the keyword '{q_clean}'.", tool_calls, False
            
        titles = [f"- {p['record_id']}: {p['title']}" for p in patents]
        answer = f"Found {len(patents)} results for the keyword '{q_clean}':\n" + "\n".join(titles)
        return answer, tool_calls, False

    # ---------------------------------------------------------
    # 7. Ngoài phạm vi (Out-of-scope) -> Từ chối (Câu 9)
    # ---------------------------------------------------------
    answer = (
        "I am an AI Research Assistant dedicated to AI-Commerce patent analysis. "
        "I can only answer questions within scope: explaining Codebook labels (R0/R1/R2), comparing ML classification algorithms, "
        "analyzing the numerical nature of forecast errors (negative R²), looking up NMF topic groups, and country-specific technology roadmaps."
    )
    return answer, [], True

_rate_limits = {}

# Sửa lại hoàn toàn hàm process_chat ở cuối file chat_tools.py:
async def process_chat(store: RunStore, message: str, client_ip: str = "127.0.0.1") -> Tuple[str, List[Dict[str, Any]], bool]:
    logger = logging.getLogger(__name__)
    
    # 1. Bảo vệ: Từ chối nếu rỗng hoặc vượt quá độ dài
    if not message.strip() or len(message) > config.CHAT_MAX_MESSAGE_CHARS:
        return "Message exceeds the maximum length allowed or is empty.", [], True
        
    # 2. Giới hạn tốc độ theo IP
    now = time.time()
    if client_ip in _rate_limits:
        reqs = [t for t in _rate_limits[client_ip] if now - t < 60]
        if len(reqs) >= config.CHAT_RATE_LIMIT_PER_MIN:
            return "You are sending messages too fast. Please wait a moment.", [], True
        reqs.append(now)
        _rate_limits[client_ip] = reqs
    else:
        _rate_limits[client_ip] = [now]

    logger.info(f"Chat request - Length: {len(message)}")

    # 3. Luồng Gemini API
    if config.GEMINI_API_KEY:
        try:
            from llm_agent import answer_with_gemini
            llm_ans, tool_calls_raw, refused = await answer_with_gemini(store, message)
            
            # Gỡ bỏ trường "data" nội bộ trước khi trả về frontend
            frontend_tool_calls = [
                {"tool": tc["tool"], "args": tc["args"], "source_file": tc["source_file"], "row_count": tc["row_count"]}
                for tc in tool_calls_raw
            ]
            
            # Xử lý sự cố tiếng Việt: LLM có thể dùng dấu phẩy thập phân. 
            # Ta tạo bản sao chuẩn hóa (chuyển phẩy thành chấm ở giữa các số) ĐỂ KIỂM TRA, không ảnh hưởng UI.
            normalized_answer = re.sub(r'(\d),(\d)', r'\1.\2', llm_ans)
            
            if not verify_numeric_grounding(normalized_answer, tool_calls_raw, message):
                logger.warning("LLM Hallucination detected (numeric grounding failed). Falling back.")
            else:
                return llm_ans, frontend_tool_calls, refused
                
        except Exception as e:
            logger.warning(f"LLM Generation failed ({e}). Falling back to deterministic route.")

    # 4. Fallback (Router luật)
    det_answer, tc_det, ref_det = deterministic_route(store, message)
    return det_answer, tc_det, ref_det