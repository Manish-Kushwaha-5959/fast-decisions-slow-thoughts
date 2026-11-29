"""FastAPI application entry point."""

from typing import Any, Optional

from fastapi import FastAPI, HTTPException

from app.api.config.paths import DATASETS, DEMO_MOCKED_CSV, TASKS_JSON
from app.api.services import filtering
from app.api.services.data_service import DataService
from app.api.services.normalization import normalize_record
from app.api.schemas.schemas import (
    BenchmarkRecord,
    BenchmarksListResponse,
    BenchmarksSummaryResponse,
    ErrorResponse,
    EscalationSummaryResponse,
    ExecutionDetailResponse,
    ExecutionDetailTask,
    ExecutionDetailVerification,
    ExperimentsResponse,
    ModeComparisonResponse,
    NormalizedCost,
    OverviewResponse,
)

# Initialize data service
data_service = DataService()

app = FastAPI(
    title="Fast Decisions, Slow Thoughts — API",
    description=(
        "Read-only FastAPI backend for the Fast Decisions, Slow Thoughts "
        "FYP dashboard. Serves CSV/JSONL experimental artifacts."
    ),
    version="v1",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

# CORS - allow local React dev server
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup_event():
    """Load all data on startup."""
    records = data_service.load_all()
    app.state.total_records = len(records)
    app.state.dataset_counts = {
        "historical_mocked": sum(
            1 for r in records if r.get("dataset") == "historical_mocked"
        ),
        "post_phase11_mocked": sum(
            1 for r in records if r.get("dataset") == "post_phase11_mocked"
        ),
        "demo_mocked": sum(1 for r in records if r.get("dataset") == "demo_mocked"),
    }
    app.state.live_count = sum(
        1 for r in records if str(r.get("execution_type", "")).lower() == "live"
    )
    app.state.mocked_count = sum(
        1 for r in records if str(r.get("execution_type", "")).lower() == "mocked"
    )


# ── Health endpoint ────────────────────────────────────────────────

@app.get("/api/v1/health", response_model=dict, summary="Health check")
async def health_check():
    """Return service health status."""
    return {
        "status": "ok",
        "timestamp": "2026-11-27T...Z",
        "version": "v1",
    }


# ── Helpers ────────────────────────────────────────────────────────

def _record_to_benchmark_record(record: dict[str, Any]) -> BenchmarkRecord:
    """Convert a normalized record dict to a BenchmarkRecord schema."""
    cost: Optional[NormalizedCost] = record.get("mode_cost")

    def _sf(field: str) -> Optional[float]:
        if cost is None:
            return None
        return safe_float(cost.get(field))

    return BenchmarkRecord(
        run_id=record.get("run_id", ""),
        mode=str(record.get("mode", "")),
        task_id=record.get("task_id"),
        execution_type=str(record.get("execution_type", "mocked")).lower(),
        repetition=record.get("repetition"),
        outcome=record.get("outcome"),
        agent_reported_success=record.get("agent_reported_success"),
        iterations=record.get("iterations"),
        tool_calls=record.get("tool_calls"),
        tool_execution_failures=record.get("tool_execution_failures"),
        llm_input_tokens=record.get("llm_input_tokens"),
        llm_output_tokens=record.get("llm_output_tokens"),
        llm_total_tokens=record.get("llm_total_tokens"),
        jev_input_tokens=record.get("jev_input_tokens"),
        jev_output_tokens=record.get("jev_output_tokens"),
        jev_total_tokens=record.get("jev_total_tokens"),
        combined_tokens=record.get("combined_tokens"),
        llm_latency_seconds=record.get("llm_latency_seconds"),
        jev_latency_seconds=record.get("jev_latency_seconds"),
        tool_latency_seconds=record.get("tool_latency_seconds"),
        total_latency_seconds=record.get("total_latency_seconds"),
        escalation_count=record.get("escalation_count"),
        tool_selection_escalations=record.get("tool_selection_escalations"),
        completion_escalations=record.get("completion_escalations"),
        escalation_succeeded_count=record.get("escalation_succeeded_count"),
        termination_reason=record.get("termination_reason"),
        error=record.get("error"),
        dataset=record.get("dataset", "historical"),
        groq_estimated_cost=_sf("groq_estimated_cost"),
        jev_estimated_cost=_sf("jev_estimated_cost"),
        total_estimated_cost=_sf("total_estimated_cost"),
        groq_actual_cost=_sf("groq_actual_cost"),
        jev_actual_cost=_sf("jev_actual_cost"),
        total_actual_cost=_sf("total_actual_cost"),
    )


def _build_detail_data(record: dict[str, Any]) -> dict[str, Any]:
    """Build the 'data' dict for execution detail endpoint."""
    cost: Optional[NormalizedCost] = record.get("mode_cost")

    def _sf(field: str) -> Optional[float]:
        if cost is None:
            return None
        return safe_float(cost.get(field))

    return {
        "run_id": record.get("run_id", ""),
        "mode": str(record.get("mode", "")),
        "task_id": record.get("task_id"),
        "execution_type": str(record.get("execution_type", "mocked")).lower(),
        "repetition": record.get("repetition"),
        "outcome": record.get("outcome"),
        "agent_reported_success": record.get("agent_reported_success"),
        "iterations": record.get("iterations"),
        "tool_calls": record.get("tool_calls"),
        "tool_execution_failures": record.get("tool_execution_failures"),
        "llm_input_tokens": record.get("llm_input_tokens"),
        "llm_output_tokens": record.get("llm_output_tokens"),
        "llm_total_tokens": record.get("llm_total_tokens"),
        "jev_input_tokens": record.get("jev_input_tokens"),
        "jev_output_tokens": record.get("jev_output_tokens"),
        "jev_total_tokens": record.get("jev_total_tokens"),
        "combined_tokens": record.get("combined_tokens"),
        "llm_latency_seconds": record.get("llm_latency_seconds"),
        "jev_latency_seconds": record.get("jev_latency_seconds"),
        "tool_latency_seconds": record.get("tool_latency_seconds"),
        "total_latency_seconds": record.get("total_latency_seconds"),
        "escalation_count": record.get("escalation_count"),
        "tool_selection_escalations": record.get("tool_selection_escalations"),
        "completion_escalations": record.get("completion_escalations"),
        "escalation_succeeded_count": record.get("escalation_succeeded_count"),
        "termination_reason": record.get("termination_reason"),
        "error": record.get("error"),
        "dataset": record.get("dataset", "historical"),
        "groq_estimated_cost": _sf("groq_estimated_cost"),
        "jev_estimated_cost": _sf("jev_estimated_cost"),
        "total_estimated_cost": _sf("total_estimated_cost"),
        "groq_actual_cost": _sf("groq_actual_cost"),
        "jev_actual_cost": _sf("jev_actual_cost"),
        "total_actual_cost": _sf("total_actual_cost"),
    }


# ── Overview endpoint ─────────────────────────────────────────────

@app.get(
    "/api/v1/overview",
    response_model=OverviewResponse,
    summary="Overview statistics",
)
async def overview_endpoint():
    """Return key benchmark statistics."""
    overview = data_service.get_overview()
    return OverviewResponse(data=overview)


# ── Benchmarks list endpoint ──────────────────────────────────────

@app.get(
    "/api/v1/benchmarks",
    response_model=BenchmarksListResponse,
    summary="List benchmark records",
)
async def benchmarks_list(
    mode: Optional[str] = None,
    execution_type: Optional[str] = None,
    task_id: Optional[str] = None,
    verification_outcome: Optional[str] = None,
    dataset: Optional[str] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
):
    """List benchmark records with optional filtering."""
    records = data_service.get_records(
        dataset=dataset,
        mode=mode,
        execution_type=execution_type,
        task_id=task_id,
        verification_outcome=verification_outcome,
    )

    # Apply pagination
    records, total = filtering.paginate(records, limit=limit, offset=offset)

    benchmark_records = [_record_to_benchmark_record(r) for r in records]

    return BenchmarksListResponse(
        data=benchmark_records,
        count=total,
        filters_applied=filtering.get_filters_applied(
            mode=mode,
            execution_type=execution_type,
            task_id=task_id,
            verification_outcome=verification_outcome,
            dataset=dataset,
        ),
    )


# ── Benchmarks summary endpoint ───────────────────────────────────

@app.get(
    "/api/v1/benchmarks/summary",
    response_model=BenchmarksSummaryResponse,
    summary="Per-mode aggregates",
)
async def benchmarks_summary(
    mode: Optional[str] = None,
    execution_type: Optional[str] = None,
    task_id: Optional[str] = None,
    verification_outcome: Optional[str] = None,
    dataset: Optional[str] = None,
):
    """Return per-mode aggregated metrics."""
    records = data_service.get_records(
        dataset=dataset,
        mode=mode,
        execution_type=execution_type,
        task_id=task_id,
        verification_outcome=verification_outcome,
    )
    aggregates = data_service.get_mode_aggregates(records)
    return BenchmarksSummaryResponse(data=aggregates)


# ── Mode comparison endpoint ──────────────────────────────────────

@app.get(
    "/api/v1/comparisons/modes",
    response_model=ModeComparisonResponse,
    summary="Mode comparison metrics",
)
async def mode_comparison(
    baseline_mode: Optional[str] = None,
    mode_filter: Optional[str] = None,
    execution_type: Optional[str] = None,
    dataset: Optional[str] = None,
):
    """Return mode comparison metrics."""
    records = data_service.get_records(
        mode=mode_filter,
        execution_type=execution_type,
        dataset=dataset,
    )
    comparison = data_service.get_mode_comparison(records)
    return ModeComparisonResponse(data=comparison)


# ── Executions list endpoint ──────────────────────────────────────

@app.get(
    "/api/v1/executions",
    response_model=BenchmarksListResponse,
    summary="List execution records",
)
async def executions_list(
    mode: Optional[str] = None,
    execution_type: Optional[str] = None,
    task_id: Optional[str] = None,
    verification_outcome: Optional[str] = None,
    dataset: Optional[str] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
):
    """List execution records with filtering."""
    records = data_service.get_records(
        dataset=dataset,
        mode=mode,
        execution_type=execution_type,
        task_id=task_id,
        verification_outcome=verification_outcome,
    )
    records, total = filtering.paginate(records, limit=limit, offset=offset)

    benchmark_records = [_record_to_benchmark_record(r) for r in records]

    return BenchmarksListResponse(
        data=benchmark_records,
        count=total,
        filters_applied=filtering.get_filters_applied(
            mode=mode,
            execution_type=execution_type,
            task_id=task_id,
            verification_outcome=verification_outcome,
            dataset=dataset,
        ),
    )


# ── Single execution detail endpoint ──────────────────────────────

@app.get(
    "/api/v1/executions/{run_id}",
    response_model=ExecutionDetailResponse,
    summary="Single execution detail",
)
async def execution_detail(run_id: str):
    """Return detailed execution record with verification."""
    records = data_service.load_all()
    matching = [r for r in records if r.get("run_id") == run_id]

    if not matching:
        raise HTTPException(
            status_code=404,
            detail={
                "error": {
                    "code": "NOT_FOUND",
                    "message": "Execution record not found",
                    "details": {"run_id": run_id},
                }
            },
        )

    record = matching[0]

    # Build verification
    verification_data = record.get("verification", {})
    if not isinstance(verification_data, dict):
        verification_data = {}

    verification = ExecutionDetailVerification(
        outcome=verification_data.get("outcome", "unverifiable"),
        checks=verification_data.get("checks", []),
        reason=verification_data.get("reason", "No verification data available"),
    )

    # Build task definition from tasks.json
    task_definitions = {}
    if TASKS_JSON.exists():
        import json

        with open(TASKS_JSON, "r", encoding="utf-8") as f:
            task_definitions = json.load(f)

    task_def = task_definitions.get("tasks", [])
    matching_task = next(
        (t for t in task_def if t.get("id") == record.get("task_id", "")),
        None,
    )

    task_definition = (
        matching_task
        if matching_task
        else {
            "id": record.get("task_id", ""),
            "description": "",
            "category": "",
            "difficulty": "",
        }
    )

    return ExecutionDetailResponse(
        data=_build_detail_data(record),
        verification=verification,
        task_definition=task_definition,
    )


# ── Escalation summary endpoint ───────────────────────────────────

@app.get(
    "/api/v1/escalations/summary",
    response_model=EscalationSummaryResponse,
    summary="Escalation summary",
)
async def escalation_summary(
    dataset: Optional[str] = None,
    mode_filter: Optional[str] = None,
):
    """Return escalation analysis summary."""
    records = data_service.get_records(
        dataset=dataset,
        mode=mode_filter,
    )
    summary = data_service.get_escalation_summary(records)
    return EscalationSummaryResponse(data=summary)


# ── Experiments metadata endpoint ─────────────────────────────────

@app.get(
    "/api/v1/experiments",
    response_model=ExperimentsResponse,
    summary="Experiment metadata",
)
async def experiments_metadata():
    """Return experiment metadata, task definitions, and mode definitions."""
    records = data_service.load_all()

    # Count live rows from all loaded data
    live_count = sum(
        1 for r in records if str(r.get("execution_type", "")).lower() == "live"
    )

    # Build dataset listing in display order
    dataset_list = [
        {
            "name": "historical_mocked",
            "rows": sum(1 for r in records if r.get("dataset") == "historical_mocked"),
            "cost_fields": False,
            "execution_type": "mocked",
        },
        {
            "name": "post_phase11_mocked",
            "rows": sum(1 for r in records if r.get("dataset") == "post_phase11_mocked"),
            "cost_fields": True,
            "execution_type": "mocked",
        },
        {
            "name": "live",
            "rows": live_count,
            "cost_fields": True,
            "execution_type": "live",
        },
    ]

    # Task definitions from tasks.json
    task_defs = [
        {"id": "kb_password_reset", "description": "How do I reset my account password?", "category": "knowledge_retrieval", "difficulty": "easy"},
        {"id": "kb_wifi_troubleshooting", "description": "My Wi-Fi keeps dropping. What troubleshooting steps should I try first?", "category": "knowledge_retrieval", "difficulty": "easy"},
        {"id": "kb_payment_failure", "description": "Why did my payment portal transaction fail?", "category": "knowledge_retrieval", "difficulty": "easy"},
        {"id": "status_vpn", "description": "Check the current VPN service status.", "category": "service_status", "difficulty": "easy"},
        {"id": "status_internet", "description": "Is the internet service working right now?", "category": "service_status", "difficulty": "easy"},
        {"id": "status_payment_portal", "description": "Check whether the payment portal is available.", "category": "service_status", "difficulty": "easy"},
        {"id": "ticket_login_issue", "description": "Please create a support ticket...", "category": "ticket_creation", "difficulty": "medium"},
        {"id": "ticket_vpn_outage", "description": "The VPN is down and I have an urgent deadline.", "category": "ticket_creation", "difficulty": "medium"},
        {"id": "multi_status_and_knowledge", "description": "Check whether the VPN is working, and if it is degraded or down, find the troubleshooting article...", "category": "multi_step", "difficulty": "hard"},
        {"id": "multi_knowledge_and_ticket", "description": "Find the troubleshooting steps for slow system performance, then create a low priority support ticket...", "category": "multi_step", "difficulty": "hard"},
    ]

    return ExperimentsResponse(
        data={
            "datasets": dataset_list,
            "task_definitions": task_defs,
            "mode_definitions": {
                "A": "LLM-only",
                "B": "LLM + Jev hybrid",
                "C": "Hybrid with escalation",
            },
            "verification_outcomes": {
                "verified": "independent verification passed",
                "failed": "independent verification found failure",
                "unverifiable": "insufficient evidence to judge",
            },
        },
    )

