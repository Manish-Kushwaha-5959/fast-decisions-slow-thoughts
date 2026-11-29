"""Pydantic response schemas for all API endpoints."""

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


# ============ Low-level record schema ============

class VerificationOutcome(BaseModel):
    """Independent verification outcome."""
    task_id: Optional[str] = Field(None, description="Task identifier")
    outcome: Optional[str] = Field(
        None, description="verified / failed / unverifiable"
    )
    checks: Optional[List[Dict[str, Any]]] = Field(
        None, description="List of verification checks"
    )
    reason: Optional[str] = Field(None, description="Verification reason")
    agent_reported_success: Optional[bool] = Field(
        None, description="Agent's self-reported success flag"
    )


class RawExecution(BaseModel):
    """Raw agent execution record."""
    task: Optional[str] = Field(None, description="Task description")
    final_response: Optional[str] = Field(None, description="Final response text")
    success: Optional[bool] = Field(None, description="Agent success flag")
    iterations: Optional[int] = Field(None, description="Control loop iterations")
    tool_calls: Optional[List[Dict[str, Any]]] = Field(None, description="Tool calls")
    llm_input_tokens: Optional[int] = Field(None, description="Groq input tokens")
    llm_output_tokens: Optional[int] = Field(None, description="Groq output tokens")
    llm_total_tokens: Optional[int] = Field(None, description="Groq total tokens")
    llm_latency_seconds: Optional[float] = Field(None, description="Groq latency")
    tool_latency_seconds: Optional[float] = Field(None, description="Tool latency")
    total_latency_seconds: Optional[float] = Field(None, description="Total latency")
    termination_reason: Optional[str] = Field(None, description="How the run ended")


class NormalizedCost(BaseModel):
    """Normalized cost values for one record."""
    groq_estimated_cost: Optional[float] = Field(
        None, description="Estimated Groq cost in USD"
    )
    jev_estimated_cost: Optional[float] = Field(
        None, description="Estimated Jev cost in USD"
    )
    total_estimated_cost: Optional[float] = Field(
        None, description="Estimated total cost in USD"
    )
    groq_actual_cost: Optional[float] = Field(
        None, description="Actual Groq cost in USD (null if unmeasured)"
    )
    jev_actual_cost: Optional[float] = Field(
        None, description="Actual Jev cost in USD (null if unmeasured)"
    )
    total_actual_cost: Optional[float] = Field(
        None, description="Actual total cost in USD (null if unmeasured)"
    )
    has_cost_data: bool = Field(
        False, description="Whether cost fields exist in the source record"
    )
    usage_measurement_method: Optional[str] = Field(
        None, description="Method used to measure usage"
    )
    pricing_version: Optional[str] = Field(
        None, description="Pricing config version"
    )
    pricing_date: Optional[str] = Field(None, description="Pricing config date")
    cost_per_successful_task: Optional[float] = Field(
        None, description="Cost per verified success task"
    )
    cost_per_failed_task: Optional[float] = Field(
        None, description="Cost per verified failure task"
    )
    groq_cost_contribution: Optional[float] = Field(
        None, description="Groq share of estimated cost"
    )
    jev_cost_contribution: Optional[float] = Field(
        None, description="Jev share of estimated cost"
    )


