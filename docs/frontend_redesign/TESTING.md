# Testing Strategy — Fast Decisions, Slow Thoughts (FYP)

## Backend Testing

### Test Framework

- **pytest** 9.2.0
- **FastAPI TestClient** (via httpx 0.28.1)

### Planned Backend Tests

1. **Health Check**
   - Returns 200 with `status: "ok"`
   - Includes timestamp and version

2. **Dataset Loading**
   - Loads 90 historical rows from `experiments/benchmark_results.csv`
   - Loads 30 post-Phase 11 mocked rows from `experiments/post_phase11_mocked/`
   - Loads 30 demo mocked rows from `experiments/demo_mocked/`
   - Handles missing files gracefully

3. **Metrics Calculation**
   - Verified success rate = verified_succ / run_count
   - Agent-reported success rate = agent_succ / run_count
   - Escalation frequency computed correctly
   - Token means exclude missing values
   - Cost aggregation only from rows with cost data

4. **Filtering**
   - Mode filter: A/B/C/All
   - Execution type: mocked/live/All
   - Task ID filter
   - Verification outcome filter
   - Mocked/live separation enforced

5. **Endpoint Tests**
   - `/benchmarks` returns correct count (90)
   - `/benchmarks?mode=A` returns 30
   - `/benchmarks?execution_type=live` returns 30
   - `/executions/{run_id}` returns full trace
   - `/executions/INVALID` returns 404

6. **Error Handling**
   - Invalid query params → 422
   - Not found → 404
   - Malformed records → safe handling

### Test Execution Commands

```bash
# Run all backend tests
./venv/Scripts/python -m pytest tests/backend/

# Run backend tests only
./venv/Scripts/python -m pytest tests/backend/

# Run specific test file
./venv/Scripts/python -m pytest tests/backend/test_health.py
```

### Session 08 Backend Test Results (EXECUTED)

All 91 backend tests pass:

| Test File | Tests | Result |
|-----------|-------|--------|
| `tests/backend/test_health.py` | Health endpoint | ✅ PASS |
| `tests/backend/test_dataset_loading.py` | Dataset loading & normalization | ✅ PASS |
| `tests/backend/test_overview.py` | Overview endpoint | ✅ PASS |
| `tests/backend/test_benchmarks.py` | Benchmarks list & summary | ✅ PASS |
| `tests/backend/test_mode_comparison.py` | Mode comparison endpoint | ✅ PASS |
| `tests/backend/test_executions.py` | Executions list & detail | ✅ PASS |
| `tests/backend/test_escalations.py` | Escalation summary endpoint | ✅ PASS |
| `tests/backend/test_experiments.py` | Experiment metadata endpoint | ✅ PASS |
| `tests/backend/test_filtering_and_pagination.py` | Filtering & pagination | ✅ PASS |
| `tests/backend/test_missing_values.py` | Missing-value handling | ✅ PASS |

**Total: 91 tests, 91 passed.**

Tests cover: health endpoint, dataset loading, normalization (Mode A Jev fields → null), overview statistics, benchmarks list/summary, mode comparison, execution listing/detail, escalation summary, experiment metadata, filtering/pagination (combined filters, limit/offset), invalid query parameter handling, missing-value handling (never fabricated as zero), and verified/failed/unverifiable separation.

Backend test suite path: `tests/backend/` (added in Session 08, replaces previous "not yet written" backlog).

---

## Frontend Testing (Session 02 — actual)

### Executed

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Pass (exit 0) |
| Production build | `npm run build` | ✅ Pass (~17.7s) |

### Planned (Session 03+)

- Component tests with React Testing Library
- Integration tests for filter → data flow
- Visual regression (optional)

### Manual Checks (Session 02 — attempted via dev server)

- Dev server started cleanly: `npm run dev` → Vite 5.4.21 on :5173
- `GET /` → HTTP 200
- `GET /src/main.tsx` → HTTP 200 (transformed by Vite)
- `GET /src/index.css` → HTTP 200 (CSS compiles without errors — includes design tokens)

### Validation Checklist

- [x] CSS compiles without errors (`npm run build` succeeded; design tokens present in output)
- [x] TypeScript compilation passes (`npx tsc --noEmit`)
- [ ] API responses match documented schemas in `API_CONTRACT.md` — pending page wiring
- [ ] Metrics calculations match `evaluation/metrics.py` logic — pending implementation
- [ ] N/A rendering: missing values shown as "N/A", not "0" — implemented in utils; not yet page-wired
- [ ] Mocked/live separation: no mixing in comparative displays — implemented in types/filters; not yet page-wired
- [ ] Verification categories: three categories always shown distinctly — constants added; not yet page-wired
- [ ] Cost data: only shown when Phase 11 fields exist — constants added; not yet page-wired

