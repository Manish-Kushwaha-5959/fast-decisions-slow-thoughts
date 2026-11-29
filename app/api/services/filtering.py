"""Query parameter filtering utilities."""

from typing import Any, Optional


def apply_filters(
    records: list[dict],
    mode: Optional[str] = None,
    execution_type: Optional[str] = None,
    task_id: Optional[str] = None,
    verification_outcome: Optional[str] = None,
    dataset: Optional[str] = None,
) -> list[dict]:
    """
    Apply filters to records.

    All filters are optional. "All" or None means no filter.
    """
    filtered = records

    if mode and mode not in ("All", "all"):
        filtered = [r for r in filtered if r.get("mode") == mode]

    if execution_type and execution_type not in ("All", "all"):
        filtered = [
            r for r in filtered
            if str(r.get("execution_type", "")).lower() == execution_type.lower()
        ]

    if task_id:
        filtered = [r for r in filtered if r.get("task_id") == task_id]

    if verification_outcome and verification_outcome not in ("All", "all"):
        filtered = [
            r for r in filtered
            if r.get("outcome") == verification_outcome
        ]

    if dataset and dataset not in ("All", "all"):
        filtered = [r for r in filtered if r.get("dataset") == dataset]

    return filtered


def paginate(
    records: list[dict],
    limit: Optional[int] = None,
    offset: Optional[int] = None,
) -> tuple[list[dict], int]:
    """Apply pagination and return paginated records + total count."""
    total = len(records)
    if limit is None:
        limit = 100
    if offset is None:
        offset = 0
    end = min(offset + limit, total)
    return records[offset:end], total


def get_filters_applied(
    mode: Optional[str] = None,
    execution_type: Optional[str] = None,
    task_id: Optional[str] = None,
    verification_outcome: Optional[str] = None,
    dataset: Optional[str] = None,
) -> dict:
    """Return dictionary of filters applied for response metadata."""
    return {
        "mode": mode or "All",
        "execution_type": execution_type or "All",
        "task_id": task_id,
        "verification_outcome": verification_outcome or "All",
        "dataset": dataset or "All",
    }