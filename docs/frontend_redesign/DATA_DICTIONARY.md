# Data Dictionary — Fast Decisions, Slow Thoughts (FYP)

## Overview

This document describes the experimental data schemas used by the FastAPI backend.

## Primary Datasets

### 1. `experiments/benchmark_results.csv` (Historical)

**Rows**: 90 (60 mocked + 30 live)  
**Fields**: 28  
**Cost Fields**: No (historical pre-Phase 11)  
**Schema**:

```
timestamp, run_id, mode, task_id, execution_type, repetition, outcome,
agent_reported_success, iterations, tool_calls, tool_execution_failures,
llm_input_tokens, llm_output_tokens, llm_total_tokens,
jev_input_tokens, jev_output_tokens, jev_total_tokens,
combined_tokens, llm_latency_seconds, jev_latency_seconds,
tool_latency_seconds, total_latency_seconds,
escalation_count, tool_selection_escalations, completion_escalations,
escalation_succeeded_count, termination_reason, error
```

### 2. `experiments/post_phase11_mocked/benchmark_results.csv` (Current)

**Rows**: 30 (10 tasks × 3 modes, all mocked)  
**Fields**: 41  
**Cost Fields**: **Yes** (full Phase 11 cost accounting)  
**Execution Types**: 30 mocked (all)  
**Schema**:

```
timestamp, run_id, mode, task_id, execution_type, repetition, outcome,
agent_reported_success, iterations, tool_calls, tool_execution_failures,
llm_input_tokens, llm_output_tokens, llm_total_tokens,
jev_input_tokens, jev_output_tokens, jev_total_tokens,
combined_tokens, llm_latency_seconds, jev_latency_seconds,
tool_latency_seconds, total_latency_seconds,
escalation_count, tool_selection_escalations, completion_escalations,
escalation_succeeded_count, termination_reason, error,
groq_estimated_cost, jev_estimated_cost, total_estimated_cost,
groq_actual_cost, jev_actual_cost, total_actual_cost,
usage_measurement_method, pricing_version, pricing_date,
cost_per_successful_task, cost_per_failed_task,
groq_cost_contribution, jev_cost_contribution
```

### 3. `experiments/demo_mocked/benchmark_results.csv`

**Rows**: 30 (10 tasks × 3 modes, all mocked)  
**Fields**: 28 (historical schema, no cost fields)  
**Execution Types**: 30 mocked (all)

### 4. `experiments/results.csv` (Legacy)

**Rows**: 3 (Phase 5/6 legacy)  
**Fields**: 17  
**Avoid using** — different schema, not recommended for new dashboard.

## Field Dictionary

### Core Fields (All Datasets)

| Field | Type | Description |
|-------|------|-------------|
| `timestamp` | ISO datetime string | Run timestamp |
| `run_id` | string | Unique run identifier (e.g., `A-kb_password_reset-01-532312`) |
| `mode` | {A, B, C} | Execution mode |
| `task_id` | string | Task identifier (e.g., `kb_password_reset`) |
| `execution_type` | {mocked, live} | Execution type |
| `repetition` | int | Repetition count (currently always 1) |
| `outcome` | {verified, failed, unverifiable} | Independent verification outcome |
| `agent_reported_success` | bool string | Agent's self-reported success (kept separate from verified) |
| `iterations` | int | Control loop iterations |
| `tool_calls` | int | Number of tool calls |
| `tool_execution_failures` | int | Tool execution failures |
| `llm_input_tokens` | int | Groq input tokens |
| `llm_output_tokens` | int | Groq output tokens |
| `llm_total_tokens` | int | Groq total tokens (llm_input + llm_output) |
| `jev_input_tokens` | int | Jev input tokens (null for Mode A) |
| `jev_output_tokens` | int | Jev output tokens (null for Mode A) |
| `jev_total_tokens` | int | Jev total tokens (null for Mode A) |
| `combined_tokens` | int | llm_total + jev_total |
| `llm_latency_seconds` | float | Groq latency (seconds) |
| `jev_latency_seconds` | float | Jev latency (seconds) (null for Mode A) |
| `tool_latency_seconds` | float | Tool latency (seconds) |
| `total_latency_seconds` | float | Sum of all latencies |
| `escalation_count` | int | Total escalations |
| `tool_selection_escalations` | int | Tool-selection escalations |
| `completion_escalations` | int | Completion escalations |
| `escalation_succeeded_count` | int | Escalations that succeeded |
| `termination_reason` | string | How the run ended |
| `error` | string | Live API error details (null for mocked) |

