# FRONTEND REDESIGN IMPLEMENTATION PLAN

## Executive Summary

This plan documents a comprehensive two-day frontend modernization of the "Fast Decisions, Slow Thoughts" research prototype. The existing Streamlit dashboard (`app.py`) is to be replaced with a premium, modern AI Agent Benchmarking and Observability Platform built on the React technology stack: **React, Vite, TypeScript, Tailwind CSS, shadcn/ui, Recharts, TanStack Query, React Router, Axios, Lucide React, Framer Motion**.

The existing research implementation, benchmark CSVs, experimental results, and agent logic must remain completely untouched. The FastAPI backend acts as a read-only data-serving layer between the new frontend and the existing CSV/JSONL experimental artifacts.

**Key finding**: The existing data has significant structure but the live rows contain live API errors and mixed schemas. The post-Phase 11 mocked dataset provides the cleanest, cost-annotated data for dashboard development (30 rows, 10 tasks × 3 modes, with full token and cost fields).

---

## 1. Existing Repository Architecture

### 1.1 Project Structure

```
D:\Internship\Malaysia Internship\FYP\hybrid_agent_mvp\
├── app.py                          # Streamlit dashboard (existing; to be replaced)
├── agents/                         # Agent implementations (frozen)
│   ├── baseline_agent.py           # Mode A: LLM-only
│   ├── hybrid_agent.py            # Mode B/C: LLM + Jev hybrid
│   ├── control_loop.py            # Control loop logic
│   └── escalation_agent.py        # Escalation logic
├── config/                         # Configuration (frozen)
│   ├── pricing.py                 # Phase 11 pricing config
│   └── settings.py                # .env loading + validation
├── data/                           # Benchmark datasets (frozen)
│   ├── knowledge_base.json        # Knowledge base content
│   └── tasks.json                 # 10 benchmark tasks with verification rules
├── evaluation/                     # Evaluation modules (frozen)
│   ├── metrics.py                 # Metric aggregation (MetricSummary dataclass)
│   ├── task_verifier.py           # Independent verification (verified/failed/unverifiable)
│   └── logger.py                  # Append-only experiment logger
├── experiments/                    # Experimental artifacts (frozen)
│   ├── benchmark_results.csv      # 90 rows: 60 mocked + 30 live (28-field schema)
│   ├── benchmark_results.jsonl    # Full execution + verification records
│   ├── demo_mocked/benchmark.csv  # 30 rows: 10 tasks × 3 modes (clean, 28-field)
│   ├── post_phase11_mocked/benchmark.csv  # 30 rows: 10 tasks × 3 modes (41-field, cost-annotated)
│   └── results.csv                # Legacy Phase 5/6 file (3 rows)
├── scripts/                        # Experiment runner scripts (frozen)
│   ├── run_benchmark.py           # Benchmark execution
│   ├── run_baseline.py            # Single-mode runs
│   ├── run_hybrid.py              # Hybrid mode runs
│   ├── demo_mode_c.py             # Mode C demo (mocked)
│   └── ...
├── agents/                         # (see above)
├── models/                         # LLM/Jev client models
├── tools/                          # Tool registry
├── tests/                          # 190 mocked tests
├── docs/                           # Research documentation
│   ├── ARCHITECTURE.md            # Architecture description
│   ├── EXPERIMENTS.md             # Research questions, modes, metrics
│   ├── DEVELOPMENT.md             # Setup, testing, extending
│   └── ...
└── documentations/                 # Historical phase notes
```

### 1.2 Data Schema Summary

| Field | Type | Available in | Description |
|-------|------|-------------|-------------|
| `timestamp` | ISO datetime string | All | Run timestamp |
| `run_id` | string | All | Unique run identifier |
| `mode` | {A, B, C} | All | Execution mode |
| `task_id` | string | All | Task identifier (matches `data/tasks.json`) |
| `execution_type` | {mocked, live} | All | Execution type |
| `repetition` | int (usually 1) | All | Repetition count |
| `outcome` | {verified, failed, unverifiable} | CSV+JSONL | Independent verification outcome |
| `agent_reported_success` | bool string | All | Agent's self-reported success |
| `iterations` | int | All | Control loop iterations |
| `tool_calls` | int | All | Number of tool calls |
| `tool_execution_failures` | int | All | Tool execution failures |
| `llm_input_tokens` | int | All | Groq input tokens |
| `llm_output_tokens` | int | All | Groq output tokens |
| `llm_total_tokens` | int | All | Groq total tokens (= llm_input + llm_output) |
| `jev_input_tokens` | int (post-11) | All (some None in mock) | Jev input tokens |
| `jev_output_tokens` | int (post-11) | All (some None in mock) | Jev output tokens |
| `jev_total_tokens` | int (post-11) | All (some None in mock) | Jev total tokens |
| `combined_tokens` | int | All | llm_total + jev_total |
| `llm_latency_seconds` | float | All | Groq latency |
| `jev_latency_seconds` | float | All (some 0 in mock) | Jev latency |
| `tool_latency_seconds` | float | All | Tool latency |
| `total_latency_seconds` | float | All | Sum of all latencies |
| `escalation_count` | int | All | Total escalations |
| `tool_selection_escalations` | int | All | Tool-selection escalations |
| `completion_escalations` | int | All | Completion escalations |
| `escalation_succeeded_count` | int | All | Escalations that succeeded |
| `termination_reason` | string | All | How the run ended |
| `error` | string | All (live only) | Live API error details |
| `groq_estimated_cost` | float (post-11) | post-11 only | Estimated Groq cost |
| `jev_estimated_cost` | float (post-11) | post-11 only | Estimated Jev cost |
| `total_estimated_cost` | float (post-11) | post-11 only | Total estimated cost |
| `groq_actual_cost` | float (post-11) | post-11 only | Actual Groq cost (None if unmeasured) |
| `jev_actual_cost` | float (post-11) | post-11 only | Actual Jev cost (None if unmeasured) |
| `total_actual_cost` | float (post-11) | post-11 only | Total actual cost |
| `usage_measurement_method` | string (post-11) | post-11 only | e.g. "provider_reported" |
| `pricing_version` | string (post-11) | post-11 only | e.g. "2026-11-16-v1" |
| `pricing_date` | string (post-11) | post-11 only | e.g. "2026-11-16" |
| `cost_per_successful_task` | float (post-11) | post-11 only | Computed cost per success |
| `cost_per_failed_task` | float (post-11) | post-11 only | Computed cost per failure |
| `groq_cost_contribution` | float (post-11) | post-11 only | Groq share of estimated cost |
| `jev_cost_contribution` | float (post-11) | post-11 only | Jev share of estimated cost |

### 1.3 Three Experimental Modes

| Mode | Name | Groq (System Two) | Jev (System One) |
|------|------|-------------------|------------------|
| A | LLM-only | All decisions (planning, tool selection, arguments, completion, final response) | — |
| B | LLM + Jev hybrid | Planning, arguments, final response | Tool selection, completion, loop detection, progress |
| C | Hybrid with escalation | As B, plus advisory review | As B, with Groq escalation when uncertain |

### 1.4 Verification Framework

The evaluation framework independently verifies outcomes from agent self-reports:

- **verified**: All deterministic checks passed (tool evidence, final response rules)
- **failed**: At least one check failed (evidence shows expected outcome not achieved)
- **unverifiable**: Insufficient evidence to judge (missing execution record, no verification rules, run that errored)

The agent's `success` flag is **never** used as ground truth; it is kept separate from the independently verified outcome.

---

## 2. Existing Frontend Analysis

### 2.1 Current Streamlit Dashboard (app.py)

The existing `app.py` is a 1787-line Streamlit application with 7 pages:

1. **Overview** - KPI cards (total runs, verified success rate, mocked/live counts), mode distribution, latency, token consumption, escalations, economic cost summary
2. **Experiment Comparison** - Filtered comparison of modes A/B/C with success rates, latency, token usage, tool usage, escalation frequency, cost comparison
3. **Cost Analysis** - Per-mode cost summary with estimated/actual costs, cost share breakdown, cost per task
4. **Performance Analysis** - Latency distributions, token usage distributions, iterations/tool calls, per-task results
5. **Run Experiment** - Single-task execution playground (mocked/live opt-in)
6. **Experiment History** - Append-only recorded experiments with filtering by mode/execution type
7. **Architecture** - Text description of the three-mode architecture and safeguards

