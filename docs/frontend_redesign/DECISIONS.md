# Decisions — Fast Decisions, Slow Thoughts (FYP)

## Session 01 Decisions

### 1. Documentation System

**Decision**: Create `docs/frontend_redesign/` directory with 9 files (PROJECT_STATUS.md, IMPLEMENTATION_LOG.md, ARCHITECTURE.md, DATA_DICTIONARY.md, API_CONTRACT.md, DESIGN_SYSTEM.md, DECISIONS.md, TESTING.md, SESSION_HANDOFF.md)

**Reasoning**: These files serve as the permanent source of continuity between Claude sessions, per the session plan. They document what was completed, what remains, and exact next steps.

### 2. Backend Module Location

**Decision**: `app/api/` as the FastAPI backend module (separate from `app.py` Streamlit)

**Reasoning**: Keeps the new read-only backend cleanly separated from the frozen Streamlit dashboard. The old app.py continues to work as a fallback.

### 3. Primary Dataset

**Decision**: Start with `experiments/post_phase11_mocked/benchmark_results.csv` (30 rows, 41 fields, cost-annotated)

**Reasoning**: This is the cleanest dataset — all mocked, consistent schema, full cost fields. Design the backend to support other datasets (historical mocked, demo mocked, live rows) without mixing them.

### 4. Data Loading

**Decision**: Use Pandas for CSV/JSONL reading with UTF-8 encoding

**Reasoning**: Pandas is already available (2.3.3) and handles missing/null values well. UTF-8 encoding required because JSONL files contain non-ASCII characters.

### 5. Read-Only Backend

**Decision**: No database, no authentication, no real-time streaming, no Docker

**Reasoning**: Per session plan constraints — "Avoid unnecessary complexity. Do not introduce a database, Redis, authentication, Docker orchestration, cloud deployment or real-time streaming."

### 6. Missing Value Handling

**Decision**: Missing values remain `null`/`None`, never fabricated as zero

**Reasoning**: Research integrity rule — missing values must remain null/N/A, never become zero. Mode A Jev tokens are null, not 0.

---

## Session 07 Decisions

### 1. Cost Analysis Implementation Approach

**Decision**: Cost Analysis page computes metrics from existing backend data (via `/api/v1/benchmarks` with filter parameters and shared frontend metric helpers mirroring backend logic), rather than adding new backend endpoints.

**Reasoning**: No backend changes were needed; the existing endpoints already expose per-record cost fields (from Phase 11 datasets). New pages should prefer existing endpoints to minimize backend modifications.

### 2. Cost Integrity Enforcement

**Decision**: The Cost Analysis page strictly separates estimated vs actual cost, labels estimated cost as "reference pricing × tokens (economic estimate, not billing)", and displays N/A (never $0) for records without cost fields.

**Reasoning**: Cost figures must not be presented as actual provider invoices; missing cost data must not be fabricated as zero.

### 3. Experiment History Data Source

**Decision**: Experiment History page uses verified metadata from the `/api/v1/experiments` endpoint and actual repository file structure (no fabricated data).

**Reasoning**: Dataset names, row counts, field counts, execution types, and descriptions must be derived from actual files. No invented dates, descriptions, or counts.

### 4. Architecture Page Scope

**Decision**: Architecture page implements a static, accurate representation of the actual research agent architecture (three modes with escalation logic) and the dashboard application architecture (React + FastAPI data flow).

**Reasoning**: Decorative diagrams could imply non-existent flows. A static, accurate page is more trustworthy for research integrity.

### 5. Bundle Optimization

**Decision**: Route-level code splitting was NOT implemented in Session 07; bundle is ~1,017 kB (gzipped ~284 kB).

**Reasoning**: The session priority was research correctness and reliable application behavior over arbitrary bundle-size targets. Route-level code splitting can be added in a future session if needed.

---

*Last updated: 2026-12-03*