### Cost Fields (Post-Phase 11 Only)

| Field | Type | Description |
|-------|------|-------------|
| `groq_estimated_cost` | float | Estimated Groq cost (reference pricing × tokens) |
| `jev_estimated_cost` | float | Estimated Jev cost (reference pricing × tokens) |
| `total_estimated_cost` | float | Estimated total cost |
| `groq_actual_cost` | float | Actual Groq cost (null if unmeasured) |
| `jev_actual_cost` | float | Actual Jev cost (null if unmeasured) |
| `total_actual_cost` | float | Actual total cost |
| `usage_measurement_method` | string | e.g., `provider_reported` |
| `pricing_version` | string | e.g., `2026-11-16-v1` |
| `pricing_date` | string | e.g., `2026-11-16` |
| `cost_per_successful_task` | float | Computed cost per success |
| `cost_per_failed_task` | float | Computed cost per failure |
| `groq_cost_contribution` | float | Groq share of estimated cost |
| `jev_cost_contribution` | float | Jev share of estimated cost |

## Metric Definitions

### Success Rates

1. **Verified success rate** = `verified_successes / run_count`
   - Denominator: total runs in mode
   - Numerator: runs with `verification.outcome == "verified"`
   - **Primary research metric**

2. **Agent-reported success rate** = `agent_reported_successes / run_count`
   - Denominator: total runs in mode
   - Numerator: runs where `agent_reported_success == "true"`
   - **Comparison only; not ground truth**

3. **Verified success rate among verifiable runs** = `verified_succ / (verified_succ + verified_fail + unverifiable)`

### Escalation Frequency

- `escalation_count / run_count` (Mode C feature)

### Cost Metrics

- **Estimated cost** = reference pricing × recorded tokens (economic estimate, not billing)
- **Actual cost** = measured expenditure (only when available)
- **Cost per successful task** = `total_estimated_cost / verified_successes`
- **Cost per failed task** = `total_estimated_cost / verified_failures`

### Missing Value Handling

- Missing numeric values → `null` (never 0)
- Missing Jev values in Mode A → `null` (never 0)
- Missing actual costs → `null` (never 0)
- Missing cost fields → cost data unavailable, not $0

## Cost Metrics Definitions

### Estimated Cost
**Estimated cost** = reference pricing × recorded tokens (economic estimate, not billing).
- Reference pricing (v2026-11-16-v1):
  - Groq GPT-OSS 120B: $0.15/M input tokens, $0.60/M output tokens
  - Jev 1.14.0: $0.042/M input tokens, $0.00/M output tokens

### Actual Cost
**Actual cost** = measured expenditure (only when available).
- Groq mocked = $0 (free-tier assumption); Jev actual not established
- Live actual cost only from provider billing

### Cost Per Task
- Cost per successful task = total_estimated_cost / verified_successes (when verified_successes > 0 and cost data exists)
- Cost per failed task = total_estimated_cost / verified_failures

### Cost Availability by Dataset
| Dataset | Cost Fields | Notes |
|---------|-------------|-------|
| post_phase11_mocked | Yes | Full Phase 11 cost accounting (41 fields) |
| live (subset of historical) | Some | May have cost fields on certain rows |
| historical_mocked | No | Pre-Phase 11, no cost fields |
| demo_mocked | No | 28-field schema, no cost fields |
| results.csv | No | Legacy Phase 5/6 file |

### Integrity Rules
- Estimated cost ≠ actual billing — always labeled as economic estimate
- Missing costs are N/A, never $0
- Historical datasets without cost fields show N/A
- Never compare datasets with different cost availability
- Groq and Jev costs remain provider-separated

---

*Last updated: 2026-12-03*