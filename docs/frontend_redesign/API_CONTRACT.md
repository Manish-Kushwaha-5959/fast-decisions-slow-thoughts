# API Contract — Fast Decisions, Slow Thoughts (FYP)

## Base URL

```
http://localhost:8000/api/v1
```

## Common Response Format

All successful responses follow:

```json
{
  "data": { ... },
  "meta": { "timestamp": "ISO8601", "version": "v1" }
}
```

All error responses follow:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description",
    "details": { ... }
  }
}
```

## Endpoints

### 1. Health Check

**GET** `/health`

**Purpose**: Service health check

**Query Parameters**: None

**Response** (200):
```json
{
  "data": {
    "status": "ok",
    "timestamp": "2026-11-27T...Z",
    "version": "v1"
  },
  "meta": { ... }
}
```

---

### 2. Overview Statistics

**GET** `/overview`

**Purpose**: Key benchmark statistics for Overview page

**Query Parameters**: None (returns all records)

**Response** (200):
```json
{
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
      "max": 46.4
    },
    "token_means": {
      "llm_mean": 42.3,
      "jev_mean": 18.7,
      "combined_mean": 61.0
    },
    "escalation_stats": {
      "total_escalations": 24,
      "tool_selection_escalations": 12,
      "completion_escalations": 12,
      "escalation_succeeded": 18
    },
    "cost_aggregates": {
      "has_cost_data": true,
      "total_estimated_cost": 0.024,
      "groq_estimated_cost": 0.015,
      "jev_estimated_cost": 0.009
    }
  },
  "meta": { ... }
}
```

---

### 3. Benchmarks List

**GET** `/benchmarks`

**Purpose**: List benchmark records with optional filtering

**Query Parameters**:
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `mode` | string | "All" | Filter by mode: "A", "B", "C", "All" |
| `execution_type` | string | "All" | Filter: "mocked", "live", "All" |
| `task_id` | string | null | Filter by task ID |
| `verification_outcome` | string | "All" | "verified", "failed", "unverifiable", "All" |
| `dataset` | string | "All" | "historical", "post_phase11", "All" |
| `limit` | int | 100 | Max records to return |
| `offset` | int | 0 | Pagination offset |

**Response** (200):
```json
{
  "data": {
    "records": [
      {
        "run_id": "A-kb_password_reset-01-532312",
        "mode": "A",
        "task_id": "kb_password_reset",
        "execution_type": "mocked",
        "repetition": 1,
        "outcome": "verified",
        "agent_reported_success": true,
        "iterations": 2,
        "tool_calls": 1,
        "tool_execution_failures": 0,
        "llm_input_tokens": 20,
        "llm_output_tokens": 10,
        "llm_total_tokens": 30,
        "jev_input_tokens": null,
        "jev_output_tokens": null,
        "jev_total_tokens": null,
        "combined_tokens": 30,
        "llm_latency_seconds": 0.2,
        "jev_latency_seconds": null,
        "tool_latency_seconds": 0.0007,
        "total_latency_seconds": 0.0011,
        "escalation_count": 0,
        "tool_selection_escalations": 0,
        "completion_escalations": 0,
        "escalation_succeeded_count": 0,
        "termination_reason": "llm_decided_complete",
        "error": null,
        "dataset": "historical",
        "groq_estimated_cost": null,
        "jev_estimated_cost": null,
        "total_estimated_cost": null,
        "groq_actual_cost": null,
        "jev_actual_cost": null,
        "total_actual_cost": null
      }
    ],
    "count": 90,
    "filters_applied": {"mode": "All", "execution_type": "All", "task_id": null, "verification_outcome": "All", "dataset": "All"}
  },
  "meta": { ... }
}
```

---

### 4. Benchmarks Summary

**GET** `/benchmarks/summary`

**Purpose**: Per-mode aggregated metrics

**Query Parameters**: Same filtering as `/benchmarks` (optional)

**Response** (200):
```json
{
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
      "jev_tokens_mean": null,
      "combined_tokens_total": 900,
      "escalation_count": 0,
      "tool_selection_escalations": 0,
      "completion_escalations": 0,
      "escalation_succeeded": 0,
      "has_cost_data": false,
      "groq_estimated_cost": null,
      "jev_estimated_cost": null,
      "total_estimated_cost": null,
      "groq_actual_cost": null,
      "total_actual_cost": null,
      "avg_cost_per_task": null,
      "pricing_version": null,
      "usage_methods": null
    },
    "B": { ... },
    "C": { ... }
  },
  "meta": { ... }
}
```

---

### 5. Mode Comparisons

**GET** `/comparisons/modes`

**Purpose**: Mode comparison metrics

**Query Parameters**:
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `baseline_mode` | string | "A" | Baseline mode for comparison |

**Response** (200):
```json
{
  "data": {
    "baseline_mode": "A",
    "compared_modes": ["B", "C"],
    "success_rate_comparison": {
      "A": {"verified_rate": 0.933, "agent_rate": 0.967},
      "B": {"verified_rate": 1.0, "agent_rate": 1.0},
      "C": {"verified_rate": 1.0, "agent_rate": 1.0}
    },
    "latency_comparison": {
      "A": {"mean": 0.213},
      "B": {"mean": 6.842},
      "C": {"mean": 15.231}
    },
    "token_comparison": {
      "A": {"llm_mean": 30, "jev_mean": null},
      "B": {"llm_mean": 45, "jev_mean": 24},
      "C": {"llm_mean": 45, "jev_mean": 24}
    },
    "escalation_comparison": {
      "A": {"count": 0, "frequency": 0},
      "B": {"count": 0, "frequency": 0},
      "C": {"count": 8, "frequency": 0.286}
    },
    "cost_comparison": {
      "has_cost_data": true,
      "when_available": { ... }
    }
  },
  "meta": { ... }
}
```

---

### 6. Executions List

**GET** `/executions`

**Purpose**: List execution records with filtering (same as /benchmarks)

**Query Parameters**: Same as `/benchmarks`

**Response**: Same structure as `/benchmarks`

---

### 7. Single Execution Detail

**GET** `/executions/{run_id}`

**Purpose**: Single execution detail view with full trace

**Path Parameters**: `run_id` (e.g., "A-kb_password_reset-01-532312")

**Response** (200):
```json
{
  "data": {
    "record": { ... full record from JSONL ... },
    "verification": {
      "outcome": "verified",
      "checks": [...],
      "reason": "All verification checks passed."
    },
    "task_definition": { ... from tasks.json ... }
  },
  "meta": { ... }
}
```

**Response** (404):
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Execution record not found",
    "details": { "run_id": "A-kb_password_reset-01-532312" }
  }
}
```