**Design tokens used**: C_COLORS (blue/orange/aqua), STATUS_COLORS (green/red/gray), PLOT_TEMPLATE="plotly_white"

**Key metric helpers** (already implemented in app.py):
- `get_mode_success_rates()` - Per-mode verified/agent-reported counts
- `get_latency_data()` - Per-mode latency lists
- `get_token_data()` - Per-mode token breakdowns (Groq/Jev/combined)
- `get_escalation_data()` - Per-mode escalation counts
- `get_cost_data()` - Per-mode economic cost data (Phase 11 only)
- `compute_mode_aggregates()` - Full per-mode aggregate table

### 2.2 Strengths of Existing Dashboard

- Proper separation of mocked and live data
- Correct handling of missing values as N/A (never fabricated as zero)
- Correct distinction between agent_reported_success and independently verified outcome
- Per-mode success rate computation using verified denominator
- Economic cost data only shown when Phase 11 cost fields exist
- Provider-distinguishable token buckets (Groq vs Jev never merged)

### 2.3 Weaknesses / Areas for Improvement

- Streamlit-specific styling limitations
- Plotly White template (generic, not dark-themed)
- No responsive design beyond Streamlit's column layout
- Basic KPI card styling
- No glassmorphism or premium aesthetics
- No subtle animations
- Fixed color palette (C_COLORS: blue/orange/aqua)
- No sidebar navigation with active state
- No modern SaaS-style layout

---

## 3. Existing Backend Analysis

### 3.1 Current Data Serving

The existing backend is the Streamlit app itself, which reads CSV/JSONL files directly. There is no separate FastAPI layer currently.

### 3.2 Proposed FastAPI Architecture

A minimal FastAPI read-only layer should be created to serve the experimental data to the React frontend. This separation ensures:

- The React frontend never directly accesses filesystem paths
- Data processing/normalization is centralized
- API can evolve independently of frontend
- Proper error handling and validation
- Type-safe Pydantic schemas

### 3.3 Recommended FastAPI Endpoints

| Endpoint | Purpose | Query Parameters | Response Schema |
|----------|---------|------------------|-----------------|
| `GET /api/v1/health` | Health check | none | `{status: "ok"}` |
| `GET /api/v1/overview` | Overview statistics | none | `{total_runs, mocked_count, live_count, mode_breakdown, verification_distribution, latency_stats, token_means, escalation_stats, cost_aggregates}` |
| `GET /api/v1/benchmarks` | All benchmark records | `mode?`, `execution_type?`, `task_id?`, `verification_outcome?` | `{records: [...], count: int}` |
| `GET /api/v1/benchmarks/summary` | Per-mode aggregates | none (uses all records or filtered) | `{mode_A, mode_B, mode_C: MetricSummary}` |
| `GET /api/v1/comparisons/modes` | Mode comparison metrics | `baseline_mode?` (e.g., "A") | `{compared_modes: [...], success_rates, latency_comparison, token_comparison, escalation_comparison, cost_comparison}` |
| `GET /api/v1/executions` | Execution records list | `mode?`, `execution_type?`, `task_id?`, `verification_outcome?` | `{records: [...], count: int}` |
| `GET /api/v1/executions/{run_id}` | Single execution detail | `run_id` (path) | `{record: dict}` |
| `GET /api/v1/escalations/summary` | Escalation summary | none | `{per_mode: {count, tool_selection, completion, succeeded}, overall: {total_rate, success_rate_after_escalation}}` |
| `GET /api/v1/experiments` | Experiment metadata | none | `{datasets: [{name, rows, cost_fields, execution_types}], task_definitions, mode_definitions}` |

### 3.4 API Route Separation

- **API routes** (`app/api/v1/`): FastAPI route handlers, minimal logic, delegate to services
- **Business/data processing services** (`app/api/services/`): Data loading, filtering, metric computation, cost derivation
- **Pydantic schemas** (`app/api/schemas/`): Request/response validation, type definitions for all endpoints
- **Configuration** (`app/api/config/`): Pricing config, model constants, field mappings
- **Data loading** (`app/api/loading/`): CSV/JSONL readers, schema normalization, missing value handling

### 3.5 Data Processing Rules (from existing code)

The FastAPI services must replicate the existing data handling rules:

1. **Missing values stay None** - never fabricated as zero
2. **Mocked/live separation** - never mixed in one comparison
3. **Verification categories** - verified/failed/unverifiable kept separate
4. **Agent-reported vs independent** - `agent_reported_success` kept distinct from verified outcome
5. **Cost data availability** - only shown when Phase 11 cost fields exist; historical rows show N/A
6. **Provider-distinguishable tokens** - Groq (llm_*) vs Jev (jev_*) never merged; combined computed from totals
7. **Escalation counts from decision_history** - not from API-call counts

---

## 4. Experiment Artifact and Dataset Analysis

### 4.1 Dataset Inventory

| Dataset | Rows | Modes | Execution Types | Cost Fields | Best For |
|---------|------|-------|-----------------|-------------|----------|
| `experiments/benchmark_results.csv` | 90 | A:30, B:30, C:30 | 60 mocked + 30 live | No | Historical analysis, live vs mocked comparison |
| `experiments/benchmark_results.jsonl` | 90+ | A:30, B:30, C:30 | 60 mocked + 30 live | No | Full execution traces, verification details |
| `experiments/demo_mocked/benchmark_results.csv` | 30 | A:10, B:10, C:10 | 100% mocked | No | Clean single-version comparison (10 tasks × 3 modes) |
| `experiments/post_phase11_mocked/benchmark_results.csv` | 30 | A:10, B:10, C:10 | 100% mocked | Yes (41 fields) | Cost-annotated analysis, per-token economic evaluation |
| `experiments/results.csv` | 3 | mixed | legacy | No | Legacy Phase 5/6 data (not recommended) |

### 4.2 Data Quality Assessment

**Strengths**:
- Deterministic: same 10 tasks, same 3 modes, same repetitions
- Well-structured: consistent schemas within each dataset
- Proper verification: verified/failed/unverifiable categories
- Cost-annotated: post-11 dataset has full economic data
- Provider-distinguishable: Groq vs Jev tokens always separate

**Limitations**:
- Live rows contain API errors (GroqClientError: JSON validate failed) - these are real execution failures, not dashboard bugs
- Some mocked rows have `jev_*` fields empty (Mode A has no Jev involvement)
- `combined_tokens` in Mode A rows is just `llm_total_tokens` (jev_total is empty/None)
- Legacy `results.csv` has different schema - avoid using
- 3 live runs out of 90 had execution errors (Groq API validation failures)

### 4.3 Metric Derivation Rules

**Directly recorded** (from CSV/JSONL):
- `timestamp`, `run_id`, `mode`, `task_id`, `execution_type`, `repetition`
- `outcome` (verified/failed/unverifiable)
- `agent_reported_success` (bool string)
- `iterations`, `tool_calls`, `tool_execution_failures`
- `llm_input_tokens`, `llm_output_tokens`, `llm_total_tokens`
- `jev_input_tokens`, `jev_output_tokens`, `jev_total_tokens`
- `combined_tokens`
- `llm_latency_seconds`, `jev_latency_seconds`, `tool_latency_seconds`, `total_latency_seconds`
- `escalation_count`, `tool_selection_escalations`, `completion_escalations`, `escalation_succeeded_count`
- `termination_reason`, `error`
- Cost fields (post-11 only)

**Safely derivable**:
- `combined_tokens` = `llm_total_tokens` + `jev_total_tokens` (when both available)
- `total_latency_seconds` ≈ `llm_latency_seconds` + `jev_latency_seconds` + `tool_latency_seconds` (approximate, may have rounding)
- Success rates: `verified_successes / run_count`, `agent_reported_successes / run_count`
- Escalation frequency: `escalation_count / run_count`
- Token means: `sum(tokens) / run_count` (only where non-None)

