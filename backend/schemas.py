from pydantic import BaseModel
from typing import Any, List, Optional, Dict

class RunInfo(BaseModel):
    run_id: str
    dataset_id: str
    data_version: str
    model_version: str
    evaluated_period: str
    sample_size: int
    is_demo: bool
    label_status: str
    generated_at: str

class ErrorDetail(BaseModel):
    code: str
    message: str

class ErrorEnvelope(BaseModel):
    error: ErrorDetail

class Envelope(BaseModel):
    run: RunInfo
    data: Any

class CoverageInfo(BaseModel):
    first_date: str
    last_date: str
    partial_year: Optional[int] = None

class CompletenessInfo(BaseModel):
    title_abstract_date_non_empty_share: float
    rule: str

class KPIs(BaseModel):
    raw_records: int
    unique_units: int
    models_compared: int
    coverage: CoverageInfo
    completeness: CompletenessInfo

class MetaData(BaseModel):
    kpis: KPIs
    warnings: List[Dict[str, str]]

class MetaResponse(Envelope):
    data: MetaData

# --- EDA Models ---
class EDATrendPoint(BaseModel):
    time: str
    count: int
    is_partial: bool

class EDATrendData(BaseModel):
    series: List[EDATrendPoint]
    source_file: str

class EDATrendResponse(Envelope):
    data: EDATrendData

class EDAHeatmapPoint(BaseModel):
    year: int
    month: int
    count: int

class EDAHeatmapData(BaseModel):
    heatmap: List[EDAHeatmapPoint]
    source_file: str

class EDAHeatmapResponse(Envelope):
    data: EDAHeatmapData

class EDASourcePoint(BaseModel):
    source: str
    year: int
    count: int

class EDASourcesData(BaseModel):
    sources: List[EDASourcePoint]
    source_file: str

class EDASourcesResponse(Envelope):
    data: EDASourcesData

class EDACountryPoint(BaseModel):
    country: str
    count: int

class EDACountriesData(BaseModel):
    countries: List[EDACountryPoint]
    source_file: str

class EDACountriesResponse(Envelope):
    data: EDACountriesData

class EDAQualityData(BaseModel):
    missingness: List[Dict[str, Any]]
    qc_flags: List[Dict[str, Any]]
    provenance: List[Dict[str, Any]]
    audit_passes: bool
    source_files: List[str]

class EDAQualityResponse(Envelope):
    data: EDAQualityData

# --- Topics Models ---
class TopicResult(BaseModel):
    topic_id: int
    top_terms: List[str]

class TopicsData(BaseModel):
    topics: List[TopicResult]
    year_counts: List[Dict[str, Any]]
    selection_score_nmf: float
    sample_size: int
    leaderboard: List[Dict[str, Any]] = []
    source_files: List[str]

class TopicsResponse(Envelope):
    data: TopicsData

class TopicExample(BaseModel):
    canonical_unit_id: str
    publication_year: str
    title: str
    patent_lookup_url: str = ""

class TopicExamplesData(BaseModel):
    examples: List[TopicExample]
    topic_id: int
    source_file: str

class TopicExamplesResponse(Envelope):
    data: TopicExamplesData

# --- Patents Models ---
class PatentSearchItem(BaseModel):
    record_id: str
    canonical_unit_id: str
    title: str
    publication_year: str
    country: str
    predicted_R_label: str

class PatentSearchData(BaseModel):
    results: List[PatentSearchItem]
    source_file: str

class PatentSearchResponse(Envelope):
    data: PatentSearchData

class PatentDetailData(BaseModel):
    record: Dict[str, Any]
    source_file: str

class PatentDetailResponse(Envelope):
    data: PatentDetailData

# --- Models Models ---
class ModelsSetupData(BaseModel):
    split_sizes: Dict[str, int]
    codebook: List[Dict[str, Any]]
    coder_metrics: Dict[str, Any]
    label_status: str
    source_files: List[str]

class ModelsSetupResponse(Envelope):
    data: ModelsSetupData

class ModelsLeaderboardData(BaseModel):
    round1_models: List[Dict[str, Any]]
    source_file: str

class ModelsLeaderboardResponse(Envelope):
    data: ModelsLeaderboardData

class ModelsTuningData(BaseModel):
    round2_configs: List[Dict[str, Any]]
    holdout_metrics: Dict[str, Any]
    confusion_matrix: List[List[int]]
    classification_report: Dict[str, Any]
    validation_vs_test_gap: Dict[str, Any]
    per_year_performance: List[Dict[str, Any]]
    source_files: List[str]

class ModelsTuningResponse(Envelope):
    data: ModelsTuningData

# --- Classify Models ---
class ClassifyRequest(BaseModel):
    title: Optional[str] = ""
    abstract: Optional[str] = ""