class NormalizedRecord(BaseModel):
    """One benchmark record normalized for API response."""
    run_id: str = Field(..., description="Unique run identifier")
    mode: str = Field(..., description="Execution mode A/B/C")
    task_id: Optional[str] = Field(None, description="Task identifier")
    execution_type: str = Field(
        ..., description="mocked / live"
    )
    repetition: Optional[int] = Field(None, description="Repetition count")
    outcome: Optional[str] = Field(
        None, description="Independent verification outcome"
    )
    agent_reported_success: Optional[bool] = Field(
        None, description="Agent's self-reported success"
    )
    iterations: Optional[int] = Field(None, description="Control loop iterations")
    tool_calls: Optional[int] = Field(None, description="Number of tool calls")
    tool_execution_failures: Optional[int] = Field(
        None, description="Tool execution failures"
    )
    llm_input_tokens: Optional[int] = Field(
        None, description="Groq input tokens"
    )
    llm_output_tokens: Optional[int] = Field(
        None, description="Groq output tokens"
    )
    llm_total_tokens: Optional[int] = Field(
        None, description="Groq total tokens"
    )
    jev_input_tokens: Optional[int] = Field(
        None, description="Jev input tokens (null for Mode A)"
    )
    jev_output_tokens: Optional[int] = Field(
        None, description="Jev output tokens (null for Mode A)"
    )
    jev_total_tokens: Optional[int] = Field(
        None, description="Jev total tokens (null for Mode A)"
    )
    combined_tokens: Optional[int] = Field(
        None, description="Combined tokens (llm + jev)"
    )
    llm_latency_seconds: Optional[float] = Field(
        None, description="Groq latency in seconds"
    )
    jev_latency_seconds: Optional[float] = Field(
        None, description="Jev latency in seconds (null for Mode A)"
    )
    tool_latency_seconds: Optional[float] = Field(
        None, description="Tool latency in seconds"
    )
    total_latency_seconds: Optional[float] = Field(
        None, description="Sum of all latencies in seconds"
    )
    escalation_count: Optional[int] = Field(
        None, description="Total escalations"
    )
    tool_selection_escalations: Optional[int] = Field(
        None, description="Tool-selection escalations"
    )
    completion_escalations: Optional[int] = Field(
        None, description="Completion escalations"
    )
    escalation_succeeded_count: Optional[int] = Field(
        None, description="Escalations that succeeded"
    )
    termination_reason: Optional[str] = Field(
        None, description="How the run ended"
    )
    error: Optional[str] = Field(None, description="Live API error details")
    verification: Optional[VerificationOutcome] = Field(
        None, description="Independent verification result"
    )
    raw_execution: Optional[RawExecution] = Field(
        None, description="Raw execution record"
    )
    dataset: str = Field(
        ..., description="Dataset origin tag"
    )
    mode_cost: Optional[NormalizedCost] = Field(
        None, description="Cost data if available (Phase 11 only)"
    )
    timestamp: Optional[str] = Field(
        None, description="Run timestamp"
    )


# ============ Response models ============

class HealthResponse(BaseModel):
    """Health check response."""
    status: str = Field(..., description="Service status: 'ok'")
    timestamp: str = Field(
        ..., description="ISO8601 timestamp"
    )
    version: str = Field(
        ..., description="API version"
    )

    class Config:
        json_json_schema_extra = {
            "example": {
                "status": "ok",
                "timestamp": "2026-11-27T17:33:29.977293+00:00",
                "version": "v1",
            }
        }


class RecordResponse(BaseModel):
    """Response wrapping one record."""
    data: NormalizedRecord

    class Config:
        json_json_schema_extra = {
            "example": {
                "data": {
                    "run_id": "A-kb_password_reset-01-adba61",
                    "mode": "A",
                    "task_id": "kb_password_reset",
                    "execution_type": "mocked",
                    "repetition": 1,
                    "outcome": "verified",
                    "agent_reported_success": True,
                    "iterations": 2,
                    "tool_calls": 1,
                    "tool_execution_failures": 0,
                    "llm_input_tokens": 20,
                    "llm_output_tokens": 10,
                    "llm_total_tokens": 30,
                    "jev_input_tokens": None,
                    "jev_output_tokens": None,
                    "jev_total_tokens": None,
                    "combined_tokens": 30,
                    "llm_latency_seconds": 0.2,
                    "jev_latency_seconds": None,
                    "tool_latency_seconds": 0.0007,
                    "total_latency_seconds": 0.0011,
                    "escalation_count": 0,
                    "tool_selection_escalations": 0,
                    "completion_escalations": 0,
                    "escalation_succeeded_count": 0,
                    "termination_reason": "llm_decided_complete",
                    "error": None,
                    "dataset": "historical_mocked",
                    "mode_cost": None,
                    "timestamp": "2026-11-16T17:33:29.977293+00:00",
                }
            }
        }


class FilterResponse(BaseModel):
    """Response showing filters applied."""
    filters_applied: Dict[str, Any] = Field(
        ..., description="Query parameters used for filtering"
    )


class TableRecord(BaseModel):
    """Compact record for table display."""
    run_id: str
    mode: str
    task_id: Optional[str]
    execution_type: str
    outcome: Optional[str]
    agent_reported_success: Optional[bool]
    iteration_count: Optional[int]
    total_latency: Optional[float]
    llm_tokens: Optional[int]
    jev_tokens: Optional[int]
    combined_tokens: Optional[int]
    groq_estimated_cost: Optional[float]
    dataset: str


# ============ Overview response ============

