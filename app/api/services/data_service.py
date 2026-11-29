"""Central data service that loads, normalizes, filters, and aggregates data."""

from typing import Any, Optional

from app.api.config.paths import (
    DEMO_MOCKED_CSV,
    HISTORICAL_CSV,
    HISTORICAL_JSONL,
    POST_PHASE11_CSV,
    POST_PHASE11_JSONL,
)
from app.api.loading.csv_loader import load_csv
from app.api.loading.jsonl_loader import join_csv_and_jsonl, load_jsonl
from app.api.services import filtering, metrics
from app.api.services.normalization import normalize_record


class DataService:
    """Read-only service for loading and serving benchmark data."""

    def __init__(self) -> None:
        self._all_records: list[dict[str, Any]] = []
        self._loaded = False

    def load_all(self) -> list[dict[str, Any]]:
        """Load all datasets and return normalized records."""
        if self._loaded:
            return self._all_records

        records = []

        # Historical dataset (contains mocked + live rows)
        historical = load_csv(HISTORICAL_CSV)
        historical_jsonl = load_jsonl(HISTORICAL_JSONL)
        joined_historical = join_csv_and_jsonl(historical, historical_jsonl)
        for record in joined_historical:
            record["dataset"] = "historical_mocked"
            records.append(normalize_record(record))

        # Post-Phase 11 mocked dataset
        post11 = load_csv(POST_PHASE11_CSV)
        post11_jsonl = load_jsonl(POST_PHASE11_JSONL)
        joined_post11 = join_csv_and_jsonl(post11, post11_jsonl)
        for record in joined_post11:
            record["dataset"] = "post_phase11_mocked"
            records.append(normalize_record(record))

        # Demo mocked dataset
        demo = load_csv(DEMO_MOCKED_CSV)
        for record in demo:
            record["dataset"] = "demo_mocked"
            records.append(normalize_record(record))

        self._all_records = records
        self._loaded = True
        return records

    def get_records(
        self,
        dataset: Optional[str] = None,
        mode: Optional[str] = None,
        execution_type: Optional[str] = None,
        task_id: Optional[str] = None,
        verification_outcome: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        """Load and filter records."""
        records = self.load_all()

        if dataset and dataset != "All":
            records = [r for r in records if r.get("dataset") == dataset]

        records = filtering.apply_filters(
            records,
            mode=mode,
            execution_type=execution_type,
            task_id=task_id,
            verification_outcome=verification_outcome,
        )

        return records

    def get_overview(self, records: Optional[list[dict]] = None) -> dict:
        """Compute overview statistics."""
        if records is None:
            records = self.load_all()
        return metrics.compute_overview_stats(records)

    def get_mode_aggregates(self, records: Optional[list[dict]] = None) -> dict:
        """Compute per-mode aggregates."""
        if records is None:
            records = self.load_all()
        return metrics.compute_mode_aggregates(records)

    def get_mode_comparison(self, records: Optional[list[dict]] = None) -> dict:
        """Compute mode comparison."""
        if records is None:
            records = self.load_all()
        return metrics.compute_mode_comparison(records)

    def get_escalation_summary(self, records: Optional[list[dict]] = None) -> dict:
        """Compute escalation summary."""
        if records is None:
            records = self.load_all()
        return metrics.compute_escalation_summary(records)
