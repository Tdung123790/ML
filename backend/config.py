import os
from pathlib import Path

BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "data"
RUNS_DIR = DATA_DIR / "runs"

ACTIVE_RUN = os.getenv("ACTIVE_RUN")
# By default, allow localhost:3000 access
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
LLM_PROXY_URL = os.getenv("LLM_PROXY_URL")
LLM_MODEL = os.getenv("LLM_MODEL")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", 80))

# List of office codes that are not countries
OFFICE_CODES = ["WO", "EP", "EA", "AP", "IB", "EM", "OA", "GC"]

# Heuristic to evaluate data completeness for country roadmap.
# This is not an absolute scientific threshold, but an empirical rule
# ensuring enough samples for time-series forecasting and reliable NMF topic extraction.
MIN_UNITS_FOR_COUNTRY_ROADMAP = int(os.getenv("MIN_UNITS_FOR_COUNTRY_ROADMAP", 200))

ENGLISH_CODEBOOK_MAP = {
    "R0": {
        "label_meaning": "Insufficient evidence of AI-Commerce relevance",
        "warning": "Does not mean the patent uses no AI in any context"
    },
    "R1": {
        "label_meaning": "Shows related signs but lacks functional evidence",
        "warning": "High confusion rate group; requires text review"
    },
    "R2": {
        "label_meaning": "AI is directly applied in e-commerce",
        "warning": "Must prove AI mechanism is tied to business operations"
    },
    "R9": {
        "label_meaning": "Undetermined due to missing information",
        "warning": "Do not force a 3-class model to return R9 if not trained on it"
    }
}