---

### 8. Escalations Summary

**GET** `/escalations/summary`

**Purpose**: Escalation analysis

**Query Parameters**: None

**Response** (200):
```json
{
  "data": {
    "per_mode": {
      "A": {"count": 0, "tool_selection": 0, "completion": 0, "succeeded": 0, "frequency": 0},
      "B": {"count": 0, "tool_selection": 0, "completion": 0, "succeeded": 0, "frequency": 0},
      "C": {"count": 8, "tool_selection": 3, "completion": 5, "succeeded": 5, "frequency": 0.286}
    },
    "overall": {
      "total_escalations": 8,
      "overall_frequency": 0.089,
      "success_rate_after_escalation": 0.625,
      "escalation_breakdown": {
        "tool_selection_pct": 37.5,
        "completion_pct": 62.5
      }
    }
  },
  "meta": { ... }
}
```

---

### 9. Experiment Metadata

**GET** `/experiments`

**Purpose**: Experiment metadata, task definitions, mode definitions

**Query Parameters**: None

**Response** (200):
```json
{
  "data": {
    "datasets": [
      {"name": "historical_mocked", "rows": 60, "cost_fields": false, "execution_type": "mocked"},
      {"name": "post_phase11_mocked", "rows": 30, "cost_fields": true, "execution_type": "mocked"},
      {"name": "live", "rows": 30, "cost_fields": true, "execution_type": "live"}
    ],
    "task_definitions": [...],
    "mode_definitions": {
      "A": "LLM-only",
      "B": "LLM + Jev hybrid",
      "C": "Hybrid with escalation"
    },
    "verification_outcomes": {
      "verified": "independent verification passed",
      "failed": "independent verification found failure",
      "unverifiable": "insufficient evidence to judge"
    }
  },
  "meta": { ... }
}
```

---

## Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `VALIDATION_ERROR` | 422 | Query parameter validation failed |
| `NOT_FOUND` | 404 | Resource not found |
| `INTERNAL_ERROR` | 500 | Server error |

---

## Versioning

- Current version: `v1`
- Breaking changes will increment major version
- All endpoints prefixed with `/api/v1/`

---

*Last updated: 2026-12-03*