**Cannot be calculated** (data missing):
- Per-tool latency breakdown per execution step (only aggregated `tool_latency_seconds` available)
- Per-iteration timing (no iteration-level latency data)
- Cost per individual task without cost fields (historical rows have no cost data)
- Verification reason details without accessing JSONL `verification` and `raw_execution` objects
- Live actual cost figures (Groq actual = $0 by free-tier assumption; Jev actual not established)

### 4.4 Individual Execution Traces

- **Available via JSONL**: Each JSONL record contains `raw_execution` (full agent record) and `verification` (VerificationResult)
- **Not directly in CSV**: CSV only has aggregated fields; detailed traces require JSONL
- **Timeline support**: Possible via `decision_history` in raw execution (Mode B/C), but not currently exposed in dashboard

### 4.5 Multiple Experiment Sessions

- **Historical mocked**: `experiments/benchmark_results.csv` + `demo_mocked/` (Phases 1-10)
- **Post-Phase 11 mocked**: `experiments/post_phase11_mocked/` (cost-annotated, same 10 tasks × 3 modes)
- **Live runs**: `experiments/benchmark_results.csv` has 30 live rows (appended by Phase 11+ logger)
- **Legacy Phase 5/6**: `experiments/results.csv` (3 rows, different schema - avoid)

### 4.6 Execution Types and Repetitions

- All rows have `execution_type` ∈ {mocked, live}
- All rows have `repetition` = 1 (no replication in current dataset)
- 10 unique tasks, each executed in all 3 modes
- Mode A: LLM-only, no Jev tokens (jev_* fields empty/None, combined = llm_total)
- Mode B: LLM + Jev hybrid, Jev present
- Mode C: Hybrid with escalation, Jev present with escalation events

### 4.7 Cost Data Availability

- **post_phase11_mocked**: 30 rows with full cost fields (groq_estimated, jev_estimated, total_estimated, etc.)
- **benchmark_results.csv (historical)**: 60 mocked rows with NO cost fields; 30 live rows with cost fields
- **demo_mocked**: 30 rows with NO cost fields (28-field schema)
- **Pricing**: Centralized in `config/pricing.py` - Groq GPT-OSS 120B: $0.15/M input, $0.60/M output; Jev 1.14.0: $0.042/M input, $0.00/M output
- **Actual costs**: Groq mocked = $0 (free-tier assumption); Jev actual not established; live actual only from provider billing

---

## 5. Research Metric Definitions and Integrity Considerations

### 5.1 Verification Categories (Critical)

The dashboard must **never** automatically classify unverifiable outcomes as failures or successes. The three categories are:

| Category | Definition | Denominator for Rate Calculations |
|----------|-----------|-----------------------------------|
| **verified** | Independent verification passed all checks | All runs (including unverifiable and failed) |
| **failed** | Independent verification found evidence of failure | All runs |
| **unverifiable** | Insufficient evidence to judge outcome | All runs |

### 5.2 Success Rate Calculations

**Three distinct rates must be shown**:

1. **Verified success rate** = `verified_succ / run_count`
   - Denominator: total runs in mode
   - Numerator: runs with `verification.outcome == "verified"`
   - **This is the primary research metric**

2. **Agent-reported success rate** = `agent_succ / run_count`
   - Denominator: total runs in mode
   - Numerator: runs where `agent_reported_success == "true"`
   - **For comparison only; not ground truth**

3. **Verified success rate among verifiable runs** = `verified_succ / (verified_succ + verified_fail + unverifiable)`
   - **Alternative denominator** for research questions about "of runs we could evaluate"

**Never combine** verified and agent-reported rates in the numerator with a single denominator without clearly distinguishing them.

### 5.3 Aggregation Problems to Address

| Problem | Recommendation |
|---------|----------------|
| **Repetitions** | All runs have repetition=1; no aggregation needed, but display per-run data |
| **Task differences** | 10 diverse tasks (knowledge retrieval, service status, ticket creation, multi-step); show per-task breakdown or filter by task |
| **Experiment sessions** | Distinguish historical mocked vs post-11 mocked vs live; never merge in single comparison |
| **Execution types** | Mocked and live must remain separate; any comparison must filter by execution_type |
| **Mode C escalation behavior** | Show escalation counts separately from success rates; escalation ≠ success or failure |

### 5.4 Frontend Display Rules

1. **Always show three outcome counts**: verified, failed, unverifiable
2. **Show verified success rate** = verified / total runs (primary metric)
3. **Show agent-reported success rate** = agent_succ / total runs (comparison metric, clearly labeled)
4. **Show verification coverage** = (verified + failed) / total runs (percentage of runs with determinable outcome)
5. **Never show unverifiable as failed** or infer causal relationships from aggregate counts
6. **Cost data**: only show estimated equivalent cost (reference pricing × recorded tokens); never show actual costs unless explicitly measured; historical rows show N/A

### 5.5 Recommended Additional Metrics

- **Verification coverage** = (verified + failed) / total runs × 100%
- **Cost per verified success** = total_estimated_cost / verified_succ (when verified_succ > 0 and cost data exists)
- **Cost per task** = total_estimated_cost / run_count (when cost data exists)
- **Mode distribution** = count per mode (pie chart or stacked bar)
- **Token efficiency** = combined_tokens / verified_succ (tokens per verified success, when data available)

---

## 6. Recommended Application Architecture

### 6.1 High-Level Architecture

```
React Frontend (Vite + TypeScript + Tailwind) ←FastAPI→ Python Data Services ←CSV/JSONL Artifacts
```

### 6.2 Frontend Architecture

```
src/
├── app/                    # Root app component, router configuration
│   └── main.tsx            # Entry point
├── pages/                  # Page components (one per route)
│   ├── OverviewPage.tsx
│   ├── ExperimentComparisonPage.tsx
│   ├── CostAnalysisPage.tsx
│   ├── PerformanceAnalysisPage.tsx
│   ├── ExecutionExplorerPage.tsx
│   ├── ModeComparisonPage.tsx
│   ├── EscalationAnalysisPage.tsx
│   └── ArchitecturePage.tsx
├── layout/                 # Layout components
│   ├── MainLayout.tsx      # Header, sidebar, content area
│   └── Sidebar.tsx         # Navigation with active state
├── components/             # Reusable UI components
│   ├── ui/                 # shadcn/ui components (buttons, cards, inputs, etc.)
│   ├── kpi/                # KPI card components
│   ├── charts/             # Rechart-based chart components
│   ├── tables/             # Professional data table components
│   ├── filters/            # Filter components (mode, task, execution type)
│   ├── empty-states/       # Empty state illustrations/states
│   └── loading-error/      # Loading and error state components
├── api/                    # API service hooks
│   ├── useQueryClient.tsx  # TanStack Query client setup
│   ├── api-client.ts      # Axios instance with baseURL
│   └── endpoints.ts       # All API endpoint URLs
├── hooks/                  # Custom React hooks
│   ├── useBenchmarkData.tsx  # Data fetching with TanStack Query
│   ├── useModeComparison.tsx # Mode comparison state
│   ├── useFilters.tsx         # Filter state management
│   └── useExecutionDetail.tsx # Single run detail state
├── types/                  # TypeScript type definitions
│   ├── api.ts              # API response schemas (matching FastAPI)
│   ├── metrics.ts          # MetricSummary-like types
│   └── shared.ts           # Shared type utilities
├── utils/                  # Utility functions
│   ├── formatters.ts       # Number/date/formatting helpers
│   ├── metric-calculators.ts # Derived metric computations
│   └── data-filtering.ts   # Filtering logic for benchmark data
├── constants/              # Application constants
│   ├── modeNames.ts        # Mode A/B/C → full name mapping
│   ├── statusColors.ts     # verification outcome colors
│   └── pricing.ts          # Pricing config (reference, not for billing)
├── styles/                 # Global styles, Tailwind customization
│   ├── dark-theme.css      # Deep navy/charcoal base
│   ├── typography.css      # Inter font, scaling
│   └── animations.css      # Subtle motion rules
└── utils/                  # (duplicate - keep in one place)
```

