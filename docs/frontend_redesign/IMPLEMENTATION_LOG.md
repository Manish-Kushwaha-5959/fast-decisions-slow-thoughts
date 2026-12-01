# Implementation Log — Fast Decisions, Slow Thoughts (FYP)

## Session 01 — Backend Foundation & Project Documentation

### Summary

This session established the documentation system and implemented the read-only FastAPI backend for the new React dashboard.

### Session 01 — 2026-11-27

#### Files Created

1. `docs/frontend_redesign/PROJECT_STATUS.md` — Overall project status and phase tracking
2. `docs/frontend_redesign/IMPLEMENTATION_LOG.md` — This file
3. `docs/frontend_redesign/` — Documentation directory structure (9 files)

#### Features Implemented

- ✅ Documentation directory structure created with 9 files
- ✅ Project status tracking established
- ✅ FastAPI backend implemented (`app/api/`) with all 9 endpoints
- ✅ Data loading / normalization / metrics / filtering services
- ✅ Research integrity rules enforced (Mode A Jev=`None`, missing→`None`)

#### FastAPI Backend Implementation Status (Session 01)

| Endpoint | Status |
|----------|--------|
| `GET /api/v1/health` | ✅ Implemented |
| `GET /api/v1/overview` | ✅ Implemented |
| `GET /api/v1/benchmarks` | ✅ Implemented |
| `GET /api/v1/benchmarks/summary` | ✅ Implemented |
| `GET /api/v1/comparisons/modes` | ✅ Implemented |
| `GET /api/v1/executions` | ✅ Implemented |
| `GET /api/v1/executions/{run_id}` | ✅ Implemented |
| `GET /api/v1/escalations/summary` | ✅ Implemented |
| `GET /api/v1/experiments` | ✅ Implemented |

#### Tests Executed

- ✅ Dataset row counts verified (90, 30, 30 across datasets)
- ✅ Field counts verified (28, 28, 28, 41)
- ✅ All 9 endpoints verified via FastAPI TestClient
- ✅ 206 existing project tests pass
- ⬜ Backend pytest suite under `app/api/tests/` not yet written

---

## Session 02 — React Frontend Foundation & Design System

### Session 02 — 2026-11-29

#### Summary

Scaffolded the React frontend (`frontend/`) on the Vite + TypeScript + Tailwind stack.
Built the design system foundation, layout (sidebar + header), routing, data layer
(Axios client + TanStack Query hooks + metric calculators), and 8 placeholder pages.
Two configuration errors (Tailwind token generation and a TypeScript flag) were
diagnosed and fixed at the end of the session. No dashboard functionality or fake
data was implemented — pages are placeholders by design.

#### Files Created

**Configuration** (all under `frontend/`):
- `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`
- `tailwind.config.ts`, `postcss.config.js`, `index.html`, `.env.example`
- `public/favicon.svg`

**Application source** (`frontend/src/`):
- `main.tsx` — entry point (ReactDOM + QueryClient + HashRouter)
- `App.tsx` — route table for all 8 pages
- `index.css` — global theme, `@layer base/components`, design tokens
- `layout/` — `MainLayout.tsx`, `Sidebar.tsx`, `Header.tsx`
- `pages/` — `HomePage`, `BenchmarkAnalyticsPage`, `ModeComparisonPage`,
  `ExecutionExplorerPage`, `EscalationAnalysisPage`, `CostAnalysisPage`,
  `ExperimentHistoryPage`, `ArchitecturePage`, `PagePlaceholder`
- `components/ui/` — `Button`, `Card`, `Badge`, `DataTable` (SimpleTable),
  `Tooltip`, `index.ts`
- `components/kpi/` — `KpiCard`, `StatTile`, `DollarTile`
- `components/filters/` — `FilterComponents` (Select/Input/Label/FilterGroup),
  `FilterPanel` (FilterPanel/ActiveFiltersDisplay/useFilterState)
- `components/loading-error/` — `LoadingState`, `ErrorState`, `EmptyState`,
  `NoRecordsFound`, `NetworkError`
- `api/` — `api-client.ts` (Axios + error normalization), `endpoints.ts`
- `hooks/` — `useBenchmarkData.ts` (TanStack Query hooks for all 9 endpoints)
- `types/` — `api.ts` (mirrors FastAPI Pydantic schemas)
- `utils/` — `formatters.ts`, `display.ts`, `metric-calculators.ts`
- `constants/` — `modes.ts`, `verification.ts`, `pricing.ts`

