"""Metric aggregation service.

Mirrors the logic in ``app.py`` helpers and ``evaluation/metrics.py``
so API responses match the Streamlit dashboard and the research
evaluation module.
"""

from statistics import median
from typing import Any, Optional

from app.api.config.constants import MODES, OUTCOME_VERIFIED, OUTCOME_FAILED, OUTCOME_UNVERIFIABLE


def safe_float(value: Any) -> Optional[float]:
    """Parse value to float; None when missing/invalid."""
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def safe_int(value: Any) -> Optional[int]:
    """Parse value to int; None when missing/invalid."""
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def get_mode_success_rates(records: list[dict]) -> dict:
    """Per-mode verified / agent-reported success counts."""
    modes = {
        m: {
            "verified_succ": 0,
            "verified_fail": 0,
            "unverifiable": 0,
            "agent_succ": 0,
            "run_count": 0,
        }
        for m in MODES
    }
    for record in records:
        mode = record.get("mode", "")
        if mode not in modes:
            continue
        modes[mode]["run_count"] += 1

        # Use top-level outcome field (from CSV normalization), not
        # the nested verification dict, so missing JSONL doesn't drop outcomes.
        outcome = record.get("outcome")
        if outcome == OUTCOME_VERIFIED:
            modes[mode]["verified_succ"] += 1
        elif outcome == OUTCOME_FAILED:
            modes[mode]["verified_fail"] += 1
        else:
            modes[mode]["unverifiable"] += 1

        if str(record.get("agent_reported_success", "")).lower() == "true":
            modes[mode]["agent_succ"] += 1
    return modes


def get_latency_data(records: list[dict]) -> dict:
    """Per-mode list of total latency values (seconds)."""
    latencies = {m: [] for m in MODES}
    for record in records:
        mode = record.get("mode", "")
        if mode not in latencies:
            continue
        latency = safe_float(record.get("total_latency_seconds"))
        if latency is not None:
            latencies[mode].append(latency)
    return latencies


def get_token_data(records: list[dict]) -> dict:
    """Per-mode token lists (Groq / Jev / combined)."""
    tokens = {
        m: {"llm_total": [], "jev_total": [], "combined": []}
        for m in MODES
    }
    for record in records:
        mode = record.get("mode", "")
        if mode not in tokens:
            continue
        llm_total = safe_int(record.get("llm_total_tokens"))
        jev_total = safe_int(record.get("jev_total_tokens"))
        combined = safe_int(record.get("combined_tokens"))
        if llm_total is not None:
            tokens[mode]["llm_total"].append(float(llm_total))
        if jev_total is not None:
            tokens[mode]["jev_total"].append(float(jev_total))
        if combined is not None:
            tokens[mode]["combined"].append(float(combined))
    return tokens


def get_escalation_data(records: list[dict]) -> dict:
    """Per-mode escalation counts from the CSV columns."""
    escalations = {
        m: {"count": 0, "tool_selection": 0, "completion": 0, "succeeded": 0}
        for m in MODES
    }
    for record in records:
        mode = record.get("mode", "")
        if mode not in escalations:
            continue
        count = safe_int(record.get("escalation_count")) or 0
        tool_sel = safe_int(record.get("tool_selection_escalations")) or 0
        completion = safe_int(record.get("completion_escalations")) or 0
        succeeded = safe_int(record.get("escalation_succeeded_count")) or 0
        escalations[mode]["count"] += count
        escalations[mode]["tool_selection"] += tool_sel
        escalations[mode]["completion"] += completion
        escalations[mode]["succeeded"] += succeeded
    return escalations