### 6.3 shadcn/ui Component Usage

| Component | Purpose | Reason |
|-----------|---------|--------|
| `button` | Action buttons | Standard interactive element |
| `card` | KPI cards, section containers | Clean container with subtle elevation |
| `dialog` | Modals for execution detail, confirmation | Accessible popovers |
| `tooltip` | Hover tips for charts, metrics | Contextual help |
| `progress` | Progress bars for latency/token trends | Visual progress indication |
| `alert` | Error/success messages | Replacing st.error/st.success |
| `dropdown-menu` | Mode/task filters | Consistent UX |
| `command-palette` | Keyboard navigation | Accessibility |
| `separator` | Section dividers | Visual organization |
| `sheet` | Drawer for side panels | Modern mobile approach |

### 6.4 Chart Recommendations (via dataviz skill)

| Metric | Chart Type | Rationale |
|--------|-----------|-----------|
| Success rate by mode | Bar chart (grouped) | Clear comparison of A/B/C |
| Latency distribution | Box plot with points=all | Show distribution + individual runs |
| Token consumption | Bar chart (provider-separated) | Groq vs Jev distinguishability |
| Escalation frequency | Bar chart (grouped) | Mode comparison |
| Cost comparison | Bar chart (grouped) | Estimated cost per mode |
| Per-task results | Table (not chart) | 10 tasks, detailed per-row data |
| Token distributions over time | Not supported (no temporal data in artifacts) | Use static distribution instead |
| Verification coverage | Donut chart | Show verified/failed/unverifiable proportions |
| Cost contribution share | 100% stacked bar | Groq vs Jev cost share |

### 6.5 Data Flow

```
1. App loads → useBenchmarkData fetches from /api/v1/overview + /api/v1/benchmarks
2. TanStack Query caches responses; refetch on filter changes
3. Filters (mode, task, execution_type, verification) update query keys
4. Derived metrics computed from cached data (in hooks or components)
5. UI renders: KPI cards → tables → charts → filters
6. Row click → navigate to Execution Detail page (via React Router)
7. Detail panel fetches /api/v1/executions/{run_id}
```

---

## 7. Proposed REST API Specifications

### 7.1 Base URL

```
GET http://localhost:8000/api/v1/...
```

### 7.2 Endpoint Specifications

#### `GET /api/v1/health`

- **Purpose**: Health check for the API server
- **Query Parameters**: None
- **Response**:
  ```json
  {
    "status": "ok",
    "timestamp": "2026-11-27T...Z",
    "version": "v1"
  }
  ```
- **Status Codes**: 200 (ok), 503 (service unavailable)

#### `GET /api/v1/overview`

- **Purpose**: Key benchmark statistics for the Overview page
- **Query Parameters**: None (returns data for all records, or filtered by context)
- **Response**:
  ```json
  {
    "total_runs": 90,
    "mocked_runs": 60,
    "live_runs": 30,
    "mode_distribution": {"A": 30, "B": 30, "C": 30},
    "verification_distribution": {"verified": 78, "failed": 10, "unverifiable": 2},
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
  }
  ```

#### `GET /api/v1/benchmarks`

- **Purpose**: List benchmark records with optional filtering
- **Query Parameters**:
  - `mode`: "A" | "B" | "C" | "All"
  - `execution_type`: "mocked" | "live" | "All"
  - `task_id`: string (filter by task)
  - `verification_outcome`: "verified" | "failed" | "unverifiable" | "All"
- **Response**:
  ```json
  {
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
        "dataset": "historical_mocked"
      }
    ],
    "count": 90,
    "filters_applied": {}
  }
  ```

#### `GET /api/v1/benchmarks/summary`

- **Purpose**: Per-mode aggregated metrics (same structure as MetricSummary in evaluation/metrics.py)
- **Query Parameters**: None (or filtered same as /benchmarks)
- **Response** (per mode):
  ```json
  {
    "mode": "A",
    "run_count": 30,
    "verified_successes": 28,
    "verified_failures": 1,
    "unverifiable": 1,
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
  }
  ```

#### `GET /api/v1/comparisons/modes`

- **Purpose**: Mode comparison metrics for Page 4
- **Query Parameters**: `baseline_mode`?: "A" (compare all other modes to baseline)
- **Response**:
  ```json
  {
    "baseline_mode": "A",
    "compared_modes": ["B", "C"],
    "success_rate_comparison": {
      "mode": "A", "verified_rate": 0.933, "agent_rate": 0.967,
      "mode": "B", "verified_rate": 1.0, "agent_rate": 1.0,
      "mode": "C", "verified_rate": 1.0, "agent_rate": 1.0
    },
    "latency_comparison": {
      "mode": "A", "mean": 0.213,
      "mode": "B", "mean": 6.842,
      "mode": "C", "mean": 15.231
    },
    "token_comparison": {
      "mode": "A", "llm_mean": 30, "jev_mean": null,
      "mode": "B", "llm_mean": 45, "jev_mean": 24,
      "mode": "C", "llm_mean": 45, "jev_mean": 24
    },
    "escalation_comparison": {
      "mode": "A", "count": 0,
      "mode": "B", "count": 0,
      "mode": "C", "count": 8 (example)
    },
    "cost_comparison": {
      "has_cost_data": true/false,
      "when_available": { ... }
    }
  }
  ```

#### `GET /api/v1/executions`

- **Purpose**: List execution records with filtering
- **Query Parameters**: Same as /benchmarks (mode, execution_type, task_id, verification_outcome)
- **Response**: Same structure as /benchmarks/records

#### `GET /api/v1/executions/{run_id}`

- **Purpose**: Single execution detail view
- **Path Parameters**: `run_id` (e.g., "A-kb_password_reset-01-532312")
- **Response**:
  ```json
  {
    "record": { ... full record from JSONL with verification and raw_execution ... },
    "verification": {
      "outcome": "verified",
      "checks": [...],
      "reason": "All verification checks passed."
    },
    "task_definition": { ... from tasks.json ... }
  }
  ```

#### `GET /api/v1/escalations/summary`

- **Purpose**: Escalation analysis for Page 5
- **Query Parameters**: None
- **Response**:
  ```json
  {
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
  }
  ```

#### `GET /api/v1/experiments`

- **Purpose**: Experiment metadata and task definitions
- **Query Parameters**: None
- **Response**:
  ```json
  {
    "datasets": [
      {"name": "historical_mocked", "rows": 60, "cost_fields": false, "execution_type": "mocked"},
      {"name": "post_phase11_mocked", "rows": 30, "cost_fields": true, "execution_type": "mocked"},
      {"name": "live", "rows": 30, "cost_fields": true, "execution_type": "live"}
    ],
    "task_definitions": [... from data/tasks.json ...],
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
  }
  ```

---

## 8. React Project Structure

### 8.1 Recommended Directory Layout

