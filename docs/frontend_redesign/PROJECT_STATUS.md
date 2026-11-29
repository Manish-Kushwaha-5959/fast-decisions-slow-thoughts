# Project Status — Fast Decisions, Slow Thoughts (FYP)

## Current Phase: Session 02 — React Frontend Foundation & Design System

**Status**: Technically Complete (foundation only)
**Last updated**: 2026-11-29

### Overall Completion

| Component | Status | Notes |
|-----------|--------|-------|
| Documentation system (`docs/frontend_redesign/`) | ✅ Complete | 9 files, updated Session 02 |
| FastAPI backend (`app/api/`) | ✅ Complete | 9 endpoints implemented & TestClient-verified |
| Data loading service | ✅ Complete | CSV/JSONL readers + normalization |
| Pydantic schemas | ✅ Complete | Response models for all endpoints |
| Backend pytest suite (`app/api/tests/`) | ⬜ Not written | Session 03 backlog |
| React frontend scaffold (`frontend/`) | ✅ Complete | Vite + TS + Tailwind foundation |
| Design system (tokens, theme, layout) | ✅ Complete | Sidebar, header, 8 routes |
| Data layer (Axios + TanStack Query) | ✅ Complete | Hooks exist; not yet page-wired |
| Page implementations | ⬜ Placeholders | All 8 routes render placeholders |
| Charts / Recharts integration | ⬜ Not started | Session 03+ |

### Session 02 Verification (actually executed)

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Exit 0 |
| Production build | `npm run build` | ✅ Built ~17.7s (CSS 20.05 kB, JS 353.92 kB) |
| Dev server | `npm run dev` | ✅ Vite 5.4.21 on :5173 |
| CSS compile | `curl /src/index.css` | ✅ HTTP 200, tokens present |
| Routes | HashRouter (8 routes) | ✅ Defined; render placeholders |

### Session 02 Errors Fixed

1. **Tailwind `border-border-primary` not found** → restructured `tailwind.config.ts`
   nested colour groups (`border.primary`, `surface.*`, `text.*`, `navy.*`).
2. **TS5103 invalid `--ignoreDeprecations`** → removed the flag and the deprecated
   `baseUrl`; added required `jsx: "react-jsx"` (installed TypeScript 5.9.3).

### Repository State

- **Branch**: main
- **New this session**: `frontend/` (scaffold), updated `docs/frontend_redesign/*`
- **Frozen/untouched**: `agents/`, `evaluation/`, `experiments/`, `app.py`, `scripts/`

### Dataset Status (Verified — unchanged from Session 01)

| Dataset | Path | Rows | Fields | Cost Fields | Execution Types |
|---------|------|------|--------|-------------|-----------------|
| Historical benchmark | `experiments/benchmark_results.csv` | 90 | 28 | No | 60 mocked + 30 live |
| Historical JSONL | `experiments/benchmark_results.jsonl` | 90 | Nested | No | 60 mocked + 30 live |
| Demo mocked | `experiments/demo_mocked/benchmark_results.csv` | 30 | 28 | No | 30 mocked |
| Post-Phase 11 mocked | `experiments/post_phase11_mocked/benchmark_results.csv` | 30 | 41 | **Yes** | 30 mocked |
| Legacy results | `experiments/results.csv` | 3 | 17 | No | Legacy (avoid) |

### Key Research Integrity Rules (Enforced)

1. ✅ Mocked and live records remain distinguishable via `execution_type` and `dataset`
2. ✅ `verified`, `failed`, `unverifiable` kept as separate outcomes
3. ✅ Unverifiable is neither success nor failure
4. ✅ Primary verified success rate = verified successes / total runs
5. ✅ Agent-reported success kept separate from independent verification
6. ✅ Missing values remain `null`/`N/A`, never fabricated as zero
7. ✅ Mode A has no Jev tokens; Jev fields are `null` not `0`
8. ✅ Groq (llm_*) and Jev (jev_*) tokens remain separate
9. ✅ Live Groq HTTP 400 errors surfaced in `error` field
10. ✅ Cost marked unavailable when the underlying record lacks sufficient information
11. ✅ Clearly distinguish estimated cost from actual cost

### Backend Verification (Session 01 — still valid)

All 9 endpoints verified via FastAPI TestClient:
`/health`, `/overview`, `/benchmarks`, `/benchmarks/summary`,
`/comparisons/modes`, `/executions`, `/executions/{run_id}`,
`/escalations/summary`, `/experiments`.

### Known Issues / Remaining Vulnerabilities

- **4 npm audit findings** (3 moderate, 1 high): `esbuild` via Vite (dev-server
  only) and `react-router` (SSR hydration / `<Link>` redirect). Fixes require
  breaking major upgrades (Vite 5→8, React Router 6→7). Deliberately deferred.
- Frontend pages are placeholders — no data wiring, no charts.
- Backend pytest suite not yet written.

### Next Actions

1. **Session 03**: Build the Overview page (KPI cards from `/overview`, verification
   distribution, latency stats, token means, escalation stats, cost aggregates).
2. Wire TanStack Query hooks (`useOverview`, `useBenchmarks`, …) into pages.
3. Then remaining pages incrementally (Benchmark Analytics, Mode Comparison,
   Execution Explorer, Escalation Analysis, Cost Analysis).
4. Optionally: write backend pytest suite; plan controlled dependency upgrades.

### Session Plan

- **Session 02** (2026-11-29): Frontend scaffold + design system — ✅ DONE
- **Session 03**: Overview page + first data wiring
- **Session 04+**: Remaining pages incrementally
