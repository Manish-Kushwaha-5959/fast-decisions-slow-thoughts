# Day 1 — Implementation Plan (Safeguarded Mode A, minimal diff)

Status: **plan only — nothing implemented in Phase 1.** Goal: give Mode A the same *shared external
safeguards* as B/C while keeping exactly three modes, Jev-specific mechanisms exclusive to B/C, and
all historical data untouched. Companion: `DAY1_CODEBASE_AUDIT.md`.

Design principle: extract-and-share, do not duplicate. Where B/C logic is already correct, move it to a
shared helper and call it from both paths with **no behaviour change for B/C**.

## P0 — Required for a fair comparison

### P0-1. Shared task specification for Mode A
- **Files:** new `agents/specification.py` (extract `HybridAgent._validate_task_specification`,
  hybrid_agent.py:177–300, verbatim incl. ticket regex); `agents/hybrid_agent.py` imports it
  (behaviour unchanged); `agents/baseline_agent.py` gains a planning step.
- **Existing:** A has no plan/spec; prompt lists all tools.
- **Proposed:** A calls the same planner prompt (`build_hybrid_planning_prompt`, prompts.py:99) and
  validator; `allowed_tools`/`required_tools` then constrain A's loop exactly as B/C's constrain Jev.
  Planning tokens counted in A's LLM totals (same accounting path via `extract_run_metrics`).
- **Why:** allowed-tool filtering and the evidence gate are meaningless without a spec; the planner is
  a *shared* safeguard component, not a Jev mechanism. Cost note: A gains one planning call — record it;
  this is the honest price of the safeguard, identical in kind to B/C.
- **Side effects:** planning failure path needed (`planning_error`, mirror hybrid_agent.py:367–375);
  mocked baseline scripts in `run_benchmark.py` (`_baseline_responses`) need a leading plan response.
- **Tests:** spec-valid A run; invalid spec ⇒ `planning_error`, zero tool calls; B/C regression suite unchanged.

### P0-2. Pre-execution allowed-tool + ticket-authorisation check in A
- **Files:** `agents/baseline_agent.py` `run()` between action parse and `registry.execute` (currently ~line 274);
  helper from P0-1's module (`assert_tool_authorised(tool, spec, task)` wrapping the ticket regex).
- **Proposed:** if `tool_name ∉ allowed_tools` or tool is `create_support_ticket` without explicit user
  request ⇒ do **not** execute; terminate with `termination_reason="unauthorized_tool_selection"`,
  `success=False` (mirrors control_loop.py:571–580). Tool call is **not** appended (mirrors B/C).
- **Why:** deterministic, shared, pre-execution — the exact B/C semantics.
- **Decision point for human:** terminate (B/C parity, recommended) vs feed-back-and-retry (A's current
  invalid-action style). Recommendation: terminate — retry/feedback would let A spend budget to recover
  from violations B/C cannot commit.
- **Tests:** unauthorised tool never reaches registry (assert ticket store empty / tool not in history);
  explicit ticket request still allowed; forbidden-tool benchmark tasks stay verified-clean.

### P0-3. Evidence-based completion gate in A
- **Files:** new shared `agents/evidence.py` (extract `ControlLoop._has_valid_evidence` +
  `_get_fulfilled_required_tools`, control_loop.py:132–201); `control_loop.py` imports it (no behaviour
  change); `baseline_agent.py` applies it. **Do not** touch `evaluation/task_verifier.py`'s independent
  copy (audit §3 — verifier independence is a feature).
- **Existing:** A `final` + non-empty ⇒ success (baseline_agent.py:235).
- **Proposed:** on `final`, accept only if every `required_tools` entry has valid evidence in history
  (empty `required_tools` ⇒ gate vacuous, identical rule to control_loop.py:216). Otherwise
  `success=False`, `termination_reason="required_tools_not_fulfilled"` (mirror control_loop.py:474).
- **Why:** same stopping rule as B/C; removes inflated `agent_reported_success`.
- **Side effects:** `test_agents.py:107` expectation (success after unknown-tool error) flips — update
  deliberately; that test encodes the defect.
- **Tests:** final-before-evidence rejected; final-after-valid-evidence accepted; empty-required task accepted.

### P0-4. Repeated-call guard in A
- **Files:** share `ControlLoop._call_signature` (control_loop.py:120) via `agents/evidence.py` or a small
  `agents/guards.py`; `baseline_agent.py` constructor gains `max_identical_calls: int = 2`.
- **Proposed:** count identical (tool,args) signatures; when count would exceed 2, stop *before*
  execution with `termination_reason="repeated_tool_call"` (mirror control_loop.py:684–698).
- **Tests:** 3rd identical call never executes; differing args unlimited (within budget).

### P0-5. Iteration-budget semantics alignment
- **Files:** `agents/baseline_agent.py` `run()` loop (line 184) and `run_benchmark.py` mocked runners.
- **Existing:** A budget counts LLM decisions incl. `final`/retries; B/C budget counts tool calls,
  plus one extra Jev completion evaluation.