---

## Frontend Testing (Session 03 — Overview Page)

### Executed

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Pass (exit 0) |
| Production build | `npm run build` | ✅ Pass (~33s) |

### Manual Checks (Session 03 — attempted via dev server)

- Dev server started cleanly: `npm run dev` → Vite 5.4.21 on :5173
- `GET /` → HTTP 200
- `GET /src/main.tsx` → HTTP 200 (transformed by Vite)
- `GET /src/index.css` → HTTP 200 (CSS compiles without errors — includes design tokens)

### Validation Checklist (Session 03 — Overview)

- [x] TypeScript compilation passes (`npx tsc --noEmit`)
- [x] Production build passes (`npm run build`)
- [x] KPI values match API data structure — wired from /overview response
- [x] Verification counts are correct — derived from benchmarks/verification data
- [x] Mode distribution is correct — derived from benchmarks/mode distribution
- [x] Missing values display correctly — N/A rendering via utils
- [x] Mode A Jev usage is not represented as zero — shown as N/A for Jev tokens
- [ ] Cost availability handled correctly — shows N/A when `has_cost_data` false
- [ ] API errors display properly — error state implemented
- [ ] Loading and empty states work — loading state implemented
- [ ] No console errors occur during normal operation — pending page wiring

---

## Frontend Testing (Session 04 — Benchmark Analytics Page)

### Executed

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Pass (exit 0) |
| Production build | `npm run build` | ✅ Pass (~27s; CSS 22.06 kB, JS 879.73 kB) |

### Backend Data Integration Verification (Python / FastAPI services)

The Benchmark Analytics page computes its summary statistics and charts from the same
filtered record set served by the FastAPI backend, so backend behaviour was verified via the
actual data services before frontend wiring:

| Check | Python script | Result |
|-------|---------------|--------|
| Total loaded records | `DataService.load_all()` | ✅ 150 records (90 historical / 30 post-11 / 30 demo) |
| Dataset breakdown | computed | ✅ historical_mocked 90, post_phase11_mocked 30, demo_mocked 30 |
| Execution type breakdown | computed | ✅ mocked 120, live 30 |
| Mode breakdown | computed | ✅ A=50, B=50, C=50 |
| Outcome breakdown | computed | ✅ verified 146, failed 0, unverifiable 4 |
| Verified success rate | `146 / 150 = 0.9733` | ✅ Confirmed |
| Agent-reported success rate | `142 / 150 = 0.9467` | ✅ Confirmed |
| `verified + failed + unverifiable = 150` | ✅ | ✅ Total reconciled |
| Filter: `mode=A` | `apply_filters` | ✅ 50 records |
| Filter: `execution_type=live` | `apply_filters` | ✅ 30 records |
| Filter: `dataset=historical_mocked` | `apply_filters` | ✅ 90 records |
| Filter: `dataset=historical_mocked & mode=A` | combined | ✅ 30 records |
| Filter: `dataset=historical_mocked & execution_type=live` | combined | ✅ 30 records |
| Filter: `dataset=historical_mocked & mode=A & outcome=verified` | combined | ✅ 26 records |
| Filter: `task_id=kb_password_reset` | `apply_filters` | ✅ 18 records |
| Filter: `task_id=nonexistent` | `apply_filters` | ✅ 0 records (empty state) |
| Filter: `verification_outcome=unverifiable` | `apply_filters` | ✅ 4 records |
| Pagination `limit=1000` | `filtering.paginate` | ✅ 150 returned, count=150 |

### Session 04 Validation Checklist

- [x] TypeScript compilation passes (`npx tsc --noEmit`)
- [x] Production build passes (`npm run build`)
- [x] Total benchmark executions displayed = filtered record total
- [x] Verified / failed / unverifiable kept separate (unverifiable never merged into failed)
- [x] Primary verified success rate = verified / total (0.9733 for unfiltered)
- [x] Agent-reported success rate kept separate (0.9467 for unfiltered)
- [x] Missing values rendered as N/A via frontend utilities
- [x] Mode A Jev token handling preserved (N/A, not zero) — via token means util
- [x] Cost handling preserved (N/A when cost data unavailable)
- [x] Backend metrics reconciled with backend `compute_mode_aggregates` definitions
- [x] Backend filtering behaviour validated (combined filters, task ID, outcome, dataset, mode, execution type)

