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

*Last updated: 2026-11-27*