class LatencyStats(BaseModel):
    """Latency statistics."""
    mean: Optional[float] = Field(None, description="Mean latency seconds")
    median: Optional[float] = Field(None, description="Median latency seconds")
    min: Optional[float] = Field(None, description="Min latency seconds")
    max: Optional[float] = Field(None, description="Max latency seconds")


class TokenMeans(BaseModel):
    """Token means."""
    llm_mean: Optional[float] = Field(None, description="Mean LLM tokens")
    jev_mean: Optional[float] = Field(None, description="Mean Jev tokens")
    combined_mean: Optional[float] = Field(None, description="Mean combined tokens")


class OverviewResponse(BaseModel):
    """Overview statistics response."""
    data: Dict[str, Any] = Field(
        ..., description="Overview statistics"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "data": {
                    "total_runs": 90,
                    "mocked_runs": 60,
                    "live_runs": 30,
                    "mode_distribution": {"A": 30, "B": 30, "C": 30},
                    "verification_distribution": {"verified": 86, "failed": 0, "unverifiable": 4},
                    "latency_stats": {
                        "mean": 8.5,
                        "median": 3.2,
                        "min": 0.7,
                        "max": 46.4,
                    },
                    "token_means": {
                        "llm_mean": 42.3,
                        "jev_mean": 18.7,
                        "combined_mean": 61.0,
                    },
                    "escalation_stats": {
                        "total_escalations": 24,
                        "tool_selection_escalations": 12,
                        "completion_escalations": 12,
                        "escalation_succeeded": 18,
                    },
                    "cost_aggregates": {
                        "has_cost_data": True,
                        "total_estimated_cost": 0.024,
                        "groq_estimated_cost": 0.015,
                        "jev_estimated_cost": 0.009,
                    },
                }
            }
        }


# ============ Benchmarks list response ============

class BenchmarkRecord(BaseModel):
    """One benchmark record for list endpoints."""
    run_id: str
    mode: str
    task_id: Optional[str]
    execution_type: str
    repetition: Optional[int]
    outcome: Optional[str]
    agent_reported_success: Optional[bool]
    iterations: Optional[int]
    tool_calls: Optional[int]
    tool_execution_failures: Optional[int]
    llm_input_tokens: Optional[int]
    llm_output_tokens: Optional[int]
    llm_total_tokens: Optional[int]
    jev_input_tokens: Optional[int]
    jev_output_tokens: Optional[int]
    jev_total_tokens: Optional[int]
    combined_tokens: Optional[int]
    llm_latency_seconds: Optional[float]
    jev_latency_seconds: Optional[float]
    tool_latency_seconds: Optional[float]
    total_latency_seconds: Optional[float]
    escalation_count: Optional[int]
    tool_selection_escalations: Optional[int]
    completion_escalations: Optional[int]
    escalation_succeeded_count: Optional[int]
    termination_reason: Optional[str]
    error: Optional[str]
    dataset: str
    groq_estimated_cost: Optional[float]
    jev_estimated_cost: Optional[float]
    total_estimated_cost: Optional[float]
    groq_actual_cost: Optional[float]
    jev_actual_cost: Optional[float]
    total_actual_cost: Optional[float]


class BenchmarksListResponse(BaseModel):
    """Benchmarks list response."""
    data: List[BenchmarkRecord] = Field(..., description="Benchmark records")
    count: int = Field(..., description="Total record count")
    filters_applied: Dict[str, Any] = Field(
        ..., description="Query parameters used for filtering"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "data": [
                    {
                        "run_id": "A-kb_password_reset-01-532312",
                        "mode": "A",
                        "task_id": "kb_password_reset",
                        "execution_type": "mocked",
                        "repetition": 1,
                        "outcome": "verified",
                        "agent_reported_success": True,
                        "iterations": 2,
                        "tool_calls": 1,
                        "tool_execution_failures": 0,
                        "llm_input_tokens": 20,
                        "llm_output_tokens": 10,
                        "llm_total_tokens": 30,
                        "jev_input_tokens": None,
                        "jev_output_tokens": None,
                        "jev_total_tokens": None,
                        "combined_tokens": 30,
                        "llm_latency_seconds": 0.2,
                        "jev_latency_seconds": None,
                        "tool_latency_seconds": 0.0007,
                        "total_latency_seconds": 0.0011,
                        "escalation_count": 0,
                        "tool_selection_escalations": 0,
                        "completion_escalations": 0,
                        "escalation_succeeded_count": 0,
                        "termination_reason": "llm_decided_complete",
                        "error": None,
                        "dataset": "historical",
                        "groq_estimated_cost": None,
                        "jev_estimated_cost": None,
                        "total_estimated_cost": None,
                        "groq_actual_cost": None,
                        "jev_actual_cost": None,
                        "total_actual_cost": None,
                    }
                ],
                "count": 90,
                "filters_applied": {"mode": "All", "execution_type": "All", "task_id": None, "verification_outcome": "All", "dataset": "All"},
            }
        }