- **Proposed (minimal):** budget counts **tool executions** in all modes. A loops until
  `len(tool_calls) == max_iterations` *and* a `final` decision has been obtained: i.e. allow one
  finalisation decision after the last permitted tool call. Invalid-action retries do not consume the
  tool budget but are capped at `max_iterations` retries to prevent infinite loops (record count).
- **Why:** `max_iterations=5` must mean the same thing in every row of every future campaign.
- **Decision point:** exact retry cap (suggest `max_iterations`); keep counters in `AgentRunResult`
  (`invalid_action_retries`) for transparency.
- **Tests:** 5-tool task can finish with `final`; invalid actions don't burn tool budget; hard stop exists.

## P0 — Experiment integrity (before any new campaign)

### P0-6. Campaign isolation + implementation stamping
- **Files:** `evaluation/logger.py` (`CSV_FIELDS`/`log()` additive fields), `scripts/run_benchmark.py`
  (pass-through), `scripts/run_live_validation.py`.
- **Proposed:** add `implementation_version` (e.g. `"safeguarded_v2"`) and `safeguard_config`
  (max_iterations semantics, thresholds, `escalate_before_completion`) to each record. New campaigns
  write **only** to a new directory, e.g. `experiments/safeguarded_v2_mocked/` via existing `--output`.
  Mode labels stay `A|B|C`. Historical files are never appended to or rewritten.
- **Why:** old-A vs new-A distinguishable forever; satisfies “no silent relabelling”.
- **Tests:** logger round-trip with new fields; existing datasets load unchanged.

### P0-7. Logger CSV header guard
- **Files:** `evaluation/logger.py` `_append_csv` (lines 81–101).
- **Proposed:** if file exists and its header ≠ `CSV_FIELDS`, raise instead of appending misaligned rows.
  (One-line-class change; prevents recurrence of the canonical-CSV corruption in audit §5.)
- **Tests:** appending to a wrong-header CSV raises; normal append unchanged.

## P1 — Small correctness fixes (same diff window, separately commit-able)

### P1-1. Mode C escalation-cost double-count
- **File:** `evaluation/economic_metrics.py` `_calculate_escalation_cost` (lines 304–320): return `0.0`
  (real escalation tokens already recorded by `ControlLoop._record_escalation_usage`).
- **Effect:** Mode C estimated costs drop slightly; **historical rows unchanged** (recompute only in new campaigns).
- **Tests:** `test_logging_economic.py` escalation-cost expectations updated with rationale comment.

### P1-2. Runner config honesty
- **Files:** `scripts/run_benchmark.py`: pass `self.max_iterations` into `_run_mode_a_mocked` /
  `_run_modes_bc_mocked` (lines 269–292); thread `escalate_before_completion` through
  `BenchmarkRunner` + CLI flag, and stamp it via P0-6. Mocked Mode A script gains the plan response (P0-1).
- **Tests:** `--max-iterations 2` mocked run actually stops at 2 in all modes.

### P1-3. `escalation_frequency` overwrite (cosmetic)
- **File:** `evaluation/metrics.py` lines 407–426: remove the second assignment or rename fields
  (`escalation_per_run` vs `escalation_per_iteration`). Only if touching metrics anyway.

## Test plan (summary)

New `tests/test_baseline_safeguards.py`: P0-1 spec paths (valid/invalid/planning-error), P0-2 unauthorised
tool + ticket gate (allowed and blocked), P0-3 evidence gate (accept/reject/vacuous), P0-4 repeated-call
stop-before-3rd, P0-5 budget semantics (5 tools + final; retry cap). Updated `tests/test_agents.py`
success-after-error case. Regression: full mocked suite (`test_hybrid_agent`, `test_escalation`,
`test_phase7`, backend) must pass with **zero B/C behaviour changes** — extraction refactors (P0-1/P0-3)
are proven by the existing suites passing unmodified except where noted. No live runs in Day 1–2.

## Explicitly excluded

- No Mode A+ / no new mode; no threshold changes (Jev 0.70, escalation 0.60/[0.50,0.70) untouched).
- No Jev-mechanism changes; no verifier changes; no `data/tasks.json` changes; no frontend changes.
- No writes to any existing `experiments/` file; no backfilling/relabeling historical rows.
- No prompt redesign beyond reusing the existing planning prompt for A.

## Risks

- Planner nondeterminism now also gates Mode A (required_tools strictness varies run-to-run) — inherent,
  same as B/C; mitigated by logging `task_specification` in raw execution (A must add the field to
  `AgentRunResult.to_dict()`).
- Extraction refactor could subtly change B/C behaviour — mitigate by verbatim moves + full-suite pass.
- P0-5 retry cap is a new bound: choose, document, test (decision point above).
- Pre-existing uncommitted canonical-CSV appends (audit header) must be human-dispositioned before
  committing Day-1 code, to avoid entangling the diff.
