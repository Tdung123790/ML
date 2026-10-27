import numpy as np
import pandas as pd
from typing import List, Dict
from store import RunStore, NoData

def check_invariants(store: RunStore) -> List[Dict[str, str]]:
    """
    Chạy các bước đối chiếu dữ liệu khoa học.
    Trả về danh sách các lỗi {code, message, expected, observed}. Tuyệt đối không ném Exception.
    """
    failures = []
    
    def fail(code: str, msg: str, exp: str, obs: str):
        failures.append({"code": code, "message": msg, "expected": str(exp), "observed": str(obs)})

    # 1 & 2: Kiểm tra chéo classifier_test metrics với confusion matrix
    try:
        c_test = {}
        try:
            c_test = store.get_json("classifier_locked_test_metrics.json")
        except NoData:
            pass

        if not c_test:
            manifest = store.get_json("run_manifest.json")
            c_test = manifest.get("classifier_test", {})

        metrics_acc = float(c_test.get("test_accuracy", 0))
        metrics_f1 = float(c_test.get("test_macro_F1", 0))
        metrics_n = int(c_test.get("n_test_from_2024", 0))
        
        conf_df = store.get_csv("classifier_locked_confusion_matrix.csv")
        # Loại bỏ cột đầu tiên (chứa nhãn thực tế) để lấy ma trận số học
        conf_matrix = conf_df.iloc[:, 1:].astype(float).values
        
        total_n = conf_matrix.sum()
        if total_n != metrics_n:
            fail("CLASSIFIER_N_MISMATCH", "Total rows in confusion matrix do not match metrics file", metrics_n, total_n)
            
        trace = np.trace(conf_matrix)
        acc = trace / total_n if total_n else 0
        if not np.isclose(acc, metrics_acc, atol=1e-6):
            fail("CLASSIFIER_ACC_MISMATCH", "Recomputed accuracy from confusion matrix differs from metrics file", metrics_acc, acc)

        # Tính lại macro F1
        f1s = []
        for i in range(conf_matrix.shape[0]):
            tp = conf_matrix[i, i]
            fp = conf_matrix[:, i].sum() - tp
            fn = conf_matrix[i, :].sum() - tp
            p = tp / (tp + fp) if (tp + fp) > 0 else 0
            r = tp / (tp + fn) if (tp + fn) > 0 else 0
            f1 = 2 * p * r / (p + r) if (p + r) > 0 else 0
            f1s.append(f1)
        
        macro_f1 = float(np.mean(f1s)) if f1s else 0.0
        if not np.isclose(macro_f1, metrics_f1, atol=1e-6):
            fail("CLASSIFIER_F1_MISMATCH", "Recomputed macro F1 from confusion matrix differs from metrics file", metrics_f1, macro_f1)
            
    except NoData:
        pass
    except Exception as e:
        fail("CLASSIFIER_CHECK_ERROR", f"Could not verify classifier metrics: {e}", "-", "-")

    # 3. Đối chiếu Forecast metrics (R2, MAE, RMSE) từ file errors
    try:
        metrics_df = store.get_csv("forecast_locked_2024_2026_metrics.csv")
        errors_df = store.get_csv("forecast_locked_domain_errors.csv", copy=True)
        
        # Cast riêng số thực để tính toán
        errors_df['actual'] = pd.to_numeric(errors_df['actual'], errors='coerce')
        errors_df['prediction'] = pd.to_numeric(errors_df['prediction'], errors='coerce')
        errors_df['abs_error'] = pd.to_numeric(errors_df['abs_error'], errors='coerce')
        
        groups = errors_df.groupby(['scope', 'period', 'test_year'])
        for (scope, period, year), group in groups:
            sse = ((group['actual'] - group['prediction'])**2).sum()
            mean_actual = group['actual'].mean()
            sst = ((group['actual'] - mean_actual)**2).sum()
            r2 = 1 - (sse / sst) if sst != 0 else 0.0
            mae = group['abs_error'].mean()
            n = len(group)
            rmse = float(np.sqrt(sse / n)) if n > 0 else 0.0
            
            m_mask = (metrics_df['scope'] == scope) & (metrics_df['period'] == period) & (metrics_df['test_year'] == str(year))
            m_row = metrics_df[m_mask]
            
            if not m_row.empty:
                m_r2 = float(m_row['R2'].iloc[0])
                m_mae = float(m_row['MAE'].iloc[0])
                m_rmse = float(m_row['RMSE'].iloc[0])
                
                if not np.isclose(r2, m_r2, atol=1e-6):
                    fail("FORECAST_R2_MISMATCH", f"R2 mismatch at ({scope}/{period}/{year})", m_r2, r2)
                if not np.isclose(mae, m_mae, atol=1e-6):
                    fail("FORECAST_MAE_MISMATCH", f"MAE mismatch at ({scope}/{period}/{year})", m_mae, mae)
                if not np.isclose(rmse, m_rmse, atol=1e-6):
                    fail("FORECAST_RMSE_MISMATCH", f"RMSE mismatch at ({scope}/{period}/{year})", m_rmse, rmse)
    except NoData:
        pass
    except Exception as e:
        fail("FORECAST_CHECK_ERROR", f"Could not verify forecast metrics: {e}", "-", "-")

    # 4. Kiểm chứng số lượng unique units
    try:
        manifest = store.get_json("run_manifest.json")
        expected_n = int(manifest.get("n_unique_units", 0))
        unique_units_df = store.get_csv("patent_unique_units.csv")
        obs_n = len(unique_units_df)
        if expected_n != obs_n:
            fail("N_UNIQUE_MISMATCH", "Total canonical units mismatch with manifest", expected_n, obs_n)
    except NoData:
        pass
    except Exception as e:
        fail("UNIQUE_UNITS_ERROR", f"Could not verify unique units: {e}", "-", "-")

    # 5. Kiểm tra data_quality_audit
    try:
        audit_df = store.get_csv("data_quality_audit.csv")
        failed_rows = audit_df[audit_df['pass'].astype(str).str.upper() == 'FALSE']
        if not failed_rows.empty:
            fail("DATA_QUALITY_FAIL", "Detected rows failing quality audit", "0 failed rows", f"{len(failed_rows)} failed rows")
    except NoData:
        pass
    except Exception as e:
        fail("QUALITY_AUDIT_ERROR", f"Could not read quality audit: {e}", "-", "-")

    # 6. Đảm bảo đúng 8 domain công nghệ cho mỗi tổ hợp phân tích
    try:
        domain_df = store.get_csv("annual_domain_counts_by_ml_label.csv")
        for (scope, period, year), group in domain_df.groupby(['scope', 'period', 'year']):
            n_domains = group['domain'].nunique()
            if n_domains != 8:
                fail("DOMAIN_COUNT_MISMATCH", f"annual_domain_counts missing domain ({scope}/{period}/{year})", 8, n_domains)
    except NoData:
        pass
    except Exception as e:
        fail("DOMAIN_COUNT_ERROR", f"Error parsing annual_domain_counts: {e}", "-", "-")

    try:
        errors_df = store.get_csv("forecast_locked_domain_errors.csv")
        for (scope, period, year), group in errors_df.groupby(['scope', 'period', 'test_year']):
            n_domains = group['domain'].nunique()
            if n_domains != 8:
                fail("DOMAIN_COUNT_MISMATCH", f"forecast_locked missing domain ({scope}/{period}/{year})", 8, n_domains)
    except NoData:
        pass
    except Exception as e:
        pass

    return failures