# ============ Benchmarks summary response ============

class ModeAggregates(BaseModel):
    """Per-mode aggregated metrics."""
    mode: str
    run_count: int
    verified_successes: int
    verified_failures: int
    unverifiable: int
    agent_reported_successes: int
    verified_success_rate: Optional[float]
    agent_reported_success_rate: Optional[float]
    latency_mean: Optional[float]
    latency_median: Optional[float]
    latency_min: Optional[float]
    latency_max: Optional[float]
    combined_tokens_mean: Optional[float]
    llm_tokens_mean: Optional[float]
    jev_tokens_mean: Optional[float]
    combined_tokens_total: Optional[int]
    escalation_count: Optional[int]
    tool_selection_escalations: Optional[int]
    completion_escalations: Optional[int]
    escalation_succeeded: Optional[int]
    has_cost_data: bool
    groq_estimated_cost: Optional[float]
    jev_estimated_cost: Optional[float]
    total_estimated_cost: Optional[float]
    groq_actual_cost: Optional[float]
    total_actual_cost: Optional[float]
    avg_cost_per_task: Optional[float]
    pricing_version: Optional[str]
    usage_methods: Optional[List[str]]


class BenchmarksSummaryResponse(BaseModel):
    """Benchmarks per-mode summary response."""
    data: Dict[str, ModeAggregates] = Field(
        ..., description="Per-mode aggregated metrics"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "data": {
                    "A": {
                        "mode": "A",
                        "run_count": 30,
                        "verified_successes": 28,
                        "verified_failures": 0,
                        "unverifiable": 2,
                        "agent_reported_successes": 29,
                        "verified_success_rate": 0.933,
                        "agent_reported_success_rate": 0.967,
                        "latency_mean": 0.213,
                        "latency_median": 0.2,
                        "latency_min": 0.098,
                        "latency_max": 0.451,
                        "combined_tokens_mean": 30,
                        "llm_tokens_mean": 30,
                        "jev_tokens_mean": None,
                        "combined_tokens_total": 900,
                        "escalation_count": 0,
                        "tool_selection_escalations": 0,
                        "completion_escalations": 0,
                        "escalation_succeeded": 0,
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
                }
            }
        }


# ============ Mode comparison response ============

class ModeSuccessRate(BaseModel):
    """Success rate for one mode."""
    verified_rate: Optional[float] = Field(None, description="Verified success rate")
    agent_rate: Optional[float] = Field(None, description="Agent-reported success rate")


class LatencyComparison(BaseModel):
    """Latency comparison for one mode."""
    mean: Optional[float] = Field(None, description="Mean latency seconds")
    median: Optional[float] = Field(None, description="Median latency seconds")
    min: Optional[float] = Field(None, description="Min latency seconds")
    max: Optional[float] = Field(None, description="Max latency seconds")


class TokenComparison(BaseModel):
    """Token comparison for one mode."""
    llm_mean: Optional[int] = Field(None, description="Mean LLM tokens")
    jev_mean: Optional[int] = Field(None, description="Mean Jev tokens")


class EscalationComparison(BaseModel):
    """Escalation comparison for one mode."""
    count: int = Field(..., description="Number of escalations")
    tool_selection: int = Field(0, description="Tool-selection escalations")
    completion: int = Field(0, description="Completion escalations")
    succeeded: int = Field(0, description="Escalations that succeeded")
    frequency: Optional[float] = Field(None, description="Escalation frequency per run")


class CostComparison(BaseModel):
    """Cost comparison for one mode."""
    groq_estimated: Optional[float] = Field(None, description="Estimated Groq cost")
    jev_estimated: Optional[float] = Field(None, description="Estimated Jev cost")
    total_estimated: Optional[float] = Field(None, description="Estimated total cost")
    groq_actual: Optional[float] = Field(None, description="Actual Groq cost")
    total_actual: Optional[float] = Field(None, description="Actual total cost")
    avg_cost_per_task: Optional[float] = Field(None, description="Average cost per task")
    pricing_version: Optional[str] = Field(None, description="Pricing config version")