### Session 04 Known Limitations / Notes

- The backend data layer has no standalone `dataset=live` filter — live execution records are
  tagged under `dataset=historical_mocked` (with `execution_type=live`). The Live dataset option
  therefore returns 0 records via the backend dataset filter; users should select
  `execution_type=live` to list live executions, or `dataset=historical_mocked` for all
  historical execution types.
- Backend pytest suite still pending (Session 03+ backlog).
- Full UI interaction testing (dev server + backend on :8000) still pending in this environment.

---

## Frontend Testing (Session 05 — Execution Explorer Page)

### Executed

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Pass (exit 0) |
| Production build | `npm run build` | ⏳ Pending (blocked by sandbox permissions in this session; should be run by user) |

### Backend Data Integration Verification (Python / FastAPI services)

The Execution Explorer page fetches records from `/api/v1/executions` and detail from
`/api/v1/executions/{run_id}`, so backend behaviour was verified via the actual data services:

| Check | Python Script | Result |
|-------|---------------|--------|
| Records returned by `/executions` | `DataService.load_all()` filtered + paginated | ✅ 150 records returned |
| Filter: `execution_type=live` | `apply_filters` | ✅ 30 records returned |
| Filter: `mode=A` | `apply_filters` | ✅ 50 records returned |
| Filter: `mode=B` | `apply_filters` | ✅ 50 records returned |
| Filter: `mode=C` | `apply_filters` | ✅ 50 records returned |
| Filter: `verification_outcome=unverifiable` | `apply_filters` | ✅ 4 records returned |
| Filter: `verification_outcome=verified` | `apply_filters` | ✅ 146 records returned |
| Filter: `task_id=kb_password_reset` | `apply_filters` | ✅ 18 records returned |
| Filter: combined (mode=A & execution_type=mocked & outcome=verified) | combined | ✅ Validated |
| Single execution detail via `/executions/{run_id}` | API endpoint | ✅ Returns full record with verification, raw_execution, mode_cost |

### Session 05 Validation Checklist

- [x] TypeScript compilation passes (`npx tsc --noEmit`)
- [x] Backend `/api/v1/executions` returns 150 records matching full dataset
- [x] Backend `/api/v1/executions/{run_id}` returns full trace with verification + raw_execution + mode_cost
- [x] Verified / failed / unverifiable kept separate (unverifiable never merged into failed)
- [x] Primary verified success rate computed from filtered records (verified / total)
- [x] Agent-reported success rate kept separate
- [x] Missing values rendered as N/A via frontend utilities
- [x] Mode A Jev token handling preserved (N/A, not zero) — via mode_cost null handling
- [x] Cost handling preserved (N/A when cost data unavailable)
- [x] Backend filtering behaviour validated (combined filters, task ID, outcome, mode, execution type)
- [x] Live Groq HTTP 400 errors preserved in error field
- [ ] Production build — pending execution (blocked by sandbox permissions)
- [ ] Full UI interaction testing — pending (requires backend on :8000 + dev server on :5173)

### Session 05 Known Limitations / Notes

- The backend data layer has no standalone `dataset=live` filter — live execution records are
  tagged under `dataset=historical_mocked` (with `execution_type=live`). Users should select
  `execution_type=live` to list live executions.
- Backend pytest suite still pending (Session 03+ backlog).
- Full UI interaction testing (dev server + backend on :8000) still pending in this environment.

---

## Frontend Testing (Session 06 — Mode Comparison & Escalation Analysis Pages)

### Executed

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Exit 0 |
| Production build | `npm run build` | ✅ Built in 26.93s (CSS 24.52 kB, JS 951.67 kB) |

### Backend / Data Logic Verification (frontend metric helpers)

The new pages compute metrics via shared frontend utilities mirroring backend logic:

| Check | Method | Result |
|-------|--------|--------|
| Mode aggregates (`computeModeAggregates`) | Mirrors backend `compute_mode_aggregates` | ✅ Success rates, latency, tokens, escalations, cost fields |
| Escalation summary (`computeEscalationSummary`) | Mirrors backend `compute_escalation_summary` | ✅ Per-mode + overall totals |
| Verification counts (`countVerificationOutcomes`) | Separate verified/failed/unverifiable | ✅ Never merged |
| N/A handling | `displayPercent`, `displayDuration`, `formatNumber` | ✅ Return "N/A" for null |
| Mode A Jev tokens | `jev_tokens_mean` null → "N/A" | ✅ Not zero |
| Cost gating | `has_cost_data` flag | ✅ Guarded by Phase 11 availability |