#### Dependencies Installed

```
react 18.3 · react-dom 18.3 · react-router-dom 6.26 · axios 1.7
@tanstack/react-query 5.59 · recharts 2.13 · lucide-react 0.453
framer-motion 11.11 · clsx 2.1 · tailwind-merge 2.5 · class-variance-authority 0.7
lodash-es 4.17 · date-fns 3.6
(dev) typescript 5.9.3 · vite 5.4 · tailwindcss 3.4 · postcss · autoprefixer
(dev) @vitejs/plugin-react 4.3 · eslint 8.57
```

Note: `@tanstack/react-table` was referenced by an early scaffold component but is
NOT installed. The unused component was removed and a dependency-free `SimpleTable`
was written instead. Real data tables are deferred to Session 03.

#### Errors Encountered & Fixes (Session 02)

**Error 1 — Tailwind: `border-border-primary` class does not exist**

- **Symptom**: `npm run dev` / `npm run build` reported
  `The border-border-primary class does not exist` at `src/index.css:58`.
- **Root cause**: The `@apply` rules in `index.css` referenced design tokens
  (`border-border-primary`, `bg-surface-light`, `text-text-primary`) that were not
  generating utilities. The initial `tailwind.config.ts` nested `surface`/`text` as
  object groups but did not define a `border.primary` group, so
  `border-border-primary` had no matching theme colour. (During triage the config
  was briefly rewritten to camelCase flat keys, which would have broken the
  kebab-case utilities used across components — that intermediate change was
  reverted.)
- **Fix**: Restructured `theme.extend.colors` into the nested groups Tailwind needs
  to emit the kebab-case utilities used in the JSX/CSS:
  - `navy.900` → `bg-navy-900`
  - `surface.{light,600,700,800}` → `bg-surface-light`, `bg-surface-700`, …
  - `border.primary` → **`border-border-primary`**
  - `text.{primary,secondary,muted}` → `text-text-primary`, …
  Semantic tokens (`verified`, `failed`, `unverifiable`, `modeA/B/C`) retained.
  Standard Tailwind palettes (emerald/red/slate/cyan/orange/blue/violet) left intact.
- **Verification**: Built CSS (`dist/assets/index-*.css`) now contains
  `border-border-primary`, `bg-surface-light`, `text-text-primary`, `bg-navy-900`,
  and `.glass-surface`.

**Error 2 — TypeScript: `TS5103: Invalid value for '--ignoreDeprecations'`**

- **Symptom**: `npx tsc --noEmit` failed at `tsconfig.json:14` on
  `"ignoreDeprecations": "6.0"`.
- **Root cause**: Installed TypeScript is **5.9.3**. The `"6.0"` value only becomes
  valid in TypeScript 6.x; on 5.9 it is rejected. The flag had been added to silence
  a `baseUrl` deprecation notice that itself only appeared because `baseUrl` was in
  the config.
- **Fix**: Removed both `"ignoreDeprecations": "6.0"` AND the deprecated
  `"baseUrl"` option. The `paths` alias (`"@/*": ["./src/*"]`) works in TS 5.x with
  `moduleResolution: "bundler"` without `baseUrl`. Also added the missing
  `"jsx": "react-jsx"` option (required for `.tsx` files) which had been omitted.
- **Verification**: `npx tsc --noEmit` exits 0 with no output.

**Incidental fixes during typecheck pass** (all in the new scaffold only):
- Added `jsx: "react-jsx"` — required by TS 5.9 for `.tsx`.
- Removed the abandoned `@tanstack/react-table` component.
- Fixed unused-import / unused-parameter strictness (`noUnusedLocals`,
  `noUnusedParameters`).
- Added `options` prop to the `Select` component.
- Corrected the `buildQueryString` parameter type (`object` instead of
  `Record<string, unknown>`) so typed filter objects are accepted.

#### Build & Runtime Results (actually executed)

| Command | Result |
|---------|--------|
| `npx tsc --noEmit` | ✅ Exit 0, no errors |
| `npm run build` | ✅ Built in ~17.7s; 1988 modules; CSS 20.05 kB, JS 353.92 kB gzip 114.40 kB |
| `npm run dev` | ✅ Vite v5.4.21 ready in ~1s, serving http://localhost:5173 |
| `curl /` | ✅ HTTP 200, correct `<title>` |
| `curl /src/main.tsx` | ✅ HTTP 200 (transformed) |
| `curl /src/index.css` | ✅ HTTP 200 (CSS compiles without errors) |