class ModeComparisonResponse(BaseModel):
    """Mode comparison response."""
    data: Dict[str, Any] = Field(
        ..., description="Mode comparison metrics"
    )

    class Config:
        json_schema_extra = {
            "example": {
                "data": {
                    "baseline_mode": "A",
                    "compared_modes": ["B", "C"],
                    "success_rate_comparison": {
                        "A": {"verified_rate": 0.933, "agent_rate": 0.967},
                        "B": {"verified_rate": 1.0, "agent_rate": 1.0},
                        "C": {"verified_rate": 1.0, "agent_rate": 1.0},
                    },
                    "latency_comparison": {
                        "A": {"mean": 0.213},
                        "B": {"mean": 6.842},
                        "C": {"mean": 15.231},
                    },
                    "token_comparison": {
                        "A": {"llm_mean": 30, "jev_mean": None},
                        "B": {"llm_mean": 45, "jev_mean": 24},
                        "C": {"llm_mean": 45, "jev_mean": 24},
                    },
                    "escalation_comparison": {
                        "A": {"count": 0, "tool_selection": 0, "completion": 0, "succeeded": 0, "frequency": 0},
                        "B": {"count": 0, "tool_selection": 0, "completion": 0, "succeeded": 0, "frequency": 0},
                        "C": {"count": 8, "tool_selection": 3, "completion": 5, "succeeded": 5, "frequency": 0.286},
                    },
                    "cost_comparison": {
                        "has_cost_data": True,
                        "when_available": {
                            "A": {"groq_estimated": None, "jev_estimated": None, "total_estimated": None, "groq_actual": None, "total_actual": None, "avg_cost_per_task": None, "pricing_version": None},
                            "B": {"groq_estimated": 0.015, "jev_estimated": 0.009, "total_estimated": 0.024, "groq_actual": None, "total_actual": None, "avg_cost_per_task": 0.0008, "pricing_version": "2026-11-16-v1"},
                            "C": {"groq_estimated": 0.015, "jev_estimated": 0.009, "total_estimated": 0.024, "groq_actual": None, "total_actual": None, "avg_cost_per_task": 0.0008, "pricing_version": "2026-11-16-v1"},
                        },
                    },
                }
            }
        }


# ============ Single execution detail ============

class ExecutionDetailVerification(BaseModel):
    """Verification result for detail endpoint."""
    outcome: str = Field(..., description="verified / failed / unverifiable")
    checks: List[Dict[str, Any]] = Field(..., description="Verification checks")
    reason: str = Field(..., description="Verification reason")


class ExecutionDetailTask(BaseModel):
    """Task definition from tasks.json."""
    id: str
    description: str
    category: str
    difficulty: str


class ExecutionDetailResponse(BaseModel):
    """Single execution detail response."""
    data: Dict[str, Any] = Field(..., description="Full execution detail")
    verification: ExecutionDetailVerification
    task_definition: ExecutionDetailTask

    class Config:
        json_schema_extra = {
            "example": {
                "data": {
                    "run_id": "A-kb_password_reset-01-adba61",
                    "mode": "A",
                    "task_id": "kb_password_reset",
                    "execution_type": "mocked",
                    "repetition": 1,
                    "outcome": "verified",
                    "agent_reported_success": True,
                    "iterations": 2,
                    "tool_calls": 1,
                    "llm_input_tokens": 20,
                    "llm_output_tokens": 10,
                    "llm_total_tokens": 30,
                    "combined_tokens": 30,
                    "llm_latency_seconds": 0.2,
                    "total_latency_seconds": 0.0011,
                    "escalation_count": 0,
                    "termination_reason": "llm_decided_complete",
                    "error": None,
                    "dataset": "historical",
                },
                "verification": {
                    "outcome": "verified",
                    "checks": [{"name": "tool_evidence", "passed": True, "detail": "Tool provided required evidence"}],
                    "reason": "All verification checks passed.",
                },
                "task_definition": {
                    "id": "kb_password_reset",
                    "description": "How do I reset my account password?",
                    "category": "knowledge_retrieval",
                    "difficulty": "easy",
                },
            }
        }


# ============ Escalation summary response ============

class ModeEscalation(BaseModel):
    """Per-mode escalation data."""
    count: int = Field(..., description="Number of escalations")
    tool_selection: int = Field(0, description="Tool-selection escalations")
    completion: int = Field(0, description="Completion escalations")
    succeeded: int = Field(0, description="Escalations that succeeded")
    frequency: float = Field(0, description="Escalation frequency per run")


