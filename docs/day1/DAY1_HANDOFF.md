# Day 1 — Handoff to Next Session

## What was inspected (actually read)
Core execution path: `agents/baseline_agent.py`, `agents/hybrid_agent.py`, `agents/control_loop.py`,
`agents/escalation_agent.py`, `agents/prompts.py`; `tools/registry.py` + all three tool modules;
`evaluation/task_verifier.py`, `metrics.py`, `economic_metrics.py`, `logger.py`;
`scripts/run_benchmark.py`, `run_live_validation.py`, `run_baseline.py`; `models/llm_client.py`,
`models/jev_client.py`; `config/settings.py`; `data/tasks.json`; test files inventoried and
safeguard-related tests grepped (`test_agents.py` read in full). Experiment directories counted
read-only. Spot-checked only: `app.py` / `app/api/config/paths.py` dataset loading.
**Not inspected:** `config/pricing.py` internals, `app_v2.py`, `app_v3.py`, React frontend internals,
`docs/` narratives (treated untrusted). No live calls; no source/data modifications.

## Key findings
1. Mode A (`BaselineAgent`) has **none** of: specification validation, allowed-tool filtering,
   ticket-authorisation gate, evidence-based completion gate, repeated-call guard. Prompt text only.
2. Modes B/C share all of those via `HybridAgent` + `ControlLoop`; Mode C adds advisory escalation
   (Jev keeps authority). Independent post-hoc verification **is** shared by all modes.
3. `max_iterations=5` means different things: LLM decisions incl. `final` (A) vs tool calls + extra
   Jev evaluation (B/C).
4. Canonical `experiments/benchmark_results.csv` is schema-corrupted (28-col header, 41-col rows
   appended). JSONL fine. Logger lacks a header guard — do not append to canonical files again.
5. No implementation-version field exists in any record; new campaigns need directory isolation
   (`experiments/safeguarded_v2_mocked/`) + stamped `implementation_version`/`safeguard_config`.
6. Mode C estimated cost double-counts escalation tokens (synthetic add-on top of recorded usage).
7. `escalate_before_completion` reachable only via `run_live_validation.py`; unrecorded in data.
8. Working tree at audit start already had uncommitted canonical-CSV/JSONL appends and untracked
   `app_v3.py` — human must disposition before committing Day-1 work.

## Decisions to preserve
- Exactly three modes A/B/C. No A+. Mode label in data stays `A|B|C`; version carried by separate fields/dir.
- Jev-specific mechanisms (tool selection, progress, loop probability, completion probability) stay B/C-only.
- Escalation stays C-only and advisory; thresholds (0.60, [0.50,0.70), Jev 0.70) unchanged in Day 1.
- Verifier stays independent — do **not** refactor it onto agent evidence helpers.
- Historical experiment files are append-never/rewrite-never; new data only in new directories.
- Safeguarded-A design: same planner prompt + validator, terminate-on-unauthorised (B/C parity),
  evidence gate identical to `ControlLoop`, repeated-call `max_identical_calls=2`, tool-call budget.

## Recommended implementation order (next session)
1. Human disposition of pre-existing uncommitted experiment appends (commit/stash/discard — their call).
2. P0-7 logger header guard + P0-6 stamping/fields (small, protects everything after).
3. Extract `agents/specification.py` + `agents/evidence.py` verbatim; B/C suites green, unmodified.
4. Mode A: planning step (P0-1) → authorised-tool/ticket check (P0-2) → evidence gate (P0-3) →
   repeated-call guard (P0-4) → budget semantics (P0-5), with `tests/test_baseline_safeguards.py` per item.
5. P1 fixes: escalation-cost double-count, runner max-iterations/escalate flag threading.
6. Mocked safeguarded campaign into `experiments/safeguarded_v2_mocked/` only; compare verified outcomes.

## Important file paths
`agents/baseline_agent.py` · `agents/hybrid_agent.py:177` · `agents/control_loop.py:120,133,246,684` ·
`agents/escalation_agent.py:123,137` · `evaluation/logger.py:81,115` · `evaluation/task_verifier.py:287` ·
`evaluation/economic_metrics.py:304` · `scripts/run_benchmark.py:269,295,329` · `docs/day1/` (this audit).