```
src/
├── main.tsx                # ReactDOM.createRoot entry
├── App.tsx                 # Router setup with React Router
├── pages/                  # Page components (one per route)
│   ├── OverviewPage.tsx
│   ├── ExperimentComparisonPage.tsx
│   ├── CostAnalysisPage.tsx
│   ├── PerformanceAnalysisPage.tsx
│   ├── ExecutionExplorerPage.tsx
│   ├── ModeComparisonPage.tsx
│   ├── EscalationAnalysisPage.tsx
│   └── ArchitecturePage.tsx
├── layout/                 # Layout components
│   ├── MainLayout.tsx      # Header + sidebar + content
│   └── Sidebar.tsx         # Navigation with active state, responsive toggle
├── components/             # Reusable UI components
│   ├── ui/                 # shadcn/ui components (extracted from components.json)
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── dropdown-menu.tsx
│   │   ├── input.tsx
│   │   ├── label.tsx
│   │   ├── menubar.tsx
│   │   ├── separator.tsx
│   │   ├── sheet.tsx
│   │   ├── skeleton.tsx
│   │   ├── table.tsx
│   │   ├── textarea.tsx
│   │   ├── toast.tsx
│   │   → 20+ standard components
│   ├── kpi/                # KPI card components
│   │   ├── KpiCard.tsx     # Stat number with icon and trend
│   │   ├── KpiTrendArrow.tsx
│   │   └── kpi-styles.css
│   ├── charts/             # Rechart chart components
│   │   ├── BarChart.tsx    # Generic bar chart with mode colors
│   │   ├── BoxPlotChart.tsx # Box plot for latency distributions
│   │   ├── DonutChart.tsx  # Verification outcome donut
│   │   └── LineChart.tsx   # Trend charts (if temporal data added)
│   ├── tables/             # Professional data table components
│   │   ├── BenchmarkTable.tsx # React Table / TanStack Table
│   │   ├── ExecutionRow.tsx   # Clickable row with detail panel
│   │   └── empty-state-table.tsx
│   ├── filters/            # Filter components
│   │   ├── ModeFilter.tsx  # Radio group for mode A/B/C
│   │   ├── ExecutionTypeFilter.tsx # Radio group mocked/live
│   │   ├── TaskFilter.tsx  # Select box for task IDs
│   │   └── VerificationFilter.tsx # Outcome checkboxes
│   ├── empty-states/       # Empty state illustrations/states
│   │   ├── no-data.tsx
│   │   ├── no-runs-selected.tsx
│   │   └── loading-state.tsx
│   └── loading-error/      # Loading and error state components
│       ├── LoadingSpinner.tsx
│       ├── ErrorBoundary.tsx
│       └── useAsync.tsx
├── hooks/                  # Custom React hooks
│   ├── useBenchmarkData.tsx  # TanStack Query: fetch overview/benchmarks
│   ├── useModeComparison.tsx # TanStack Query: mode comparison data
│   ├── useFilters.tsx         # Filter state + TanStack Query key management
│   ├── useExecutionDetail.tsx # TanStack Query: single run detail
│   └── useExperimentMetadata.tsx # TanStack Query: /api/v1/experiments
├── types/                  # TypeScript type definitions
│   ├── api.ts              # API response schemas matching FastAPI
│   ├── metrics.ts           # MetricSummary-like types (research metrics)
│   ├── modes.ts             # Mode enum, names, colors
│   ├── verification.ts      # Verified/failed/unverifiable types
│   └── shared.ts            # Utility types
├── utils/                  # Utility functions
│   ├── formatters.ts        # Number/percent/formatting (N/A, decimal, currency)
│   ├── metric-calculators.ts # Derived metric computations (from existing app.py helpers)
│   └── data-filtering.ts    # Filtering logic for benchmark data
├── constants/              # Application constants
│   ├── modeNames.ts         # Mode A/B/C → full name, color mapping
│   ├── statusColors.ts      # verification outcome colors (verified/failed/unverifiable)
│   └── pricing.ts           # Reference pricing (not for billing in frontend)
├── styles/                 # Global styles, Tailwind customization
│   ├── dark-theme.css       # Deep navy/charcoal base, violet/blue accents
│   ├── typography.css       # Inter font import, scaling rules
│   └── animations.css       # Subtle motion rules (reduce-motion support)
└── config/                 # Application configuration
    ├── api.ts              # Base URL, Axios instance with Axios instance
    └── queryClient.ts       # TanStack Query client configuration
```

### 8.2 Key Design Decisions

