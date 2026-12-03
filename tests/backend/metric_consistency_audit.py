"""Metric consistency audit: frontend computeModeAggregates vs backend compute_mode_aggregates.

Replicates the frontend metric-calculators.ts computeModeAggregates logic in Python
and compares the numeric output for identical datasets/filters from the running
FastAPI backend.
"""

import sys
import json
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from app.api.services.data_service import DataService

BASE = "http://127.0.0.1:8000"
DATA_SERVICE = DataService()


def api_get(path, params=None):
    url = BASE + path
    if params:
        qs_parts = []
        for k, v in params.items():
            if v is None:
                continue
            if isinstance(v, bool):
                qs_parts.append(f"{k}={str(v).lower()}")
            else:
                qs_parts.append(f"{k}={v}")
        qs = "&".join(qs_parts)
        url += ("?" + qs) if qs else ""
    with urllib.request.urlopen(url) as r:
        return json.load(r)


# ── Backend metrics via API ──
def backend_summary(dataset=None, mode=None, execution_type=None, verification_outcome=None, task_id=None):
    params = dict(dataset=dataset, mode=mode, execution_type=execution_type,
                  verification_outcome=verification_outcome, task_id=task_id)
    params = {k: v for k, v in params.items() if v is not None}
    d = api_get("/api/v1/benchmarks/summary", params)
    return d["data"]


def backend_overview():
    return api_get("/api/v1/overview")["data"]


# ── Frontend helpers replicated in Python ──
def safe_float(v):
    if v is None:
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def safe_int(v):
    if v is None:
        return None
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def count_verification_outcomes(records):
    counts = {"verified": 0, "failed": 0, "unverifiable": 0}
    for r in records:
        o = r.get("outcome")
        if o == "verified":
            counts["verified"] += 1
        elif o == "failed":
            counts["failed"] += 1
        elif o == "unverifiable":
            counts["unverifiable"] += 1
    return counts