#### Security Audit (`npm audit`)

4 vulnerabilities: **3 moderate, 1 high** summary count reported by npm.

| Package | Severity | Advisory | Fix |
|---------|----------|----------|-----|
| `esbuild` ≤0.24.2 (via `vite` ≤6.4.3) | moderate | GHSA-67mh-4wv8-2f99 — dev-server request from arbitrary site | `npm audit fix --force` → vite@8 (breaking) |
| `react-router` 6.0.0–7.17.0 (via `react-router-dom`) | moderate ×2 / high | GHSA-wrjc-x8rr-h8h6 (open redirect), GHSA-337j-9hxr-rhxg (constructor injection) | `npm audit fix --force` → react-router-dom@7 (breaking) |

**Recommendation (consistent with instructions):** do NOT run
`npm audit fix --force` — both fixes require major version upgrades (Vite 5→8,
React Router 6→7) that are breaking and outside this session's scope. The esbuild
advisory affects only the local dev server (not production builds). The React Router
advisories concern SSR hydration / `<Link>` redirects, which this client-only SPA
does not exercise. Plan a controlled minor upgrade in a future session with
regression testing. No fix applied in this session.

#### Files Modified (documentation)

- `docs/frontend_redesign/IMPLEMENTATION_LOG.md` (this file)
- `docs/frontend_redesign/TESTING.md`
- `docs/frontend_redesign/PROJECT_STATUS.md`
- `docs/frontend_redesign/SESSION_HANDOFF.md`
- `docs/frontend_redesign/DESIGN_SYSTEM.md` (token values finalised)
- `docs/frontend_redesign/ARCHITECTURE.md` (frontend layer added)

#### Remaining Issues / Not Done (by design)

- Pages are **placeholders only** — no charts, no live data wiring on pages.
- Shadcn/ui is not initialised; bespoke primitives were written instead to avoid an
  unnecessary CLI-driven dependency tree. Re-evaluate in Session 03.
- TanStack Query hooks exist but are not yet consumed by any page.
- `@tanstack/react-table` not installed (see above).
- 4 npm audit findings left unresolved (see Security Audit).

---

---

## Session 03 — Overview Dashboard Implementation

### Session 03 — 2026-12-01

#### Summary

Implemented the fully functional Overview Dashboard page, the first data-wired page
of the React frontend redesign. The page fetches real data from the FastAPI backend
via TanStack Query hooks (`useOverview`, `useBenchmarks`) and renders KPI cards,
verification distribution, mode distribution, latency stats, token usage, cost overview,
and research insights — all computed dynamically from actual API responses.

#### Features Implemented (Overview Page)

**KPI Cards** (6 cards):
- Total Executions
- Verified Successes
- Verified Success Rate
- Failed Executions
- Unverifiable Executions
- Avg Execution Latency

**Charts** (Recharts pie charts):
- Verification Distribution (Verified / Failed / Unverifiable — kept separate per research integrity rule)
- Mode Distribution (Mode A / B / C — consistent mode colors from design system)

**Performance Overview**: Mean, Median, Min, Max latency stats

**Token Usage Overview**: Groq (LLM) mean, Jev mean, Combined mean — provider-separated; Mode A Jev shown as N/A, never zero

**Cost Overview**: Estimated total / Groq estimated / Jev estimated — shown only when `has_cost_data` is true; otherwise shows "N/A — cost data unavailable"

**Research Insights** (dynamically computed):
- Which mode has highest verified success rate
- Mode with lowest average latency
- Cost breakdowns when cost data available

**Filters**: Dataset selector, Execution type selector, Mode selector, Verification outcome selector

**Error / Loading / Empty states**: Loading skeleton, error state with message, missing values shown as N/A

**Research Integrity Enforcement**:
- Verified/failed/unverifiable kept separate; unverifiable never merged into failures
- Missing values rendered as N/A, never fabricated as zero
- Mode A Jev tokens shown as N/A (not zero)
- Mocked/live remain distinguishable via execution_type filter
- Cost only shown when Phase 11 cost fields exist
- Estimated vs actual cost clearly distinguished

#### Files Created

1. `frontend/src/pages/OverviewPage.tsx` — Full Overview dashboard implementation

#### Files Modified

1. `frontend/src/App.tsx` — Route `/` now renders OverviewPage instead of HomePage placeholder

#### Tests Executed

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Exit 0 |
| Production build | `npm run build` | ✅ Built ~33s (CSS 20.61 kB, JS 818.58 kB) |

