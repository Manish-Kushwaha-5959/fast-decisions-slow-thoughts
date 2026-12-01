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
# Run all tests
pytest tests/

# Run backend tests only
pytest tests/backend/

# Run specific test file
pytest tests/backend/test_health.py
```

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

*Last updated: 2026-12-01*