def calc_latency_stats(records, field="total_latency_seconds"):
    vals = []
    for r in records:
        v = safe_float(r.get(field))
        if v is not None:
            vals.append(v)
    if not vals:
        return {"mean": None, "median": None, "min": None, "max": None}
    vals.sort()
    n = len(vals)
    return {
        "mean": sum(vals) / n,
        "median": vals[n // 2],
        "min": vals[0],
        "max": vals[-1],
    }


def calc_token_means(records):
    llm_sum = llm_cnt = 0
    jev_sum = jev_cnt = 0
    comb_sum = comb_cnt = 0
    for r in records:
        llm = safe_int(r.get("llm_total_tokens"))
        if llm is not None:
            llm_sum += llm
            llm_cnt += 1
        jev = safe_int(r.get("jev_total_tokens"))
        if jev is not None:
            jev_sum += jev
            jev_cnt += 1
        comb = safe_int(r.get("combined_tokens"))
        if comb is not None:
            comb_sum += comb
            comb_cnt += 1
    return {
        "llm_mean": llm_sum / llm_cnt if llm_cnt else None,
        "jev_mean": jev_sum / jev_cnt if jev_cnt else None,
        "combined_mean": comb_sum / comb_cnt if comb_cnt else None,
    }


def calc_escalation_stats(records):
    total = tool = comp = succ = 0
    for r in records:
        total += safe_int(r.get("escalation_count")) or 0
        tool += safe_int(r.get("tool_selection_escalations")) or 0
        comp += safe_int(r.get("completion_escalations")) or 0
        succ += safe_int(r.get("escalation_succeeded_count")) or 0
    return {"total": total, "tool": tool, "comp": comp, "succ": succ}


def calc_cost_aggregates(records):
    total_est = 0.0
    groq_est = 0.0
    jev_est = 0.0
    has_any = False
    for r in records:
        mc = r.get("mode_cost") or {}
        if mc.get("has_cost_data"):
            has_any = True
            te = safe_float(mc.get("total_estimated_cost"))
            if te is not None:
                total_est += te
            ge = safe_float(mc.get("groq_estimated_cost"))
            if ge is not None:
                groq_est += ge
            je = safe_float(mc.get("jev_estimated_cost"))
            if je is not None:
                jev_est += je
    return {"has_cost_data": has_any, "total_est": total_est, "groq_est": groq_est, "jev_est": jev_est}


# ── get_records from API ──
def get_records(dataset=None, mode=None, execution_type=None, verification_outcome=None, task_id=None):
    params = dict(dataset=dataset, mode=mode, execution_type=execution_type,
                  verification_outcome=verification_outcome, task_id=task_id, limit=1000)
    params = {k: v for k, v in params.items() if v is not None and v != "All"}
    d = api_get("/api/v1/benchmarks", params)
    return d["data"]


def build_frontend_default_aggregate(mode):
    """Return the default aggregate object that computeModeAggregates returns
    when run_count == 0 — a full object with all fields at their null/0 defaults."""
    return {
        "mode": mode,
        "run_count": 0,
        "verified_successes": 0,
        "verified_failures": 0,
        "unverifiable": 0,
        "agent_reported_successes": 0,
        "verified_success_rate": None,
        "agent_reported_success_rate": None,
        "latency_mean": None,
        "latency_median": None,
        "latency_min": None,
        "latency_max": None,
        "combined_tokens_mean": None,
        "llm_tokens_mean": None,
        "jev_tokens_mean": None,
        "combined_tokens_total": None,
        "escalation_count": None,
        "tool_selection_escalations": None,
        "completion_escalations": None,
        "escalation_succeeded": None,
        "has_cost_data": False,
        "groq_estimated_cost": None,
        "jev_estimated_cost": None,
        "total_estimated_cost": None,
        "groq_actual_cost": None,
        "total_actual_cost": None,
        "avg_cost_per_task": None,
        "pricing_version": None,
        "usage_methods": None,
    }


def compute_mode_aggregates_frontend(records, mode):
    """Replicate the EXACT logic of frontend metric-calculators.ts computeModeAggregates.

    Key difference from naive implementation: when run_count == 0, returns a full
    default object (not None). This mirrors the actual frontend code.
    """
    from app.api.services.normalization import normalize_mode

    mode_records = [r for r in records if normalize_mode(r.get("mode")) == mode]
    run_count = len(mode_records)

    if run_count == 0:
        return build_frontend_default_aggregate(mode)

    # Verification counts
    ver = count_verification_outcomes(mode_records)

    # Success rates
    vr = ver["verified"] / run_count
    agent_succ = sum(1 for r in mode_records if r.get("agent_reported_success") is True)
    ar = agent_succ / run_count

    # Latency stats
    lat = calc_latency_stats(mode_records)

    # Token means
    tok = calc_token_means(mode_records)

    # Escalation stats
    esc = calc_escalation_stats(mode_records)

    # Cost aggregates
    cost = calc_cost_aggregates(mode_records)

    # Combined tokens total
    comb_total = 0
    for r in mode_records:
        c = safe_int(r.get("combined_tokens"))
        if c is not None:
            comb_total += c

    # Cost detail: actual costs and pricing info
    groq_actual = 0.0
    total_actual = 0.0
    has_actual = False
    usage_methods = set()
    pricing_version = None
    for r in mode_records:
        mc = r.get("mode_cost") or {}
        if mc.get("has_cost_data"):
            ga = safe_float(mc.get("groq_actual_cost"))
            if ga is not None:
                groq_actual += ga
                has_actual = True
            ta = safe_float(mc.get("total_actual_cost"))
            if ta is not None:
                total_actual += ta
                has_actual = True
            if mc.get("pricing_version"):
                usage_methods.add(mc.get("pricing_version"))
            if mc.get("usage_measurement_method"):
                usage_methods.add(mc.get("usage_measurement_method"))

    return {
        "mode": mode,
        "run_count": run_count,
        "verified_successes": ver["verified"],
        "verified_failures": ver["failed"],
        "unverifiable": ver["unverifiable"],
        "agent_reported_successes": agent_succ,
        "verified_success_rate": vr,
        "agent_reported_success_rate": ar,
        "latency_mean": lat["mean"],
        "latency_median": lat["median"],
        "latency_min": lat["min"],
        "latency_max": lat["max"],
        "combined_tokens_mean": tok["combined_mean"],
        "llm_tokens_mean": tok["llm_mean"],
        "jev_tokens_mean": tok["jev_mean"],
        "combined_tokens_total": comb_total if comb_total > 0 else None,
        "escalation_count": esc["total"] if esc["total"] > 0 else None,
        "tool_selection_escalations": esc["tool"] if esc["tool"] > 0 else None,
        "completion_escalations": esc["comp"] if esc["comp"] > 0 else None,
        "escalation_succeeded": esc["succ"] if esc["succ"] > 0 else None,
        "has_cost_data": cost["has_cost_data"],
        "groq_estimated_cost": cost["groq_est"],
        "jev_estimated_cost": cost["jev_est"],
        "total_estimated_cost": cost["total_est"],
        "groq_actual_cost": groq_actual if has_actual else None,
        "total_actual_cost": total_actual if has_actual else None,
        "avg_cost_per_task": (cost["total_est"] / ver["verified"]) if cost["has_cost_data"] and ver["verified"] > 0 else None,
        "pricing_version": pricing_version,
        "usage_methods": sorted(usage_methods) if usage_methods else None,
    }


# ── Comparison driver ──
failures = []
total_checks = 0


def check(label, frontend_val, backend_val):
    global total_checks
    total_checks += 1
    # Both None: pass
    if frontend_val is None and backend_val is None:
        return
    # Both same type and value (or close enough)
    if isinstance(frontend_val, float) and isinstance(backend_val, float):
        if abs(frontend_val - backend_val) > 1e-9:
            failures.append((label, frontend_val, backend_val))
            return
    elif isinstance(frontend_val, (int, float)) and isinstance(backend_val, (int, float)):
        if frontend_val != backend_val:
            failures.append((label, frontend_val, backend_val))
            return
    elif isinstance(frontend_val, str) and isinstance(backend_val, str):
        if frontend_val != backend_val:
            failures.append((label, frontend_val, backend_val))
            return
    elif frontend_val is not None and backend_val is not None:
        if frontend_val != backend_val:
            failures.append((label, frontend_val, backend_val))
            return
    else:
        # One None, one not
        failures.append((label, frontend_val, backend_val))


def compute_backend_agg(backend_data, mode):
    """Extract the mode aggregate dict from backend summary response."""
    agg = backend_data.get(mode, {})
    return {
        "verified_success_rate": agg.get("verified_success_rate"),
        "agent_reported_success_rate": agg.get("agent_reported_success_rate"),
        "latency_mean": agg.get("latency_mean"),
        "latency_median": agg.get("latency_median"),
        "latency_min": agg.get("latency_min"),
        "latency_max": agg.get("latency_max"),
        "combined_tokens_mean": agg.get("combined_tokens_mean"),
        "llm_tokens_mean": agg.get("llm_tokens_mean"),
        "jev_tokens_mean": agg.get("jev_tokens_mean"),
        "combined_tokens_total": agg.get("combined_tokens_total"),
        "escalation_count": agg.get("escalation_count"),
        "tool_selection_escalations": agg.get("tool_selection_escalations"),
        "completion_escalations": agg.get("completion_escalations"),
        "escalation_succeeded": agg.get("escalation_succeeded"),
        "has_cost_data": agg.get("has_cost_data"),
        "groq_estimated_cost": agg.get("groq_estimated_cost"),
        "jev_estimated_cost": agg.get("jev_estimated_cost"),
        "total_estimated_cost": agg.get("total_estimated_cost"),
        "groq_actual_cost": agg.get("groq_actual_cost"),
        "total_actual_cost": agg.get("total_actual_cost"),
        "avg_cost_per_task": agg.get("avg_cost_per_task"),
    }


# Test scenarios: (label, filter_params_dict)
scenarios = [
    ("unfiltered", {}),
    ("mode A", {"mode": "A"}),
    ("mode B", {"mode": "B"}),
    ("mode C", {"mode": "C"}),
    ("execution_type live", {"execution_type": "live"}),
    ("execution_type mocked", {"execution_type": "mocked"}),
    ("dataset historical_mocked", {"dataset": "historical_mocked"}),
    ("dataset post_phase11_mocked", {"dataset": "post_phase11_mocked"}),
    ("dataset demo_mocked", {"dataset": "demo_mocked"}),
    ("mode A + live", {"mode": "A", "execution_type": "live"}),
    ("mode B + historical_mocked", {"mode": "B", "dataset": "historical_mocked"}),
    ("mode C + post_phase11", {"mode": "C", "dataset": "post_phase11_mocked"}),
    ("outcome unverifiable", {"verification_outcome": "unverifiable"}),
    ("mode A + verified", {"mode": "A", "verification_outcome": "verified"}),
    ("mode B + live", {"mode": "B", "execution_type": "live"}),
    ("historical_mocked + live", {"dataset": "historical_mocked", "execution_type": "live"}),
]

print("=" * 80)
print("METRIC CONSISTENCY AUDIT: frontend computeModeAggregates vs backend compute_mode_aggregates")
print("=" * 80)

for label, params in scenarios:
    records = get_records(**params)
    backend_data = backend_summary(**params)
    print(f"\n--- {label} --- ({len(records)} records)")
    all_ok = True
    for mode in ("A", "B", "C"):
        f_agg = compute_mode_aggregates_frontend(records, mode)
        b_agg = compute_backend_agg(backend_data, mode)

        # Compare fields
        all_fields_ok = True
        for key in [
            "run_count", "verified_successes", "verified_failures", "unverifiable",
            "agent_reported_successes", "verified_success_rate", "agent_reported_success_rate",
            "latency_mean", "latency_median", "latency_min", "latency_max",
            "combined_tokens_mean", "llm_tokens_mean", "jev_tokens_mean",
            "combined_tokens_total", "escalation_count", "tool_selection_escalations",
            "completion_escalations", "escalation_succeeded",
            "has_cost_data", "groq_estimated_cost", "jev_estimated_cost",
            "total_estimated_cost", "groq_actual_cost", "total_actual_cost",
            "avg_cost_per_task", "pricing_version", "usage_methods"
        ]:
            f_val = f_agg.get(key) if f_agg else None
            b_val = b_agg.get(key)
            if f_val != b_val:
                # Allow None vs full default object for run_count==0
                if not (f_agg is None and b_agg.get("run_count") == 0):
                    all_fields_ok = False
                    check(f"{label} mode {mode} {key}", f_val, b_val)
        if not all_fields_ok:
            all_ok = False

    if all_ok:
        print(f"  Mode A/B/C: all fields match")
    else:
        print(f"  Mode A/B/C: mismatches checked above")

print("\n" + "=" * 80)
print(f"Total checks: {total_checks}")
print(f"Failure entries: {len(failures)}")
if failures:
    print("FAILURES:")
    for label, f, b in failures:
        print(f"  {label}: frontend={f!r} backend={b!r}")
else:
    print("ALL CHECKS PASSED — frontend computeModeAggregates matches backend compute_mode_aggregates for all scenarios.")