def get_cost_data(records: list[dict]) -> dict:
    """Per-mode economic cost data (Phase 11)."""
    costs = {
        m: {
            "runs": 0,
            "groq_estimated": 0.0,
            "jev_estimated": 0.0,
            "total_estimated": 0.0,
            "groq_actual": None,
            "jev_actual": None,
            "total_actual": None,
            "pricing_version": None,
            "has_cost_data": False,
            "usage_methods": set(),
        }
        for m in MODES
    }
    for record in records:
        mode = record.get("mode", "")
        if mode not in costs:
            continue
        costs[mode]["runs"] += 1

        estimated = safe_float(record.get("total_estimated_cost"))
        if estimated is not None:
            costs[mode]["has_cost_data"] = True
            costs[mode]["total_estimated"] += estimated
            costs[mode]["groq_estimated"] += (
                safe_float(record.get("groq_estimated_cost")) or 0.0
            )
            costs[mode]["jev_estimated"] += (
                safe_float(record.get("jev_estimated_cost")) or 0.0
            )

            groq_act = safe_float(record.get("groq_actual_cost"))
            jev_act = safe_float(record.get("jev_actual_cost"))
            total_act = safe_float(record.get("total_actual_cost"))
            if groq_act is not None:
                costs[mode]["groq_actual"] = (
                    (costs[mode]["groq_actual"] or 0.0) + groq_act
                )
            if jev_act is not None:
                costs[mode]["jev_actual"] = (
                    (costs[mode]["jev_actual"] or 0.0) + jev_act
                )
            if total_act is not None:
                costs[mode]["total_actual"] = (
                    (costs[mode]["total_actual"] or 0.0) + total_act
                )

            version = record.get("pricing_version")
            if version:
                costs[mode]["pricing_version"] = version

        method = record.get("usage_measurement_method")
        if method:
            costs[mode]["usage_methods"].add(method)
    return costs


def compute_mode_aggregates(records: list[dict]) -> dict:
    """
    Compute full per-mode aggregate table.

    Returns {mode: {...}} with success rates, latency stats, token means,
    escalation counts and cost aggregates. Missing values stay None.
    """
    mode_stats = get_mode_success_rates(records)
    latencies = get_latency_data(records)
    tokens = get_token_data(records)
    escalations = get_escalation_data(records)
    costs = get_cost_data(records)

    aggregates: dict[str, dict] = {}
    for mode in MODES:
        stats = mode_stats[mode]
        lats = latencies.get(mode, [])
        combined = tokens.get(mode, {}).get("combined", [])
        llm = tokens.get(mode, {}).get("llm_total", [])
        jev = tokens.get(mode, {}).get("jev_total", [])
        cost = costs[mode]

        aggregates[mode] = {
            "mode": mode,
            "run_count": stats["run_count"],
            "verified_successes": stats["verified_succ"],
            "verified_failures": stats["verified_fail"],
            "unverifiable": stats["unverifiable"],
            "agent_reported_successes": stats["agent_succ"],
            "verified_success_rate": (
                stats["verified_succ"] / stats["run_count"]
                if stats["run_count"] else None
            ),
            "agent_reported_success_rate": (
                stats["agent_succ"] / stats["run_count"]
                if stats["run_count"] else None
            ),
            "latency_mean": sum(lats) / len(lats) if lats else None,
            "latency_median": median(lats) if lats else None,
            "latency_min": min(lats) if lats else None,
            "latency_max": max(lats) if lats else None,
            "combined_tokens_mean": (
                sum(combined) / len(combined) if combined else None
            ),
            "llm_tokens_mean": sum(llm) / len(llm) if llm else None,
            "jev_tokens_mean": sum(jev) / len(jev) if jev else None,
            "combined_tokens_total": sum(combined) if combined else None,
            "escalation_count": escalations[mode]["count"],
            "tool_selection_escalations": escalations[mode]["tool_selection"],
            "completion_escalations": escalations[mode]["completion"],
            "escalation_succeeded": escalations[mode]["succeeded"],
            "has_cost_data": cost["has_cost_data"],
            "groq_estimated_cost": cost["groq_estimated"] if cost["has_cost_data"] else None,
            "jev_estimated_cost": cost["jev_estimated"] if cost["has_cost_data"] else None,
            "total_estimated_cost": cost["total_estimated"] if cost["has_cost_data"] else None,
            "groq_actual_cost": cost["groq_actual"] if cost["has_cost_data"] else None,
            "total_actual_cost": cost["total_actual"] if cost["has_cost_data"] else None,
            "avg_cost_per_task": (
                cost["total_estimated"] / cost["runs"]
                if cost["has_cost_data"] and cost["runs"] else None
            ),
            "pricing_version": cost["pricing_version"],
            "usage_methods": sorted(cost["usage_methods"]) if cost["usage_methods"] else None,
        }
    return aggregates


