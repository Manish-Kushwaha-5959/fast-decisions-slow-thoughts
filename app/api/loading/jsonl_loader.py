"""JSONL data loading utilities."""

import json
from pathlib import Path
from typing import Any


def load_jsonl(file_path: Path) -> list[dict[str, Any]]:
    """
    Load JSONL file with UTF-8 encoding.

    Each line is parsed as a JSON object. Malformed lines are skipped.
    """
    if not file_path.exists():
        return []

    records = []
    with open(file_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                record = json.loads(line)
                if isinstance(record, dict):
                    records.append(record)
            except json.JSONDecodeError:
                # Skip malformed lines
                continue
    return records


def load_jsonl_indexed(file_path: Path, key: str = "run_id") -> dict[str, dict[str, Any]]:
    """Load JSONL and index by a key field."""
    records = load_jsonl(file_path)
    return {rec.get(key): rec for rec in records if rec.get(key)}


def join_csv_and_jsonl(
    csv_records: list[dict[str, Any]],
    jsonl_records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Join CSV records with JSONL records by run_id.

    Adds verification and raw_execution from JSONL to CSV records.
    """
    jsonl_by_id = {rec.get("run_id"): rec for rec in jsonl_records if rec.get("run_id")}
    merged = []
    for row in csv_records:
        record = dict(row)
        jr = jsonl_by_id.get(record.get("run_id", ""))
        if jr:
            record["verification"] = jr.get("verification", {})
            record["raw_execution"] = jr.get("raw_execution", {})
        merged.append(record)
    return merged