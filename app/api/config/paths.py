"""Dataset path definitions and configuration."""

from pathlib import Path

# Project root (app.py is at project root)
PROJECT_ROOT = Path(__file__).resolve().parents[3]

# Dataset paths
EXPERIMENTS_DIR = PROJECT_ROOT / "experiments"
HISTORICAL_CSV = EXPERIMENTS_DIR / "benchmark_results.csv"
HISTORICAL_JSONL = EXPERIMENTS_DIR / "benchmark_results.jsonl"

POST_PHASE11_DIR = EXPERIMENTS_DIR / "post_phase11_mocked"
POST_PHASE11_CSV = POST_PHASE11_DIR / "benchmark_results.csv"
POST_PHASE11_JSONL = POST_PHASE11_DIR / "benchmark_results.jsonl"

DEMO_MOCKED_DIR = EXPERIMENTS_DIR / "demo_mocked"
DEMO_MOCKED_CSV = DEMO_MOCKED_DIR / "benchmark_results.csv"
DEMO_MOCKED_JSONL = DEMO_MOCKED_DIR / "benchmark_results.jsonl"

LEGACY_CSV = EXPERIMENTS_DIR / "results.csv"

TASKS_JSON = PROJECT_ROOT / "data" / "tasks.json"

# Dataset identifiers
DATASET_HISTORICAL = "historical_mocked"
DATASET_POST_PHASE11 = "post_phase11_mocked"
DATASET_DEMO_MOCKED = "demo_mocked"
DATASET_LIVE = "live"

# Execution types
EXEC_TYPE_MOCKED = "mocked"
EXEC_TYPE_LIVE = "live"

# Modes
MODE_A = "A"
MODE_B = "B"
MODE_C = "C"
MODES = [MODE_A, MODE_B, MODE_C]

# Verification outcomes
OUTCOME_VERIFIED = "verified"
OUTCOME_FAILED = "failed"
OUTCOME_UNVERIFIABLE = "unverifiable"
VERIFICATION_OUTCOMES = [OUTCOME_VERIFIED, OUTCOME_FAILED, OUTCOME_UNVERIFIABLE]

# Dataset configurations
DATASETS = {
    DATASET_HISTORICAL: {
        "name": "Historical Mocked",
        "csv_path": HISTORICAL_CSV,
        "jsonl_path": HISTORICAL_JSONL,
        "has_cost_fields": False,
        "execution_types": [EXEC_TYPE_MOCKED, EXEC_TYPE_LIVE],
    },
    DATASET_POST_PHASE11: {
        "name": "Post-Phase 11 Mocked",
        "csv_path": POST_PHASE11_CSV,
        "jsonl_path": POST_PHASE11_JSONL,
        "has_cost_fields": True,
        "execution_types": [EXEC_TYPE_MOCKED],
    },
    DATASET_DEMO_MOCKED: {
        "name": "Demo Mocked",
        "csv_path": DEMO_MOCKED_CSV,
        "jsonl_path": DEMO_MOCKED_JSONL,
        "has_cost_fields": False,
        "execution_types": [EXEC_TYPE_MOCKED],
    },
}


def get_available_datasets() -> dict:
    """Return only datasets that exist on disk."""
    available = {}
    for key, config in DATASETS.items():
        if config["csv_path"].exists():
            available[key] = config
    return available


def get_dataset_config(dataset_key: str) -> dict:
    """Get dataset configuration by key."""
    if dataset_key not in DATASETS:
        raise ValueError(f"Unknown dataset: {dataset_key}")
    return DATASETS[dataset_key]


def list_dataset_files() -> dict:
    """List all dataset files and their existence."""
    return {
        "historical_csv": HISTORICAL_CSV.exists(),
        "historical_jsonl": HISTORICAL_JSONL.exists(),
        "post_phase11_csv": POST_PHASE11_CSV.exists(),
        "post_phase11_jsonl": POST_PHASE11_JSONL.exists(),
        "demo_mocked_csv": DEMO_MOCKED_CSV.exists(),
        "demo_mocked_jsonl": DEMO_MOCKED_JSONL.exists(),
        "legacy_csv": LEGACY_CSV.exists(),
        "tasks_json": TASKS_JSON.exists(),
    }