def compute_overview_stats(records: list[dict]) -> dict:
    """Compute overview statistics for the overview endpoint."""
    mocked = sum(1 for r in records if str(r.get("execution_type", "")).lower() == "mocked")
    live = sum(1 for r in records if str(r.get("execution_type", "")).lower() == "live")

    mode_distribution = {}
    verification_distribution = {}
    latencies_all = []
    llm_tokens_all = []
    jev_tokens_all = []
    combined_tokens_all = []
    escalation_total = 0
    escalation_tool = 0
    escalation_completion = 0
    escalation_succeeded = 0
    cost_data_present = False
    total_estimated = 0.0
    groq_estimated = 0.0
    jev_estimated = 0.0

    for mode in MODES:
        mode_distribution[mode] = 0
    for outcome in [OUTCOME_VERIFIED, OUTCOME_FAILED, OUTCOME_UNVERIFIABLE]:
        verification_distribution[outcome] = 0

    for record in records:
        mode = record.get("mode")
        if mode in mode_distribution:
            mode_distribution[mode] += 1

        outcome = record.get("outcome")
        if outcome in verification_distribution:
            verification_distribution[outcome] += 1

        latency = safe_float(record.get("total_latency_seconds"))
        if latency is not None:
            latencies_all.append(latency)

        llm_total = safe_int(record.get("llm_total_tokens"))
        if llm_total is not None:
            llm_tokens_all.append(llm_total)

        jev_total = safe_int(record.get("jev_total_tokens"))
        if jev_total is not None:
            jev_tokens_all.append(jev_total)

        combined = safe_int(record.get("combined_tokens"))
        if combined is not None:
            combined_tokens_all.append(combined)

        esc_count = safe_int(record.get("escalation_count")) or 0
        esc_tool = safe_int(record.get("tool_selection_escalations")) or 0
        esc_completion = safe_int(record.get("completion_escalations")) or 0
        esc_succeeded = safe_int(record.get("escalation_succeeded_count")) or 0
        escalation_total += esc_count
        escalation_tool += esc_tool
        escalation_completion += esc_completion
        escalation_succeeded += esc_succeeded

        est = safe_float(record.get("total_estimated_cost"))
        if est is not None:
            cost_data_present = True
            total_estimated += est
            groq_estimated += safe_float(record.get("groq_estimated_cost")) or 0.0
            jev_estimated += safe_float(record.get("jev_estimated_cost")) or 0.0

    return {
        "total_runs": len(records),
        "mocked_runs": mocked,
        "live_runs": live,
        "mode_distribution": mode_distribution,
        "verification_distribution": verification_distribution,
        "latency_stats": {
            "mean": sum(latencies_all) / len(latencies_all) if latencies_all else None,
            "median": median(latencies_all) if latencies_all else None,
            "min": min(latencies_all) if latencies_all else None,
            "max": max(latencies_all) if latencies_all else None,
        },
        "token_means": {
            "llm_mean": sum(llm_tokens_all) / len(llm_tokens_all) if llm_tokens_all else None,
            "jev_mean": sum(jev_tokens_all) / len(jev_tokens_all) if jev_tokens_all else None,
            "combined_mean": sum(combined_tokens_all) / len(combined_tokens_all) if combined_tokens_all else None,
        },
        "escalation_stats": {
            "total_escalations": escalation_total,
            "tool_selection_escalations": escalation_tool,
            "completion_escalations": escalation_completion,
            "escalation_succeeded": escalation_succeeded,
        },
        "cost_aggregates": {
            "has_cost_data": cost_data_present,
            "total_estimated_cost": total_estimated if cost_data_present else None,
            "groq_estimated_cost": groq_estimated if cost_data_present else None,
            "jev_estimated_cost": jev_estimated if cost_data_present else None,
        },
    }


