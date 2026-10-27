import os
from pathlib import Path

BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "data"
RUNS_DIR = DATA_DIR / "runs"

ACTIVE_RUN = os.getenv("ACTIVE_RUN")
# Mặc định cho phép localhost:3000 truy cập
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
LLM_PROXY_URL = os.getenv("LLM_PROXY_URL")
LLM_MODEL = os.getenv("LLM_MODEL")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", 20))

# Heuristic đánh giá tính đầy đủ của dữ liệu cho country roadmap.
# Đây không phải ngưỡng khoa học tuyệt đối, mà là quy tắc thực nghiệm
# đảm bảo đủ mẫu để dự báo chuỗi thời gian và trích xuất chủ đề (NMF) đáng tin cậy.
MIN_UNITS_FOR_COUNTRY_ROADMAP = int(os.getenv("MIN_UNITS_FOR_COUNTRY_ROADMAP", 200))