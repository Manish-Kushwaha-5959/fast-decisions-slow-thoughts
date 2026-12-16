"""
Read-only planner-specification audit over campaign JSONL records.

Each mode run makes its own planner call, so the planner-generated
``allowed_tools`` / ``required_tools`` recorded in
``raw_execution.task_specification`` can differ across modes and
repetitions for the same task (observed once historically). This
tool surfaces those differences without touching the treatment:
per (task, mode, repetition) it reports the recorded spec and flags

- ``empty_allowed``      -- allowed_tools is an empty list
- ``empty_required``     -- required_tools is an empty list
- ``required_mismatch``  -- required != task verification.required_tools
- ``required_not_subset_of_expected`` -- required has tools outside
  the task's expected_tools (when the task dataset is available)

It never writes to ``experiments/`` and never modifies its input.

Usage:
    python scripts/audit_specifications.py experiments/day2_dev_mocked/benchmark_results.jsonl
    python scripts/audit_specifications.py <file.jsonl> --tasks data/tasks_safeguarded_v2.json
"""

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from evaluation.task_verifier import load_tasks  # noqa: E402


def audit_records(records, tasks_by_id=None):
    """Return one audit row per record carrying a task specification."""
    tasks_by_id = tasks_by_id or {}
    rows = []
    for record in records:
        if not isinstance(record, dict):
            continue
        raw = record.get("raw_execution") or {}
        spec = raw.get("task_specification") if isinstance(raw, dict) else None
        if not isinstance(spec, dict) or not spec:
            continue
        task_id = record.get("task_id", "")
        task = tasks_by_id.get(task_id, {})
        verification = task.get("verification", {}) if isinstance(task, dict) else {}
        required = spec.get("required_tools") or []
        allowed = spec.get("allowed_tools") or []
        flags = []
        if not allowed:
            flags.append("empty_allowed")
        if not required:
            flags.append("empty_required")
        expected_required = verification.get("required_tools")
        if expected_required is not None and list(required) != list(expected_required):
            flags.append("required_mismatch")
        expected_tools = task.get("expected_tools") if isinstance(task, dict) else None
        if expected_tools and any(t not in expected_tools for t in required):
            flags.append("required_not_subset_of_expected")
        rows.append({
            "task_id": task_id,
            "mode": record.get("mode"),
            "repetition": record.get("repetition"),
            "allowed_tools": list(allowed),
            "required_tools": list(required),
            "flags": flags,
        })
    return rows


def divergence_summary(rows):
    """Group specs by task and report tasks whose spec varies by run."""
    by_task = {}
    for row in rows:
        key = (tuple(row["allowed_tools"]), tuple(row["required_tools"]))
        by_task.setdefault(row["task_id"], set()).add(key)
    return {
        task_id: len(specs)
        for task_id, specs in sorted(by_task.items())
        if len(specs) > 1
    }


def main():
    parser = argparse.ArgumentParser(
        description="Read-only planner-specification audit of a campaign JSONL."
    )
    parser.add_argument("records", help="Campaign benchmark_results.jsonl to audit.")
    parser.add_argument(
        "--tasks", default=None,
        help="Task dataset for required/expected comparisons "
             "(default: data/tasks_safeguarded_v2.json when present).",
    )
    args = parser.parse_args()

    tasks_by_id = {}
    tasks_path = args.tasks
    if tasks_path is None:
        candidate = PROJECT_ROOT / "data" / "tasks_safeguarded_v2.json"
        if candidate.exists():
            tasks_path = str(candidate)
    if tasks_path:
        try:
            tasks_by_id = {t["id"]: t for t in load_tasks(tasks_path)}
        except Exception as exc:  # noqa: BLE001 — audit continues unannotated
            print(f"warning: could not load tasks ({exc}); "
                  "mismatch flags unavailable", file=sys.stderr)

    records = []
    with Path(args.records).open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                records.append(json.loads(line))

    rows = audit_records(records, tasks_by_id)
    divergent = divergence_summary(rows)
    flagged = [r for r in rows if r["flags"]]

    print(f"records with a task_specification: {len(rows)}")
    print(f"records with flags: {len(flagged)}")
    for row in flagged:
        print(f"  FLAG {row['task_id']} mode={row['mode']} "
              f"rep={row['repetition']} flags={row['flags']} "
              f"allowed={row['allowed_tools']} required={row['required_tools']}")
    print(f"tasks with divergent specs across runs: "
          f"{len(divergent)} {divergent}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