## Unresolved questions (need human decision)
1. P0-2: terminate on unauthorised tool (recommended, B/C parity) or feedback-and-retry?
2. P0-5: invalid-action retry cap value (suggest `max_iterations`) and counter exposure in results?
3. Planning-failure UX for A: mirror B/C `planning_error` termination exactly?
4. Disposition of pre-existing uncommitted canonical experiment rows + untracked `app_v3.py`?
5. Should the future safeguarded campaign be mocked-only for Day 2, or budgeted live (sandbox blocks
   live calls here — user must run/grant permission)?

## Next session should NOT
Modify thresholds, touch historical experiment files, add a fourth mode, edit frontend, or claim live
results. Implementation follows `DAY1_IMPLEMENTATION_PLAN.md` P0 order; stop and report if B/C suites
show behaviour change from the extraction refactors.

---

# Phase 2 update (implementation complete, same day)

## Implementation status: DONE (mocked-verified; live untested)

Decisions adopted (plan recommendations): terminate on unauthorised tool; invalid-action retry cap
defaults to `max_iterations`; Mode A planning failure mirrors B/C `planning_error`.

## Completed changes (exact files)

- **New:** `agents/specification.py` (shared validator + ticket gate + `assert_tool_authorised`),
  `agents/evidence.py` (shared evidence/signature helpers), `tests/test_baseline_safeguards.py` (21 tests),
  `docs/day1/DAY1_IMPLEMENTATION_REPORT.md`, `docs/day1/DAY1_TEST_REPORT.md`.
- **Modified:** `agents/baseline_agent.py` (safeguarded Mode A: planning, authorisation, evidence gate,
  repeated-call guard, tool-call budget; result gains plan/spec/retry count),
  `agents/hybrid_agent.py` + `agents/control_loop.py` (delegate to shared modules, behaviour unchanged),
  `agents/prompts.py` (baseline prompt advertises allowed tools + spec when supplied),
  `evaluation/logger.py` (`implementation_version="safeguarded_v2"` + `safeguard_config` fields,
  CSV header guard), `evaluation/economic_metrics.py` (no escalation-cost double count),
  `scripts/run_benchmark.py` (mocked A plan script, budget/flag threading, stamping, CLI flag),
  `scripts/run_live_validation.py` (stamping), `tests/test_agents.py`, `tests/test_phase7.py` (2 expectations),
  `docs/ARCHITECTURE.md` (§2/§3.1).

## Test status

Core suite **227 passed / 0 failed**. Full suite 291 passed / 27 failed — all 27 in `tests/backend/`,
proven (stash-to-HEAD proof) to be caused by the pre-existing uncommitted +30 canonical rows vs
hard-coded count expectations, not by these changes. Mocked smoke campaign (temp dir): 30/30 verified,
all records stamped `safeguarded_v2`. Historical data content-preserved (one disclosed CRLF
line-ending normalization on the canonical CSV during the stash proof; git diff unchanged).

## Remaining issues

1. Human must disposition pre-existing uncommitted canonical rows (+34 CSV/+30 JSONL) and untracked
   `app_v3.py`; backend count tests stay red until then (or expectations updated after committing data).
2. Canonical CSV is schema-mixed; header guard now blocks appends — always use new `--output` dirs.
3. Live behaviour of safeguarded Mode A unverified (blocked here; no live calls made).

## Recommended Day 2 starting point

1. Human disposition above; get `pytest tests/` fully green.
2. Mocked safeguarded campaign into `experiments/safeguarded_v2_mocked/` (new dir) and inspect
   per-mode verified/agent-reported divergence + planner spec audit (empty required_tools live?).
3. Only then consider a budgeted live campaign (`scripts/run_live_validation.py --yes --output <new dir>`)
   run by the user / in a permitted environment; compare against `original_v1` historical rows by
   `implementation_version`, never merged silently.

## Commands to continue

```bash
./venv/Scripts/python.exe -m pytest tests/test_agents.py tests/test_baseline_safeguards.py tests/test_hybrid_agent.py tests/test_escalation.py tests/test_phase7.py tests/test_tools.py tests/test_economic_metrics.py tests/test_logging_economic.py -q
./venv/Scripts/python.exe scripts/run_benchmark.py --mode all --output experiments/safeguarded_v2_mocked
./venv/Scripts/python.exe scripts/run_benchmark.py --mode all --escalate-before-completion --output experiments/safeguarded_v2_mocked_esc
```