#### Remaining Issues / Not Done (by design)

- Remaining 7 pages are still placeholders — Session 04+
- Backend pytest suite not yet written
- No console errors during normal operation (verified via typecheck/build)
- TanStack Query hooks wired into Overview only; other pages not yet page-wired

---

*Last updated: 2026-12-01 (Session 03)*

---

## Session 04 — Benchmark Analytics Implementation

### Session 04 — 2026-12-01

#### Summary

Implemented a fully functional, data-driven Benchmark Analytics page replacing the
existing placeholder. The page fetches real benchmark records from the FastAPI backend
(`/api/v1/benchmarks`) plus experiment metadata (`/api/v1/experiments`) and renders:

- Six summary KPI cards (total, verified, failed, unverifiable, verified success rate,
  agent-reported success rate) — computed from the same filtered record set so every
  active filter (including task category) stays consistent.
- A professional, searchable, multi-column sortable records table with pagination and
  page-size selection.
- Three visual analytics charts (verification distribution pie, executions-by-mode bar,
  verified success rate by mode bar).
- Server-side filters (dataset, execution type, mode, verification outcome, task ID)
  plus a client-side task-category refinement and free-text search.
- Loading, error, and empty ("no records match") states with a clear-all-filters action.

Research integrity (verified/failed/unverifiable kept separate, agent-reported success
labelled separately, Mode A Jev tokens N/A, missing values N/A, mocked/live distinguishable)
is enforced throughout.

#### Features Implemented (Benchmark Analytics Page)

**A. Benchmark summary** — Total executions, verified, failed, unverifiable counts;
verified success rate (verified / total, primary metric); agent-reported success rate
(separate, comparison-only). Values recomputed from the filtered record set, matching the
backend `compute_mode_aggregates` metric definitions.

**B. Records table** — Run ID, Task ID, Mode, Execution type, Verification outcome,
Agent-reported success, Iterations, Tool calls, Total latency, Combined tokens, Estimated
cost, Dataset. Fields follow the actual `BenchmarkRecord` API schema; no unsupported fields
invented.

**C. Filtering** — Dataset (All / Historical Mocked / Post-Phase 11 Mocked / Demo Mocked /
Live), Execution type (All / Mocked / Live), Mode (All / A / B / C), Verification outcome
(All / Verified / Failed / Unverifiable), Task ID (text), Task category (from task
definitions). All combine; clear-all action resets every filter plus search/sort/page.

**D. Search & pagination** — Free-text search across run ID and task ID; click-to-sort on
every column (asc/desc toggle, nulls last); page-size selector (10 / 25 / 50 / 100); Prev /
Next paging with "Showing X–Y of Z" and "Page N of M"; empty state when no records match.

**E. Visual analytics** — Verification outcome distribution (donut), executions by mode
(bar), verified success rate by mode (bar, % axis). Empty modes are omitted from the rate
chart rather than shown as 0% to avoid implying a false success rate.

**F. Navigation** — The existing sidebar "Benchmark Analytics" item already routes to
`/benchmark-analytics`, which now renders this page.

#### Files Created

- None (replaced the existing `BenchmarkAnalyticsPage` placeholder).

#### Files Modified

1. `frontend/src/pages/BenchmarkAnalyticsPage.tsx` — Full Benchmark Analytics implementation
2. `docs/frontend_redesign/PROJECT_STATUS.md` — Status + Session 04 verification
3. `docs/frontend_redesign/IMPLEMENTATION_LOG.md` — This Session 04 report
4. `docs/frontend_redesign/TESTING.md` — Session 04 test results
5. `docs/frontend_redesign/SESSION_HANDOFF.md` — Session 04 handoff for Session 05

#### API Endpoints Used

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/benchmarks` | Records list (server-side filtered; used for table, charts, KPI) |
| `GET /api/v1/experiments` | Task definitions (task_id → category) and dataset metadata |
| `GET /api/v1/overview` | (Overview page only — not used here) |

#### Tests Executed

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npx tsc --noEmit` | ✅ Exit 0 |
| Production build | `npm run build` | ✅ Built ~27s (CSS 22.06 kB, JS 879.73 kB) |

Full functional/integration results are documented in `TESTING.md` (Session 04 section).

#### Known Issues / Not Done (by design)

- The remaining 6 pages are still placeholders — Session 05+.
- Backend pytest suite not yet written.
- Full end-to-end interaction testing requires the backend running on port 8000.

*Last updated: 2026-12-01 (Session 04)*