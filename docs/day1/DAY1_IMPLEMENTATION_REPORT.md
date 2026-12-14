# Day 1 — Implementation Report (Phase 2)

Status: implemented and tested (mocked only; no live calls). Decisions where the audit plan
left a choice were resolved per its recommendations: terminate on unauthorised tool (B/C parity),
invalid-action retry cap defaults to `max_iterations`, Mode A planning failure mirrors B/C
`planning_error`. The pre-existing uncommitted canonical experiment rows were **not** dispositioned
(human action still required — see Test Report).

## Summary of changes

Mode A now goes through the same deterministic external safeguards as Modes B and C, while its
internal control (LLM tool selection / arguments / completion proposals, no Jev anywhere) is
unchanged in kind. B/C behaviour was preserved by verbatim extraction: existing B/C suites pass
unmodified (except two mocked-script expectations in `test_phase7.py` that encode Mode A's new
planning call).

## Files modified / created

| File | Change |
|---|---|
| `agents/specification.py` | **New.** Verbatim extraction of `HybridAgent._validate_task_specification` + `ticket_explicitly_requested()` + `assert_tool_authorised()` (allowed-tool + ticket gate). |
| `agents/evidence.py` | **New.** Verbatim extraction of `ControlLoop._call_signature/_has_valid_evidence/_get_fulfilled_required_tools/_required_tools_fulfilled`. |
| `agents/hybrid_agent.py` | `_validate_task_specification` now delegates to `agents.specification` (signature kept for compatibility). No behaviour change. |
| `agents/control_loop.py` | Four static helpers now delegate to `agents.evidence` (signatures kept). No behaviour change. |
| `agents/baseline_agent.py` | Safeguarded Mode A (details below). Constructor gains `max_identical_calls=2`, `max_invalid_action_retries=None` (defaults to `max_iterations`). `AgentRunResult` gains `plan`, `task_specification`, `invalid_action_retries` (all defaulted; included in `to_dict()`). |
| `agents/prompts.py` | `build_baseline_system_prompt(..., task_specification=None)`: advertises only allowed tools + specification section when supplied. Backward-compatible default. |
| `evaluation/logger.py` | `CSV_FIELDS` gains `implementation_version`, `safeguard_config`; `IMPLEMENTATION_VERSION="safeguarded_v2"`; `_append_csv` header guard (raises on schema mismatch instead of corrupting); `log()`/`log_live_run()` accept the two new fields. |
| `evaluation/economic_metrics.py` | `_calculate_escalation_cost` returns `0.0` — escalation tokens are already in recorded LLM totals; the synthetic add-on double-counted Mode C. `add_escalation()` API kept. |
| `scripts/run_benchmark.py` | Mocked Mode A script prepends plan response; mocked runners honour `max_iterations`; `BenchmarkRunner(escalate_before_completion, implementation_version)` threaded to live+mocked paths; `_safeguard_config(mode)` JSON stamped per record; CLI `--escalate-before-completion`. |
| `scripts/run_live_validation.py` | Stamps `implementation_version` + `safeguard_config` (incl. the escalate flag) on live records. |
| `tests/test_agents.py` | Scripts prepend planning responses; defect-encoding expectations updated (unauthorised tool, budget semantics, invalid JSON after planning). |
| `tests/test_phase7.py` | Two expectations updated for Mode A's planning call (script shape; 45 not 30 fake tokens). |
| `tests/test_baseline_safeguards.py` | **New.** 21 tests (below). |
| `docs/ARCHITECTURE.md` | §2 table + §3.1 updated for safeguarded Mode A and new modules. |

Untouched by design: `evaluation/task_verifier.py` (independent evidence copy preserved),
all thresholds (Jev completion/loop 0.70, escalation 0.60 / [0.50, 0.70)), `data/tasks.json`,
frontend/dashboard code, `evaluation/metrics.py` (P1-3 cosmetic fix skipped — unnecessary churn).

## Previous → new behaviour (Mode A)

| Aspect | Before | Now |
|---|---|---|
| Planning/spec | none; prompt lists all tools | shared planner + `validate_task_specification`; failure ⇒ `planning_error`, zero tools |
| Tool authorisation | any registered tool runs; unknown tool errors mid-loop | pre-execution `assert_tool_authorised` (allowed list + explicit ticket request); violation ⇒ `unauthorized_tool_selection`, never executed |
| Completion | `final` + non-empty ⇒ success (even after tool errors) | accepted only if every `required_tools` entry has valid evidence; else `required_tools_not_fulfilled`, `success=False` |
| Repeated calls | prompt advice only | deterministic `max_identical_calls=2`; 3rd identical (tool+args) stopped before execution ⇒ `repeated_tool_call` |
| Iteration budget | 5 LLM decisions incl. `final`/retries | 5 **tool executions** + one finalisation decision; invalid actions don't consume tool budget but are capped (`invalid_action_limit_reached`); hard decision bound guarantees termination |
| Result record | no plan/spec | `plan`, `task_specification`, `invalid_action_retries` recorded |

## How safeguards now operate across modes

- **Specification validation / allowed-tools / ticket gate:** one implementation in
  `agents/specification.py`, called by `HybridAgent` (B/C) and `BaselineAgent` (A) at planning time;
  A additionally re-checks authorisation per call (`assert_tool_authorised`), B/C check Jev's pick
  pre-execution in `ControlLoop`.
- **Evidence gate:** one implementation in `agents/evidence.py`; B/C gate Jev/Groq-confirmed
  completion, A gates its `final` action. Empty `required_tools` ⇒ vacuous in all modes.
- **Repeated-call guard:** shared signature counting, `max_identical_calls=2`, stop-before-execution.
- **Iteration limit:** tool-call budget `max_iterations` (default 5) in all modes; B/C's extra Jev
  completion evaluation and A's finalisation decision are the analogous end-of-budget completion
  opportunities. Metric `iterations` still counts A decisions vs B/C Jev evaluations (architectural).
- **Independent verification:** unchanged, shared post-hoc in both runners for all modes.

## What remains exclusive

- **Jev (B/C only):** tool selection, progress score, loop probability, completion probability.
  Mode A never constructs a Jev client (asserted in tests).
- **Escalation (C only):** `EscalationAgent` advisory reviews; Jev/controller retains final authority
  (unchanged code paths; `enable_escalation=False` ⇒ `escalation_agent is None`, tested).

## Experiment versioning

Mode labels remain `A|B|C`. Every record written by the safeguarded runners now carries
`implementation_version="safeguarded_v2"` and a `safeguard_config` JSON stamp (mode, tool budget,
`max_identical_calls`, `escalate_before_completion`, shared-safeguard list). Historical records have
no such fields and remain identifiable as `original_v1`-era (`LEGACY_IMPLEMENTATION_VERSION`).
New campaigns must use a new `--output` directory (e.g. `experiments/safeguarded_v2_mocked/`); the
logger header guard refuses to append current-schema rows to legacy files. No historical file was
modified by this implementation (see Test Report for the one line-ending caveat).

## Known remaining differences (honest list)

- A still decides completion itself (gated); B/C completion is Jev probability (gated). By design.
- Planner nondeterminism sets `required_tools` for A now too — inherent, and recorded per run.
- A gains one planning LLM call per run (cost recorded; mocked smoke: A 480 vs B/C 744 combined tokens/10 tasks).
- "Experimentally fair" is **not** claimed: mocked equivalence of plumbing is verified; behaviour on
  live tasks and effect sizes require Day 2+ campaigns.
