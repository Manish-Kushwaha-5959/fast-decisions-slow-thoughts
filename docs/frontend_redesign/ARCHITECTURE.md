# Architecture — Fast Decisions, Slow Thoughts (FYP)

## Session 01: Backend Foundation & Project Documentation

### Current Architecture (Implemented)

```
┌────────────────────────────────────────────────────────────────────┐
│  FastAPI Backend (read-only)                                          │
│  uvicorn on port 8000                                                 │
│                                                                     │
│  Endpoints:                                                         │
│    /health         → status check                                    │
│    /overview       → KPI stats (total_runs, mocked/live, rates)      │
│    /benchmarks     → filtered record listing                         │
│    /benchmarks/summary → per-mode aggregates                         │
│    /comparisons/modes → mode comparison metrics                      │
│    /executions     → filtered execution listing                      │
│    /executions/{id}→ single execution detail + verification          │
│    /escalations/summary → escalation breakdown                       │
│    /experiments    → datasets, tasks, modes                          │
│                                                                     │
│  Data Flow:                                                           │
│    React Frontend (Vite + TS + Tailwind) → HTTP/JSON → FastAPI →     │
│    CSV/JSONL Artifacts (experiments/)                                │
│                                                                     │
│  Key Modules:                                                         │
│    app/api/main.py          — FastAPI app + 9 routes                 │
│    app/api/services/        — data loading, normalization, metrics    │
│    app/api/schemas/         — Pydantic response models                │
│    app/api/loading/         — CSV/JSONL readers                      │
│    docs/frontend_redesign/  — documentation                         │
│                                                                     │
├─────────────────────────────────────────────────────────────────────┤
│  Streamlit Dashboard (app.py) — FROZEN, fallback only               │
│  - 1787 lines, 7 pages                                               │
│  - Direct CSV/JSONL access                                          │
│  - NOT to be modified                                                │
└─────────────────────────────────────────────────────────────────────┘
```

### Design Principles (Enforced)

1. **Read-Only Backend**: No agent execution, no DB, no auth, no streaming
2. **Research Integrity**:
   - Mode A Jev tokens always `None` (never `0`)
   - Missing values → `null`/`N/A`, never fabricated as zero
   - Verified/failed/unverifiable kept separate
   - Agent-reported success ≠ independent verification
   - Estimated cost ≠ actual billing
   - Mocked and live NEVER mixed in comparative displays
3. **Clean Separation**: data loading → normalization → metrics → schemas → routes
4. **Type Safety**: Pydantic response models for all endpoints
5. **No Unnecessary Complexity**: No Redis, no cloud, no real-time, no Docker

### Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| fastapi | 0.162.5 | Web framework |
| uvicorn | 0.54.0 | ASGI server |
| pydantic | 2.14.3 | Data validation |
| pandas | 2.3.3 | CSV/JSONL processing |
| starlette | 1.7.0 | ASGI framework |
| httpx | 0.28.1 | Test client |
| pytest | 9.2.0 | Testing |

### Verified Dataset State

| Dataset | Rows | Cost Fields | Execution Types |
|---------|------|-------------|-----------------|
| Historical Mocked | 60 | No | mocked + live (some live rows) |
| Post-Phase 11 Mocked | 30 | Yes | mocked only |
| Demo Mocked | 30 | No | mocked only |
| Live | 30 | Yes | live only |

### Research Integrity Rules Enforced

- ✅ Mode A has no Jev token usage → Jev fields always `None`
- ✅ Missing values remain `null`, never fabricated as zero
- ✅ Three verification outcomes always shown distinctly
- ✅ Agent-reported success kept separate from verified outcome
- ✅ Cost data only shown when Phase 11 fields exist
- ✅ Mocked/live separation enforced via `execution_type` filter

### Data Flow

```
React Frontend ──HTTP/JSON──► FastAPI ──► CSV/JSONL Artifacts
```

1. React sends HTTP request with query params to FastAPI
2. FastAPI validates params via Pydantic models
3. Route calls data_service.load_records() with filters
4. Data service loads CSV/JSONL, normalizes via normalize_record()
5. Metrics computed: success rates, latency, tokens, cost
6. Result wrapped in Pydantic response model
7. FastAPI serializes to JSON
8. TanStack Query caches and renders

### API Versioning

- Current version: `v1`
- All endpoints prefixed with `/api/v1/`
- Breaking changes will increment major version

---

*Implemented and verified in Session 01 (2026-11-27)*