class ClassifyResultData(BaseModel):
    label: str
    label_meaning: str
    model_version: str
    processing_ms: float
    supporting_terms: List[str]
    decision_margin: Optional[float]
    calibration: str = "not_calibrated"
    warnings: List[str]

class ClassifyResponse(Envelope):
    data: ClassifyResultData

class ClassifyFlagRequest(BaseModel):
    text: str
    label: str
    note: str

class ClassifyFlagResultData(BaseModel):
    status: str

class ClassifyFlagResponse(Envelope):
    data: ClassifyFlagResultData

# --- Forecast Models ---
class ForecastScenario(BaseModel):
    domain: str
    scenario: str
    forecast: float
    status: str

class ForecastFutureData(BaseModel):
    scenarios: List[ForecastScenario]
    method: str
    notice: str
    source_file: str

class ForecastHistoricalData(BaseModel):
    series: List[Dict[str, Any]]
    source_file: str

class ForecastBacktestData(BaseModel):
    domains: List[Dict[str, Any]]
    metrics: Dict[str, float]
    explanation: str
    source_file: str

class ForecastResponse(Envelope):
    data: Any

class ForecastMetricsData(BaseModel):
    metrics: List[Dict[str, Any]]
    source_file: str

class ForecastMetricsResponse(Envelope):
    data: ForecastMetricsData

class ForecastTableData(BaseModel):
    table: List[Dict[str, Any]]
    source_file: str

class ForecastTableResponse(Envelope):
    data: ForecastTableData

# --- Upload Models ---
class UploadPreviewData(BaseModel):
    column_mapping: Dict[str, str]
    preview: List[Dict[str, Any]]
    warnings: List[str]

class UploadPreviewResponse(Envelope):
    data: UploadPreviewData

class UploadAnalyzeData(BaseModel):
    kpis: Dict[str, Any]
    topics: List[Dict[str, Any]]
    sample_records: List[Dict[str, Any]]
    summary: str

class UploadAnalyzeResponse(Envelope):
    data: UploadAnalyzeData

# --- Atlas Models ---
class AtlasCountryItem(BaseModel):
    country: str
    count: int
    share_of_total: float
    years_observed: int
    has_data: bool

class AtlasUnmappedData(BaseModel):
    count: int
    offices: Dict[str, int]

class AtlasCountriesData(BaseModel):
    definition: str
    total_collected_units: int
    countries: List[AtlasCountryItem]
    unmapped: AtlasUnmappedData
    source_file: str

class AtlasCountriesResponse(Envelope):
    data: AtlasCountriesData

class CountryRoadmapItem(BaseModel):
    technology: str
    priority_score: float
    patents_2025: int
    ratio_2025_to_2022: float
    roadmap_phase: str
    source: str

class AtlasCountryOverview(BaseModel):
    total_units: int
    share_of_global: float
    years_observed: int
    first_year: Optional[int] = None
    last_year: Optional[int] = None
    data_completeness: float

class TechMixItem(BaseModel):
    technology: str
    count: int
    share: float

class PatentRef(BaseModel):
    record_id: str
    canonical_unit_id: str
    title: str
    publication_year: str
    predicted_R_label: str
    patent_lookup_url: str

class AtlasCountryProfileData(BaseModel):
    iso2: str
    overview: AtlasCountryOverview
    yearly_history: List[Dict[str, Any]]
    technology_mix: List[TechMixItem]
    technology_mix_notice: str
    top_sources: List[Dict[str, Any]]
    quality_warnings: List[str]
    representative_patents: List[PatentRef]
    forecast_available: bool = False
    forecast_notice: str
    country_roadmap_available: bool
    roadmap: List[CountryRoadmapItem]
    roadmap_notice: str
    roadmap_formula: str
    source_files: List[str]

class AtlasCountryProfileResponse(Envelope):
    data: AtlasCountryProfileData

class AtlasCompareCountryData(BaseModel):
    total_count: int
    share_of_global: float
    years_observed: int
    yearly_history: List[Dict[str, Any]]
    technology_mix: List[TechMixItem]
    top_domain: str

class AtlasCompareData(BaseModel):
    definition: str
    common_period: str
    model: str
    countries: Dict[str, AtlasCompareCountryData]
    source_files: List[str]

class AtlasCompareResponse(Envelope):
    data: AtlasCompareData

# --- Chat Models ---
class ToolCallRecord(BaseModel):
    tool: str
    args: Dict[str, Any]
    source_file: str
    row_count: int

class ChatRequest(BaseModel):
    message: str

class ChatData(BaseModel):
    answer: str
    tool_calls: List[ToolCallRecord]
    refused: bool

class ChatResponse(Envelope):
    data: ChatData