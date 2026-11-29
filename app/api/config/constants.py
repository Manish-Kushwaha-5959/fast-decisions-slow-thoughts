"""Shared constants for the FastAPI backend."""

# API version
API_VERSION = "v1"

API_PREFIX = "/api/v1"

# Default dataset used when no dataset query param is specified
DEFAULT_DATASET = "post_phase11_mocked"

# Pagination defaults
DEFAULT_LIMIT = 100
MAX_LIMIT = 500
DEFAULT_OFFSET = 0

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


def normalize_dataset(dataset: str) -> str:
    """Normalize dataset identifier."""
    if dataset is None or dataset == "All" or dataset == "all":
        return "all"
    key = dataset.lower().strip()
    aliases = {
        "historical": "historical_mocked",
        "historical_mocked": "historical_mocked",
        "post_phase11": "post_phase11_mocked",
        "post_phase_11": "post_phase11_mocked",
        "post_phase11_mocked": "post_phase11_mocked",
        "post11": "post_phase11_mocked",
        "demo": "demo_mocked",
        "demo_mocked": "demo_mocked",
        "live": "live",
    }
    return aliases.get(key, key)