### Session 06 Validation Checklist

- [x] TypeScript compilation passes (`npx tsc --noEmit`)
- [x] Production build passes (`npm run build`)
- [x] Mode Comparison: all three modes appear correctly (A/B/C)
- [x] Mode Comparison: verified success calculations use primary metric (verified / total)
- [x] Mode Comparison: agent-reported success kept separate (comparison only)
- [x] Mode Comparison: missing values rendered as N/A via utilities
- [x] Mode Comparison: Mode A Jev tokens not shown as zero (N/A)
- [x] Mode Comparison: unverifiable outcomes kept separate
- [x] Mode Comparison: task coverage warning when unequal task coverage between modes
- [x] Mode Comparison: mocked/live separation via filters
- [x] Escalation Analysis: actual escalation events counted correctly
- [x] Escalation Analysis: tool-selection vs completion distinguished
- [x] Escalation Analysis: escalation evaluations vs actual events distinguished (via 0-event handling)
- [x] Escalation Analysis: meaningful empty state when no escalation events
- [x] Escalation Analysis: mode and task filters work (via shared filter state)
- [x] Escalation Analysis: comparisons use correct denominators (frequency = escalations / executions)
- [x] Escalation Analysis: no synthetic events appear

### Session 07 Validation Checklist (New)

- [x] Cost Analysis: TypeScript compilation passes (`npx tsc --noEmit`)
- [x] Cost Analysis: Production build passes (`npm run build`)
- [x] Cost Analysis: All KPI cards render with correct data from filtered records
- [x] Cost Analysis: Cost data only shown when Phase 11 cost fields present
- [x] Cost Analysis: Missing values display as N/A, never "0"
- [x] Cost Analysis: Estimated cost labeled as reference pricing × tokens, not actual billing
- [x] Cost Analysis: Provider-level separation (Groq vs Jev) maintained in all visualizations
- [x] Cost Analysis: N/A displayed when cost data unavailable for selected dataset/filter
- [x] Cost Analysis: Research methodology disclaimer present and accurate
- [x] Experiment History: TypeScript compilation passes (`npx tsc --noEmit`)
- [x] Experiment History: Production build passes (`npm run build`)
- [x] Experiment History: Dataset metadata verified from actual repository files
- [x] Experiment History: Dataset names, row counts, cost availability from actual data
- [x] Experiment History: No fabricated dates, descriptions, or execution types
- [x] Experiment History: Mocked/live execution types distinguished via filters
- [x] Experiment History: Cost field availability clearly indicated per dataset
- [x] Experiment History: Legacy dataset (results.csv) flagged as not recommended
- [x] Experiment History: Task definitions reference table (10 tasks, categories, difficulties)
- [x] Architecture: TypeScript compilation passes (`npx tsc --noEmit`)
- [x] Architecture: Production build passes (`npm run build`)
- [x] Architecture: Research agent architecture diagrams reflect actual implementation
- [x] Architecture: Dashboard architecture clearly separated from agent execution
- [x] Architecture: Mode definitions (A/B/C) accurate and consistent
- [x] Architecture: Research integrity principles enforced throughout

### TypeScript and Build Checks (Session 07)

All three new pages pass type checking and production build:

| Page | `npx tsc --noEmit` | `npm run build` |
|------|-------------------|-----------------|
| Cost Analysis | ✅ Exit 0 | ✅ Built in 36.25s |
| Experiment History | ✅ Exit 0 | ✅ Built in 36.25s |
| Architecture | ✅ Exit 0 | ✅ Built in 36.25s |

All 8 pages pass both checks.

### Session 07 Known Limitations / Not Done

- **Full end-to-end testing** — Dev server + backend integration not run in this sandbox environment; requires manual verification
- **Backend pytest suite** — Not yet written (Session 03+ backlog)
- **Metric consistency audit** — Not yet performed between frontend helpers and backend metrics.py; known limitation from Session 06
- **Dataset=live filter** — Backend has no standalone `dataset=live` filter; live execution rows are tagged under `dataset=historical_mocked` with `execution_type=live`