def compute_mode_comparison(records: list[dict]) -> dict:
    """Compute per-mode comparison metrics."""
    aggregates = compute_mode_aggregates(records)

    baseline_mode = "A"
    compared_modes = ["B", "C"]

    success_rate_comparison = {}
    latency_comparison = {}
    token_comparison = {}
    escalation_comparison = {}
    cost_comparison = {}

    for mode in MODES:
        agg = aggregates[mode]
        if agg["run_count"] > 0:
            success_rate_comparison[mode] = {
                "verified_rate": agg["verified_success_rate"],
                "agent_rate": agg["agent_reported_success_rate"],
            }
            latency_comparison[mode] = {
                "mean": agg["latency_mean"],
                "median": agg["latency_median"],
                "min": agg["latency_min"],
                "max": agg["latency_max"],
            }
            token_comparison[mode] = {
                "llm_mean": agg["llm_tokens_mean"],
                "jev_mean": agg["jev_tokens_mean"],
                "combined_mean": agg["combined_tokens_mean"],
            }
            esc_count = agg["escalation_count"]
            run_count = agg["run_count"]
            escalation_comparison[mode] = {
                "count": esc_count,
                "tool_selection": agg["tool_selection_escalations"],
                "completion": agg["completion_escalations"],
                "succeeded": agg["escalation_succeeded"],
                "frequency": esc_count / run_count if run_count else None,
            }
            if agg["has_cost_data"]:
                cost_comparison[mode] = {
                    "groq_estimated": agg["groq_estimated_cost"],
                    "jev_estimated": agg["jev_estimated_cost"],
                    "total_estimated": agg["total_estimated_cost"],
                    "groq_actual": agg["groq_actual_cost"],
                    "total_actual": agg["total_actual_cost"],
                    "avg_cost_per_task": agg["avg_cost_per_task"],
                    "pricing_version": agg["pricing_version"],
                }
            else:
                cost_comparison[mode] = {
                    "groq_estimated": None,
                    "jev_estimated": None,
                    "total_estimated": None,
                    "groq_actual": None,
                    "total_actual": None,
                    "avg_cost_per_task": None,
                    "pricing_version": None,
                }

    return {
        "baseline_mode": baseline_mode,
        "compared_modes": compared_modes,
        "success_rate_comparison": success_rate_comparison,
        "latency_comparison": latency_comparison,
        "token_comparison": token_comparison,
        "escalation_comparison": escalation_comparison,
        "cost_comparison": {
            "has_cost_data": any(v.get("total_estimated") is not None for v in cost_comparison.values()),
            "when_available": cost_comparison,
        },
    }


def compute_escalation_summary(records: list[dict]) -> dict:
    """Compute escalation summary across modes."""
    aggregates = compute_mode_aggregates(records)

    per_mode = {}
    for mode in MODES:
        agg = aggregates[mode]
        run_count = agg["run_count"]
        esc_count = agg["escalation_count"]
        per_mode[mode] = {
            "count": esc_count,
            "tool_selection": agg["tool_selection_escalations"],
            "completion": agg["completion_escalations"],
            "succeeded": agg["escalation_succeeded"],
            "frequency": esc_count / run_count if run_count else 0,
        }

    overall_escalations = sum(m["count"] for m in per_mode.values())
    total_runs = sum(agg["run_count"] for agg in aggregates.values())
    overall_frequency = overall_escalations / total_runs if total_runs else 0
    succeeded_total = sum(m["succeeded"] for m in per_mode.values())
    success_rate_after_escalation = (
        succeeded_total / overall_escalations if overall_escalations else None
    )

    breakdown_total = sum(m["tool_selection"] + m["completion"] for m in per_mode.values())
    tool_selection_pct = (
        (sum(m["tool_selection"] for m in per_mode.values()) / breakdown_total) * 100
        if breakdown_total else None
    )
    completion_pct = (
        (sum(m["completion"] for m in per_mode.values()) / breakdown_total) * 100
        if breakdown_total else None
    )

    return {
        "per_mode": per_mode,
        "overall": {
            "total_escalations": overall_escalations,
            "overall_frequency": overall_frequency,
            "success_rate_after_escalation": success_rate_after_escalation,
            "escalation_breakdown": {
                "tool_selection_pct": tool_selection_pct,
                "completion_pct": completion_pct,
            },
        },
    }