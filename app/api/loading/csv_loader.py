"""CSV data loading utilities."""

import csv
from pathlib import Path
from typing import Any


def load_csv(file_path: Path) -> list[dict[str, Any]]:
    """
    Load CSV file with UTF-8 encoding.

    Returns list of dictionaries with empty strings for missing fields.
    """
    if not file_path.exists():
        return []

    records = []
    with open(file_path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            # Convert empty strings to None for numeric fields
            normalized = {}
            for key, value in row.items():
                if value == "":
                    normalized[key] = None
                else:
                    normalized[key] = value
            records.append(normalized)
    return records


def load_csvs(paths: list[Path]) -> list[dict[str, Any]]:
    """Load multiple CSV files and concatenate."""
    all_records = []
    for path in paths:
        records = load_csv(path)
        all_records.extend(records)
    return all_records


def get_csv_fields(file_path: Path) -> list[str]:
    """Get field names from CSV header."""
    if not file_path.exists():
        return []
    with open(file_path, "r", encoding="utf-8") as f:
        reader = csv.reader(f)
        return next(reader, [])