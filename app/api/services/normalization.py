"""Data normalization and type coercion for API responses."""

from typing import Any, Optional


def safe_float(value: Any) -> Optional[float]:
    """Parse a value to float; None when missing/invalid."""
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def safe_int(value: Any) -> Optional[int]:
    """Parse a value to int; None when missing/invalid."""
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def safe_bool(value: Any) -> Optional[bool]:
    """Parse a boolean value; None when missing/invalid."""
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in ("true", "1", "yes", "y", "t"):
            return True
        if lowered in ("false", "0", "no", "n", "f"):
            return False
    return None


def normalize_agent_reported_success(value: Any) -> Optional[bool]:
    """Normalize agent_reported_success string to bool; None when missing."""
    return safe_bool(value)


def normalize_outcome(value: Any) -> str:
    """Normalize outcome string to one of verified/failed/unverifiable/None."""
    if value is None:
        return None
    if isinstance(value, dict):
        value = value.get("outcome")
    if value is None:
        return None
    if isinstance(value, str):
        outcome = value.strip().lower()
        if outcome in ("verified", "failed", "unverifiable"):
            return outcome
    return None


def normalize_execution_type(value: Any) -> str:
    """Normalize execution_type string to lowercase."""
    if value is None:
        return None
    if isinstance(value, str):
        return value.strip().lower()
    if isinstance(value, dict):
        return value.get("execution_type", None)
    return None


def normalize_mode(value: Any) -> Optional[str]:
    """Normalize mode string to uppercase single char."""
    if value is None:
        return None
    if isinstance(value, str):
        mode = value.strip().upper()
        if mode in ("A", "B", "C"):
            return mode
    return None


def normalize_cost_values(record: dict[str, Any]) -> dict[str, Any]:
    """
    Normalize cost-related fields for one record.

    Returns cost fields with None for missing values, never fabricated zeros.
    """
    groq_estimated = safe_float(record.get("groq_estimated_cost"))
    jev_estimated = safe_float(record.get("jev_estimated_cost"))
    total_estimated = safe_float(record.get("total_estimated_cost"))
    groq_actual = safe_float(record.get("groq_actual_cost"))
    jev_actual = safe_float(record.get("jev_actual_cost"))
    total_actual = safe_float(record.get("total_actual_cost"))

    has_cost_data = any(
        record.get(field) is not None
        for field in [
            "groq_estimated_cost", "jev_estimated_cost", "total_estimated_cost",
            "groq_actual_cost", "jev_actual_cost", "total_actual_cost",
        ]
    )

    return {
        "groq_estimated_cost": groq_estimated,
        "jev_estimated_cost": jev_estimated,
        "total_estimated_cost": total_estimated,
        "groq_actual_cost": groq_actual,
        "jev_actual_cost": jev_actual,
        "total_actual_cost": total_actual,
        "has_cost_data": has_cost_data,
        "usage_measurement_method": record.get("usage_measurement_method"),
        "pricing_version": record.get("pricing_version"),
        "pricing_date": record.get("pricing_date"),
        "cost_per_successful_task": safe_float(record.get("cost_per_successful_task")),
        "cost_per_failed_task": safe_float(record.get("cost_per_failed_task")),
        "groq_cost_contribution": safe_float(record.get("groq_cost_contribution")),
        "jev_cost_contribution": safe_float(record.get("jev_cost_contribution")),
    }


def normalize_record(record: dict[str, Any]) -> dict[str, Any]:
    """
    Normalize a raw record into the API response shape.

    Keeps all fields, applies safe type coercion, keeps missing values as None.

    Research integrity rules enforced:
    - Mode A has no Jev token usage; Jev fields are always None (never 0).
    - Missing values remain null / N-A, never fabricated as zero.
    - Groq (llm_*) and Jev (jev_*) tokens remain separate.
    """
    normalized = dict(record)

    normalized["run_id"] = record.get("run_id") or record.get("runId")
    normalized["mode"] = normalize_mode(record.get("mode"))
    normalized["task_id"] = record.get("task_id") or record.get("task")
    normalized["execution_type"] = normalize_execution_type(record.get("execution_type"))
    normalized["repetition"] = safe_int(record.get("repetition"))
    normalized["outcome"] = normalize_outcome(record.get("outcome"))
    normalized["agent_reported_success"] = normalize_agent_reported_success(
        record.get("agent_reported_success")
    )

    normalized["iterations"] = safe_int(record.get("iterations"))
    normalized["tool_calls"] = safe_int(record.get("tool_calls"))
    normalized["tool_execution_failures"] = safe_int(record.get("tool_execution_failures"))

    normalized["llm_input_tokens"] = safe_int(record.get("llm_input_tokens"))
    normalized["llm_output_tokens"] = safe_int(record.get("llm_output_tokens"))
    normalized["llm_total_tokens"] = safe_int(record.get("llm_total_tokens"))

    # Mode A has no Jev involvement — Jev fields are always None, never 0.
    # This enforces the research integrity rule that Jev token usage is
    # absent for Mode A rows, even if the source CSV has 0 values.
    mode_value = normalized.get("mode")
    if mode_value == "A":
        normalized["jev_input_tokens"] = None
        normalized["jev_output_tokens"] = None
        normalized["jev_total_tokens"] = None
    else:
        normalized["jev_input_tokens"] = safe_int(record.get("jev_input_tokens"))
        normalized["jev_output_tokens"] = safe_int(record.get("jev_output_tokens"))
        normalized["jev_total_tokens"] = safe_int(record.get("jev_total_tokens"))

    normalized["combined_tokens"] = safe_int(record.get("combined_tokens"))
    normalized["llm_latency_seconds"] = safe_float(record.get("llm_latency_seconds"))
    normalized["jev_latency_seconds"] = safe_float(
        record.get("jev_latency_seconds") if mode_value != "A" else None
    )
    normalized["tool_latency_seconds"] = safe_float(record.get("tool_latency_seconds"))
    normalized["total_latency_seconds"] = safe_float(record.get("total_latency_seconds"))

    normalized["escalation_count"] = safe_int(record.get("escalation_count"))
    normalized["tool_selection_escalations"] = safe_int(record.get("tool_selection_escalations"))
    normalized["completion_escalations"] = safe_int(record.get("completion_escalations"))
    normalized["escalation_succeeded_count"] = safe_int(record.get("escalation_succeeded_count"))

    normalized["termination_reason"] = record.get("termination_reason")
    normalized["error"] = record.get("error")

    # Normalization of nested verification
    verification = record.get("verification")
    if isinstance(verification, dict):
        normalized["verification"] = {
            "task_id": verification.get("task_id"),
            "outcome": normalize_outcome(verification.get("outcome")),
            "checks": verification.get("checks") or [],
            "reason": verification.get("reason"),
            "agent_reported_success": verification.get("agent_reported_success"),
        }
    else:
        normalized["verification"] = verification

    # Normalization of nested raw_execution
    raw_execution = record.get("raw_execution")
    if isinstance(raw_execution, dict):
        normalized["raw_execution"] = raw_execution
    else:
        normalized["raw_execution"] = raw_execution

    # Cost normalization
    normalized["cost"] = normalize_cost_values(record)

    # Dataset tagging
    normalized["dataset"] = record.get("dataset")

    # Remove internal fields
    normalized.pop("task", None)

    return normalized