class EscalationOverall(BaseModel):
    """Overall escalation data."""
    total_escalations: int = Field(0, description="Total escalations across all modes")
    overall_frequency: float = Field(0, description="Overall escalation frequency")
    success_rate_after_escalation: Optional[float] = Field(None, description="Success rate after escalation")
    escalation_breakdown: Dict[str, Optional[float]] = Field(
        {}, description="Percentage breakdown: tool_selection_pct, completion_pct"
    )


class EscalationSummaryResponse(BaseModel):
    """Escalation summary response."""
    data: Dict[str, Any] = Field(..., description="Escalation analysis")

    class Config:
        json_schema_extra = {
            "example": {
                "data": {
                    "per_mode": {
                        "A": {"count": 0, "tool_selection": 0, "completion": 0, "succeeded": 0, "frequency": 0},
                        "B": {"count": 0, "tool_selection": 0, "completion": 0, "succeeded": 0, "frequency": 0},
                        "C": {"count": 8, "tool_selection": 3, "completion": 5, "succeeded": 5, "frequency": 0.286},
                    },
                    "overall": {
                        "total_escalations": 8,
                        "overall_frequency": 0.089,
                        "success_rate_after_escalation": 0.625,
                        "escalation_breakdown": {
                            "tool_selection_pct": 37.5,
                            "completion_pct": 62.5,
                        },
                    },
                }
            }
        }


# ============ Experiments metadata ============

class DatasetMeta(BaseModel):
    """Dataset metadata."""
    name: str = Field(..., description="Dataset display name")
    rows: int = Field(..., description="Number of records")
    cost_fields: bool = Field(False, description="Whether cost fields exist")
    execution_type: str = Field(..., description="Primary execution type")


class ExperimentsResponse(BaseModel):
    """Experiments metadata response."""
    data: Dict[str, Any] = Field(..., description="Experiment metadata")

    class Config:
        json_schema_extra = {
            "example": {
                "data": {
                    "datasets": [
                        {"name": "historical_mocked", "rows": 60, "cost_fields": False, "execution_type": "mocked"},
                        {"name": "post_phase11_mocked", "rows": 30, "cost_fields": True, "execution_type": "mocked"},
                        {"name": "live", "rows": 30, "cost_fields": True, "execution_type": "live"},
                    ],
                    "task_definitions": [
                        {"id": "kb_password_reset", "description": "How do I reset my account password?", "category": "knowledge_retrieval", "difficulty": "easy"},
                        {"id": "kb_wifi_troubleshooting", "description": "My Wi-Fi keeps dropping. What troubleshooting steps should I try first?", "category": "knowledge_retrieval", "difficulty": "easy"},
                        {"id": "kb_payment_failure", "description": "Why did my payment portal transaction fail?", "category": "knowledge_retrieval", "difficulty": "easy"},
                        {"id": "status_vpn", "description": "Check the current VPN service status.", "category": "service_status", "difficulty": "easy"},
                        {"id": "status_internet", "description": "Is the internet service working right now?", "category": "service_status", "difficulty": "easy"},
                        {"id": "status_payment_portal", "description": "Check whether the payment portal is available.", "category": "service_status", "difficulty": "easy"},
                        {"id": "ticket_login_issue", "description": "Please create a support ticket...", "category": "ticket_creation", "difficulty": "medium"},
                        {"id": "ticket_vpn_outage", "description": "The VPN is down and I have an urgent deadline...", "category": "ticket_creation", "difficulty": "medium"},
                        {"id": "multi_status_and_knowledge", "description": "Check whether the VPN is working, and if it is degraded or down, find the troubleshooting article...", "category": "multi_step", "difficulty": "hard"},
                        {"id": "multi_knowledge_and_ticket", "description": "Find the troubleshooting steps for slow system performance, then create a low priority support ticket...", "category": "multi_step", "difficulty": "hard"},
                    ],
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
                }
            }
        }


# ============ Error response ============

class ErrorDetail(BaseModel):
    """Error detail."""
    code: str = Field(..., description="Error code")
    message: str = Field(..., description="Human-readable error message")
    details: Optional[Dict[str, Any]] = Field(None, description="Additional error details")


class ErrorResponse(BaseModel):
    """Generic error response."""
    error: ErrorDetail = Field(..., description="Error information")