1. **Dark theme**: Deep navy/charcoal background (#0a0a20 / #1a1a2e), violet/blue accents (#6366f1 / #8b5cf6)
2. **Typography**: Inter font family, scaled typography with clamp()
3. **Spacing**: 4px base scale (4, 8, 16, 24, 32, 40, 48, 64)
4. **Color palette**: 
   - Primary: violet-500, indigo-600
   - Secondary: sky-400, blue-400
   - Accent: emerald-500, green-400 (for "verified")
   - Warning: amber-500, orange-400 (for "attention")
   - Error: red-500, rose-400 (for "failed")
   - Muted: gray-500, gray-400
   - Mode colors: A=blue, B=orange, C=aqua (carried from existing, but in dark context)
5. **Responsive**: Desktop-first (1280px+), collapsible sidebar at 768px, full-width on mobile
6. **Accessibility**: 
   - Focus-visible outlines
   - Semantic HTML
   - ARIA labels on interactive elements
   - reduce-motion support
   - Color not sole means of information (charts have patterns/text labels)
7. **Performance**: 
   - TanStack Query with stale-while-revalidate
   - React.memo on expensive charts
   - Virtual scrolling for tables if > 50 rows (current max 90, but may grow)
   - Code splitting per route (dynamic imports)

### 8.3 Filtering Architecture

Filters are managed with TanStack Query + React state:

```
useFilters() → returns {filters, setFilter, clearFilters}
  - mode: "All" | "A" | "B" | "C"
  - execution_type: "All" | "mocked" | "live"
  - task_id: string | null
  - verification_outcome: "All" | "verified" | "failed" | "unverifiable"

useBenchmarkData(filters) → TanStack Query
  - Key: ["benchmarks", filters]
  - Enabled when data not loading
  - Refetch on filter changes

All pages subscribe to the same filter state via context or shared hook.
```

### 8.4 Loading and Error States

- **Skeleton loaders** on page init (while API fetches)
- **Empty states** when no records match filters
- **Error boundaries** around API fetches and chart rendering
- **Toast notifications** for successful operations and errors
- **Retry** button on error states (refetch API)

### 8.5 Responsive Design

| Breakpoint | Layout |
|------------|--------|
| 1280px+ | Full sidebar (200px), wide content area |
| 768px-1279px | Collapsed sidebar (icon-only), content expands |
| < 768px | Bottom sheet / drawer navigation, full-width cards |

---

## 9. Two-Day Implementation Schedule

### Overview: ~18-20 hours focused development

### DAY 1 (~9-10 hours)

| Time | Task | Dependencies | Deliverable | Priority |
|------|------|-------------|-------------|----------|
| 0.5h | **Repository preparation** | None | Clean working directory, verify no existing React/Vite files, backup existing app.py | P0 |
| 1h | **Frontend initialization** | Node.js, npm/pnpm | `npm create vite@latest frontend -- --template react-ts` + Tailwind setup, shadcn/ui installation | P0 |
| 1h | **Design system** | Tailwind installed | `tailwind.config.js`, `src/styles/dark-theme.css`, Inter font import, color palette variables | P0 |
| 1h | **Layout component** | Design system | `MainLayout.tsx` with header, responsive sidebar, content area; Sidebar with navigation | P0 |
| 1h | **FastAPI foundation** | Python 3.11+ | FastAPI app with `/api/v1/health`, route structure, Pydantic schemas preliminary | P0 |
| 1h | **Data integration** | FastAPI running | Script to load CSV/JSONL → API responses (overview + benchmarks endpoints); normalize missing values as null | P0 |
| 2h | **Overview dashboard** | Data integration, layout | Overview page with KPI cards (total runs, verified success rate, mocked/live, mode distribution), latency stats, token means, verification distribution, cost summary (when available) | P0 |
| 1h | **Benchmark analytics setup** | Data integration | Basic Experiment Comparison page skeleton with filters | P1 |
| 1h | **Integration testing** | All above | Verify data flows from API → frontend, filters work, N/A rendering correct | P0 |

**Day 1 total**: ~10 hours. Primary deliverable: functional Overview + basic data integration.

### DAY 2 (~8-9 hours)

| Time | Task | Dependencies | Deliverable | Priority |
|------|------|-------------|-------------|----------|
| 1h | **Execution Explorer page** | API endpoints, layout | Searchable execution records table with run_id, mode, task_id, outcome, duration, tokens, tool clicks → detail panel | P0 |
| 1h | **Mode Comparison page** | API endpoints, layout | Page 4: Compare A/B/C with success rates, latency, tokens, escalations, cost (when available); consistent task sets | P0 |
| 1h | **Escalation Analysis page** | API endpoints, layout | Page 5: Escalation counts, rates, tool-selection vs completion, success after escalation; research integrity | P0 |
| 1h | **Performance Analysis page** | API endpoints, layout | Page 3: Latency distributions (box plots), token distributions, iterations/tool calls, per-task results | P1 |
| 1h | **UI polish** | All pages | Glassmorphism accents, subtle animations (Framer Motion), consistent spacing, dark theme refinement, focus states | P1 |
| 1h | **Error/empty state handling** | All pages | Loading skeletons, empty state messages, error boundaries with retry | P1 |
| 1h | **Final integration testing** | All pages | End-to-end: filter → data → chart → KPI; verify N/A for missing data; verify mocked/live separation | P0 |
| 1h | **Documentation** | All above | Run instructions, API docs, component props, known limitations | P2 |
| 0.5h | **Final demonstration preparation** | Everything | Screenshot walkthrough, key metrics highlighted, "what works" summary | P0 |

**Day 2 total**: ~8 hours. Primary deliverable: all core pages functional, research integrity preserved.

### P0 / P1 / P2 Classification

- **P0 (Must have, achievable in 2 days)**:
  - Frontend initialization + design system
  - Layout + sidebar navigation
  - FastAPI backend with data serving endpoints
  - Overview dashboard with KPI cards
  - Data integration (CSV→API) with proper N/A handling
  - Experiment Comparison page with filters
  - Mode Comparison page
  - Escalation Analysis page
  - Execution Explorer page
  - Research integrity: verified/failed/unverifiable distinction, N/A for missing, mocked/live separation

- **P1 (Should have, if time permits)**:
  - Performance Analysis page
  - UI polish (animations, dark theme refinement)
  - Error/empty state handling
  - Cost analysis pages (when cost data available)

- **P2 (Nice to have, likely out of scope)**:
  - Run Experiment playground (would need API endpoints for execution)
  - Architecture interactive visualization
  - Advanced filtering (per-task, repetition, cost filters)
  - Authentication (explicitly excluded)
  - PostgreSQL or new database
  - Real-time data streaming

### Biggest Technical Risks

1. **Data schema mismatch**: CSV has 28 fields, JSONL has different structure, post-11 CSV has 41 fields. The API must normalize all into a consistent response schema without losing data or inventing values.

2. **Mocked/live separation**: The existing dashboard explicitly keeps these separate; the React version must enforce this. Accidental mixing would violate research integrity.

3. **Verification category handling**: The three categories (verified/failed/unverifiable) must never be simplified to "success/failed". Special care needed in rate calculations and chart labels.

4. **Live API errors**: 30 live rows contain Groq API errors (HTTP 400 JSON validate failures). The API must surface these as `error` fields without crashing or showing misleading success rates.

5. **Cost data availability**: Only post-11 mocked data has cost fields; historical and demo data don't. The UI must clearly distinguish "cost data available" vs "N/A" states.

6. **Mode A Jev tokens**: Mode A has no Jev involvement; jev_* fields are null/empty, combined_tokens = llm_total_tokens. The UI must handle this gracefully without showing Jev where none exists.

7. **10-task diversity**: Tasks range from easy (knowledge retrieval, service status) to hard (multi-step with two tools). Visualizations must not imply all tasks are equal; per-task breakdown or task-aware filtering is needed.

---

## 10. File-by-File Implementation Roadmap

### 10.1 FastAPI Backend Files

| File | Purpose | Key Contents |
|------|---------|--------------|
| `app/api/main.py` | FastAPI application entry point | Router inclusion, CORS middleware, startup event |
| `app/api/routes/overview.py` | `GET /api/v1/overview` | Data loading, metric computation (replicate app.py helpers) |
| `app/api/routes/benchmarks.py` | `GET /api/v1/benchmarks` | Record listing with filtering (mode, execution_type, task_id, verification) |
| `app/api/routes/summary.py` | `GET /api/v1/benchmarks/summary` | Per-mode MetricSummary aggregation |
| `app/api/routes/comparisons.py` | `GET /api/v1/comparisons/modes` | Mode comparison metrics |
| `app/api/routes/executions.py` | `GET /api/v1/executions` + `{run_id}` | Execution record listing + single record detail |
| `app/api/routes/escalations.py` | `GET /api/v1/escalations/summary` | Escalation counts and rates |
| `app/api/routes/experiments.py` | `GET /api/v1/experiments` | Experiment metadata, task definitions |
| `app/api/services/data-loading.py` | Shared data loading | CSV/JSONL readers, schema normalization, missing value handling |
| `app/api/schemas/schemas.py` | Pydantic schemas | All request/response models matching API specs |
| `app/api/config/pricing.py` | Pricing config re-export | Reference pricing (same as existing config/pricing.py) |

### 10.2 React Frontend Files (new)

| File | Purpose | Key Contents |
|------|---------|--------------|
| `frontend/package.json` | Dependencies | react, react-dom, typescript, tailwindcss, shadcn-ui, recharts, @tanstack/react-query, react-router-dom, axios, lucide-react, framer-motion |
| `frontend/vite.config.ts` | Vite config | React plugin, Tailwind CSS plugin, path aliases |
| `frontend/tsconfig.json` | TypeScript config | Path aliases (@/*, /*) |
| `frontend/tailwind.config.ts` | Tailwind config | Dark mode, custom colors, typography |
| `frontend/postcss.config.js` | PostCSS config | For Tailwind |
| `src/main.tsx` | Entry point | ReactDOM.createRoot, App router |
| `src/App.tsx` | Router setup | React Router v6 with all page routes |
| `src/layout/MainLayout.tsx` | Page layout | Header, sidebar, content area |
| `src/layout/Sidebar.tsx` | Navigation | Pills for each page, active state |
| `src/components/ui/*.tsx` | shadcn/ui components | 20+ standard UI components extracted |
| `src/pages/OverviewPage.tsx` | Overview page | KPI cards, charts, data source banner |
| `src/pages/ExperimentComparisonPage.tsx` | Experiment Comparison | Filters, success rates, latency, tokens, escalations, cost |
| `src/pages/CostAnalysisPage.tsx` | Cost Analysis | Per-mode cost summary, estimated/actual, cost share |
| `src/pages/PerformanceAnalysisPage.tsx` | Performance Analysis | Latency distributions, token distributions, iterations, per-task |
| `src/pages/ExecutionExplorerPage.tsx` | Execution Explorer | Searchable table, row click → detail panel |
| `src/pages/ModeComparisonPage.tsx` | Mode Comparison | Page 4: A vs B vs C comparison |
| `src/pages/EscalationAnalysisPage.tsx` | Escalation Analysis | Page 5: Escalation breakdown, success after escalation |
| `src/pages/ArchitecturePage.tsx` | Architecture | Static architecture diagram, mode descriptions |
| `src/hooks/useBenchmarkData.tsx` | Data hook | TanStack Query: overview, benchmarks, experiments |
| `src/hooks/useFilters.tsx` | Filter hook | Filter state, TanStack Query key management |
| `src/hooks/useModeComparison.tsx` | Comparison hook | Mode comparison data fetching |
| `src/hooks/useExecutionDetail.tsx` | Detail hook | Single run detail |
| `src/types/api.ts` | API types | Response schemas matching FastAPI |
| `src/types/metrics.ts` | Metric types | Verified/failed/unverifiable, rates |
| `src/types/modes.ts` | Mode enum | A/B/C, names, colors |
| `src/types/verification.ts` | Verification types | Outcomes, checks |
| `src/utils/formatters.ts` | Formatters | N/A, percent, currency, latency |
| `src/utils/metric-calculators.ts` | Calculators | Derived metrics from existing app.py helpers |
| `src/utils/data-filtering.ts` | Filtering | Filter application to records |
| `src/constants/modeNames.ts` | Mode names | A→"LLM-only", B→"LLM + Jev", C→"Hybrid with escalation" |
| `src/constants/statusColors.ts` | Status colors | verified=green, failed=red, unverifiable=gray |
| `src/constants/pricing.ts` | Pricing reference | Groq/$0.15/M, Jev/$0.042/M (informational only) |

### 10.3 Configuration Files (new)

| File | Purpose |
|------|---------|
| `frontend/.env.example` | API base URL, pricing overrides |
| `frontend/tailwind.config.ts` | Custom colors (deep navy, violet accents), Inter font |
| `frontend/vite.config.ts` | Path aliases, plugins |
| `src/config/api.ts` | Base URL: `http://localhost:8000` |

---

## 11. Testing and Validation Strategy

### 11.1 Unit Tests (P2, if time permits)

- FastAPI route handlers with various filter combinations
- Data loading normalization (CSV→dict, missing value handling)
- Pydantic schema validation (valid and invalid inputs)
- Metric computation helpers (_safe_int, _safe_float, compute_mode_aggregates equivalents)

### 11.2 Integration Tests (P1)

- API endpoint responses match documented schemas
- Filter propagation: apply filter in API → correct data in frontend
- N/A rendering: missing values shown as "N/A", never as "0" or empty
- Mocked/live separation: filtered data never mixes execution types
- Verification category correctness: verified/failed/unverifiable counts match evaluation module

### 11.3 Manual Validation (P0, required)

For each page, validate:

1. **Data correctness**: Counts match source CSV/JSONL files
2. **Rate calculations**: Verified success rate = verified_succ / run_count (using evaluation module logic)
3. **N/A handling**: Absent fields render as "N/A", not "0"
4. **Mocked/live separation**: Filtering by execution_type correctly separates
5. **Verification categories**: Three categories always shown, never merged
6. **Cost data**: Only shown when Phase 11 fields exist
7. **Edge cases**: 
   - Empty filter results → "No records match" state
   - All Mode A → no Jev tokens displayed
   - Live rows with errors → error field shown, outcome still determinable

### 11.4 Validation Checklist

- [ ] `get_mode_success_rates()` equivalent produces correct counts
- [ ] `compute_mode_aggregates()` equivalent produces correct aggregates
- [ ] Latency stats: mean/median/min/max match source data
- [ ] Token means: only non-None values included
- [ ] Escalation counts: from CSV columns, not invented
- [ ] Cost data: only from post-11 rows, never fabricated
- [ ] Agent-reported vs verified: clearly distinguished in all tables/charts
- [ ] Verification coverage: (verified+failed)/total shown somewhere

---

## 12. Risks, Dependencies, and Mitigation

### 12.1 Technical Risks

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Data schema normalization failures | High | High | Start with post-11 mocked data (cleanest schema); build API readers that handle all three schemas gracefully; document which fields available where |
| Mocked/live data leakage | Medium | Critical | Enforce separation at API level; filter by `execution_type`; add warning banner when data from different sources is shown together |
| Verification category mishandling | Medium | Critical | Strictly follow evaluation/metrics.py and task_verifier.py logic; never auto-classify unverifiable as failed; show all three categories |
| Live API error display | Medium | Medium | Surface errors as `error` field; don't try to "fix" or infer outcomes from errors; show as N/A where not applicable |
| Cost data misinterpretation | Medium | Medium | Clearly label estimated equivalent cost ≠ actual billing; show N/A for historical rows; reference pricing.py as source |
| Performance degradation with 90 records | Low | Low | 90 records is trivial for React; use TanStack Query caching; virtual scroll only if needed beyond 200 |
| Type mismatches between API and frontend | Medium | Medium | Generate TypeScript types from Pydantic schemas; use Zod or simple type assertions; manual verification on first run |

### 12.2 Dependency Risks

| Dependency | Risk Level | Mitigation |
|------------|-----------|--------|
| Node.js / npm availability | Low | Verify environment has Node; if not, use provided venv or install |
| Python 3.11+ for FastAPI | Low | Project already has venv with Python; FastAPI should be available or installable |
| Tailwind CSS v3.x compatibility | Low | Use latest stable; follow shadcn/ui installation guide |
| React 18.x compatibility | Low | Project's Create Vite React template uses latest stable |
| shadcn/ui component library | Low | Official documentation; extract components with `npx shadcn-ui@latest` |
| Recharts library | Medium | Check v2.x API compatibility; use basic chart types first |
| TanStack Query v5.x | Medium | Verify hooks API; start simple with useQuery, add refinements later |
| Framer Motion | Low | Use for subtle animations only; avoid complex gestures |

### 12.3 Timeline Risks

| Risk | Mitigation |
|------|--------|
| Underestimating data normalization time | Allocate 30% of Day 1 to API data loading; start with simplest dataset (post-11 mocked) |
| Over-engineering the UI | Follow the P0/P1/P2 classification; stop when P0 items are done |
| Scope creep from "while we're at it" additions | Document out-of-scope items (auth, new database, real-time); explicitly decline |
| Insufficient testing time | Reserve last 2 hours of Day 2 for integration testing; manual validation checklist is mandatory |

### 12.4 Mitigation Summary

1. **Start simple**: Build API with post-11 mocked data first (30 rows, 41-field schema). Then add historical and live data support.
2. **Enforce research integrity**: Write tests/validations for verification categories and mocked/live separation before adding features.
3. **Design before code**: Spend 2-3 hours planning the UI layout and component hierarchy before writing any component code.
4. **Incremental delivery**: Get Overview page working first, then add pages incrementally. Each page should be usable on its own.
5. **Document assumptions**: Every assumption about data availability or behavior should be documented; future sessions can fill gaps.

---

## 13. Final Acceptance Criteria

The implementation will be accepted when all of the following are satisfied:

### 13.1 Functional Criteria

- [ ] FastAPI server runs on `localhost:8000` with all specified endpoints
- [ ] React frontend runs on `localhost:5173` (Vite dev server)
- [ ] Overview page displays: total runs, mocked/live counts, verified success rate, mode distribution, latency stats, token means, verification distribution, cost summary (when available)
- [ ] Experiment Comparison page has functional filters (mode, execution type, task, verification outcome)
- [ ] Mode Comparison page correctly compares A/B/C with verified success rates, latency, token consumption, escalation counts
- [ ] Escalation Analysis page shows per-mode escalation counts, tool-selection vs completion breakdown
- [ ] Execution Explorer page has searchable table with run_id, mode, task_id, outcome, and detail panel on row click
- [ ] All three verification categories (verified/failed/unverifiable) are always displayed distinctly
- [ ] Missing data renders as "N/A" never as "0" or empty string
- [ ] Mocked and live data are never mixed in comparative displays
- [ ] Cost data only shown when Phase 11 cost fields exist; historical rows show N/A

### 13.2 Integrity Criteria

- [ ] Agent-reported success rate is clearly distinguished from verified success rate in all pages
- [ ] Verification coverage (percentage of runs with determinable outcome) is shown
- [ ] No unverifiable outcome is classified as failed or success
- [ ] Cost figures labeled as "estimated equivalent cost" with reference to pricing.py
- [ ] Actual costs shown only where explicitly measured; None shown as N/A where unavailable

### 13.3 Technical Criteria

- [ ] TypeScript compilation: `npx tsc --noEmit` passes with no errors
- [ ] FastAPI: `uvicorn main:app --reload` starts server successfully
- [ ] No console errors on page load (initial fetch may have expected warnings)
- [ ] Responsive design: sidebar collapses at 768px, content reflows
- [ ] Accessibility: color contrast meets WCAG AA for dark mode, focus-visible outlines present
- [ ] Performance: page load < 2 seconds on broadband connection
- [ ] No deprecated API usage; all code follows project's coding patterns

### 13.4 Documentation Criteria

- [ ] `FRONTEND_REDESIGN_IMPLEMENTATION_PLAN.md` exists and is comprehensive
- [ ] README or INSTALL.md with exact commands to initialize and run
- [ ] API specifications documented (this plan includes them)
- [ ] Component roadmap for future expansion
- [ ] Known limitations and mitigation documented

### 13.5 Exact Commands for Initialization and Running

**Backend (FastAPI)**:

```bash
# 1. Ensure venv is active
cd "D:/Internship/Malaysia Internship/FYP/hybrid_agent_mvp"
.\venv\Scripts\activate

# 2. Install FastAPI dependencies (if not already installed)
pip install fastapi uvicorn "python-dotenv>=1.0"

# 3. Start the API server
cd "D:/Internship/Malaysia Internship/FYP/hybrid_agent_mvp"
uvicorn app.api.main:app --host 0.0.0.0 --port 8000 --reload
```

**Frontend (React)**:

```bash
# 1. Install Node dependencies
cd "D:/Internship/Malaysia Internship/FYP/hybrid_agent_mvp"
npm install

# 2. Install Tailwind and shadcn/ui
npm tailwindcss@latest npx@latest
npx shadcn-ui@latest init  # follow interactive prompts, select desired components

# 3. Start the frontend dev server
cd "D:/Internship/Malaysia Internship/FYP/hybrid_agent_mvp"
npm run dev
#   → Default: http://localhost:5173

# 4. Optional: Build for production
npm run build
```

**Both together**:

```bash
# Start both (requires concurrent terminal or use of &)
# Terminal 1: uvicorn command above
# Terminal 2: npm run dev above
```

### 14. Recommended Implementation Sequence for Subsequent Claude CLI Session

1. **Day 1, Morning**: Initialize repo, install dependencies, set up Vite + Tailwind + shadcn/ui, create design system (colors, typography, dark theme)
2. **Day 1, Afternoon**: Build FastAPI backend with data loading service; start with post-11 mocked data only; implement /api/v1/overview and /api/v1/benchmarks endpoints
3. **Day 1, End of Day**: Get Overview page working with real data from API; verify N/A rendering and mocked/live separation
4. **Day 2, Morning**: Build remaining API endpoints (summary, comparisons, executions, escalations, experiments); connect to React TanStack Query
5. **Day 2, Afternoon**: Implement all 6 core pages (Experiment Comparison, Cost Analysis, Performance Analysis, Execution Explorer, Mode Comparison, Escalation Analysis); add UI polish and error handling
6. **Day 2, End of Day**: Full integration testing; verify all acceptance criteria; document known limitations; prepare demonstration walkthrough

---

## 15. Mermaid Architecture Diagrams

### 15.1 High-Level Architecture

```mermaid
flowchart TD
    React["React Frontend\n(Vite + TS + Tailwind)\nPages: Overview, Comparison,\nCost, Performance, Explorer,\nMode Comp, Escalation, Arch"] -->|REST API calls| FastAPI["FastAPI Backend\n(read-only)\nEndpoints: /health, /overview,\n/benchmarks, /summary, /comparisons/modes,\nexecutions, /escalations/summary, /experiments"] -->|CSV/JSONL artifacts| Experiments["Experiment Artifacts\n(experiments/ directory)\nbenchmark_results.csv,\nbenchmark_results.jsonl,\ndemo_mocked/, post_phase11_mocked/"] -->|Data processing| Services["Python Data Services\n(loading, filtering, metric computation)"]
    style React fill:#1e293b, color:#fff, stroke:#64748b, stroke-width:2px
    style FastAPI fill:#3b82f6, color:#fff, stroke:#1d4ed8, stroke-width:2px
    style Experiments fill:#7f1d1d, color:#fff, stroke:#b91c1c, stroke-width:2px
    style Services fill:#059669, color:#fff, stroke:#047857, stroke-width:2px
```

### 15.2 Data Flow

```mermaid
flowchart LR
    subgraph API
        A[GET /api/v1/overview] -->|normalizes CSV/JSONL| B[Metric Aggregation]
        C[GET /api/v1/benchmarks] -->|filters + sorts| D[Record Listing]
        E[GET /api/v1/benchmarks/summary] -->|per-mode aggregates| F[MetricSummary]
        G[GET /api/v1/comparisons/modes] -->|comparative metrics| H[Mode Comparison]
    end
    subgraph Frontend
        I[useBenchmarkData hook] -->|TanStack Query cached| A & C & E & G
        J[Filter state] -->|updates query keys| I
        K[Page components] -->|reads from query| I
        L[KPI cards, tables, charts] -->|renders UI| K
    end
    style API fill:#3b82f6, color:#fff, stroke:#1d4ed8, stroke-width:2px
    style Frontend fill:#1e293b, color:#fff, stroke:#64748b, stroke-width:2px
```

### 15.3 Verification Integrity

```mermaid
flowchart TD
    subgraph Verification
        A[Agent-reported success] -->|kept separate| B[Dashboard display]
        C[Independent verification] -->|outcome: verified/failed/unverifiable| B
        D[Verification category] -->|never auto-classify| B
        E[Three categories always shown] -->|verified + failed + unverifiable| B
    end
    style Verification fill:#7f1d1d, color:#fff, stroke:#b91c1c, stroke-width:2px
```

### 15.4 Two-Day Schedule

```mermaid
gantt
    title Two-Day Implementation Schedule
    dateFormat  : HH:mm
    axisFormat  : %h:%m
    exclude weekends
    section Day 1
    Repository prep       :09:00, 0:30
    Frontend init         :09:30, 1:00
    Design system         :10:30, 1:00
    Layout + sidebar      :11:30, 1:00
    FastAPI foundation    :12:30, 1:00
    Data integration      :13:30, 1:00
    Overview dashboard    :14:30, 2:00
    Benchmark analytics   :16:30, 1:00
    Integration testing   :17:30, 1:00
    section Day 2
    Execution Explorer    :09:00, 1:00
    Mode Comparison       :10:00, 1:00
    Escalation Analysis   :11:00, 1:00
    Performance Analysis  :12:00, 1:00
    UI polish             :13:00, 1:00
    Error/empty states    :14:00, 1:00
    Final integration     :15:00, 1:00
    Documentation         :16:00, 1:00
    Demo preparation      :17:00, 0:30
```

---

## Appendix A: Complete Field Inventory from All Datasets

### A.1 experiments/benchmark_results.csv (90 rows, 28 fields)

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

*Note*: jev_* fields are empty for Mode A rows; combined_tokens = llm_total_tokens when jev_total is empty.

### A.2 experiments/benchmark_results.jsonl (90 records)

Same fields as CSV plus `verification` and `raw_execution` nested objects at the record level.

### A.3 experiments/demo_mocked/benchmark_results.csv (30 rows, 28 fields)

Same schema as A.1. Clean 10 tasks × 3 modes, no cost fields.

### A.4 experiments/post_phase11_mocked/benchmark_results.csv (30 rows, 41 fields)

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

### A.5 experiments/results.csv (3 rows, 17 fields - legacy)

```
timestamp, run_id, mode, task_id, execution_type, repetition, outcome,
agent_reported_success, iterations, tool_calls, tool_execution_failures,
llm_input_tokens, llm_output_tokens, llm_total_tokens,
jev_input_tokens, jev_output_tokens, jev_total_tokens
```

*Note*: This legacy file has different field order and fewer fields; avoid using for new dashboard.

---

## Appendix B: Pricing Reference (from config/pricing.py)

- **Groq GPT-OSS 120B**: $0.15 per 1M input tokens, $0.60 per 1M output tokens
- **Jev 1.14.0**: $0.042 per 1M input tokens, $0.00 per 1M output tokens
- **Pricing version**: 2026-11-16-v1
- **Actual vs estimated**: Estimated = reference pricing × recorded tokens; Actual = charged amount (Groq free tier = $0; Jev actual not established)

---

## Appendix C: Mode-Color Mapping (from existing app.py)

| Mode | Color (matplotlib/plotly) | Dark-theme equivalent |
|------|--------------------------|----------------------|
| A | #2a78d6 (blue) | sky-400 / blue-600 |
| B | #eb6834 (orange) | amber-500 / orange-600 |
| C | #1baf7a (aqua) | emerald-500 / green-500 |

*These colors carry forward from the existing Streamlit dashboard; adapted to Tailwind dark mode palette.*

---

*End of FRONTEND_REDESIGN_IMPLEMENTATION_PLAN.md*