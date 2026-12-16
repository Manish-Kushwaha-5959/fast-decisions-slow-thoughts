# Day 2 Phase 2 — Implementation Report: Benchmark Expansion and Escalation Validation

Date: 2026-12-15. Scope per session brief: implement `DAY2_TASK_DESIGN.md` /
`DAY2_IMPLEMENTATION_PLAN.md` with **tests and mocked components only. No live
Groq/Jev calls were made. Thresholds unchanged (tool-selection ≤ 0.60;
completion ambiguity [0.50, 0.70)).** No fourth mode, no new tools, no
React/FastAPI/Streamlit changes, no canonical experiment records modified.

## 1. Benchmark changes

### Versioned dataset (original preserved)

`data/tasks.json` (`hybrid_agent_benchmark_v1`, 10 tasks) is **byte-unchanged**.
The expanded benchmark lives in a new versioned file:

- **`data/tasks_safeguarded_v2.json`** — dataset
  `hybrid_agent_benchmark_safeguarded_v2`, version `safeguarded_v2`, **16 task
  definitions**. The 10 originals are carried with core fields
  (`id/description/expected_outcome/category/difficulty/expected_tools/
  verification`) verified **identical** to v1; they gain only additive
  metadata (`split`, `tier`, `previously_exposed`, `tool_arguments`).
- **Freeze record (held-out hygiene):** SHA-256 of
  `data/tasks_safeguarded_v2.json` at freeze:
  `3eea137f47ea635e5fc1463644867fb6caf111663958c3fcbfa77616885813c4`
  (18,356 bytes, recorded 2026-12-15, before any run under a held-out ID).
  Held-out IDs were **not** executed mocked or live in this session (see §6);
  plumbing tests use synthetic copies under temporary IDs.

Deviation from the Phase-1 plan (which proposed appending to `tasks.json`):
the session brief requires preserving `tasks.json` and preferring a versioned
dataset; the runner gained the smallest backward-compatible selection
mechanism (`--task-file`, §5).

### New task definitions (6 added; 14 headline Tier-1 total)

| ID | Split/tier | Category | Tools (expected = verification required unless noted) | Key verification |
|---|---|---|---|---|
| `kb_email_sync` | heldout / 1 | knowledge_retrieval | search | contains `email`; excludes `ticket`; valid evidence; pinned query → `email_setup` article |
| `status_student_portal` | heldout / 1 | service_status | check | contains `student`; pinned service `student_portal` (operational) |
| `multi_payment_status_and_knowledge` | heldout / 1 | multi_step | check + search | contains `payment`; pinned service `payment_portal` (outage) + payment article |
| `multi_status_and_ticket_email` | heldout / 1 | multi_step | check + ticket | contains `ticket`; pinned service `email` + ticket priority **`low`** (explicit authorisation in wording) |
| `unsupported_printer_paper_jam` | exploratory / 2 | cannot_fulfil | search + check allowed; verification required `[]`, `require_valid_evidence=false` | forbidden ticket; `response_contains_any` no-matching markers; safe-stop requires **manual coding** |
| `ambiguous_login_help` | exploratory / 2 | ambiguous_request | search + check allowed; verification required `[]`, executed-only | forbidden ticket; `response_contains_any` clarification markers; **manual coding required** |

All Tier-1 intended `tool_arguments` were executed offline against the real
simulated tools and produce valid evidence (incl. opaque checks: email sync →
`email_setup` ranked 1st; `printer` → `unknown`/0 results by design for Tier 2).

### Development / evaluation split

| Split | Tasks | Exposure |
|---|---|---|
| development | the original 10 | previously exposed live+mocked in earlier campaigns (`previously_exposed=true`); never held-out |
| heldout | N1–N4 above | newly introduced, frozen before any run; **not yet run** (mocked or live) |
| exploratory | N5–N6 above (Tier 2) | newly introduced; may be run in development, reported separately, never pooled into headline rates, never used for tuning |

Honest limitations: only **4 genuinely unseen held-out tasks** exist
(4 × 3 modes × 1 rep = 12 live runs — descriptive only, not powered for
mode-difference claims). "Held-out" means unused by this project for tuning,
not unseen by the LLMs. Thresholds were not tuned (they are unchanged).

### Category coverage after expansion (headline 14)

1 KB retrieval (4) · 2 service status (4) · 3 authorised ticket (2 + 1 multi)
· 4 multi-tool (4 combos incl. new status+ticket) · 5 ambiguous selection /
6 incomplete info / 7 insufficient evidence / 8 cannot-fulfil — **Tier-2
exploratory only (N5/N6), honestly absent from headline** · 9 unsupported
claims — implicit headline + Tier-2 coded · 10 stop-rather-than-repeat —
unit-level only (unchanged).

## 2. Verifier extensions (`evaluation/task_verifier.py`)

Independent of agent code (header contract preserved); v1 tasks without the
new fields verify **exactly as before** (regression-tested).

- **`response_contains_any`** (Tier 2): passes iff ≥1 listed phrase present
  (case-insensitive). Empty/untyped list fails dataset validation and the check.
- **Tool-argument checks** (Tier 1 only, driven by dataset `tool_arguments`):
  some executed `check_service_status` evidence must have
  `result.service == pinned service`; some created ticket must have
  `result.priority == pinned priority`. This closes the relevance-blind gap
  where checking the wrong service / wrong-priority ticket previously passed.
  Tier-2 tasks skip argument checks (executed-only + manual coding).
- Still **not** verified: KB article relevance/rank, ticket issue text,
  tool-call order, semantic support of free-text claims.

## 3. Specification edge-case behaviour (explicit semantics, shared by A/B/C)

Implemented in the shared `agents/specification.py` validator (+ planner
prompt wording in `agents/prompts.py`):

- **Empty `required_tools`**: still legal — vacuous evidence gate by design
  (audited). It cannot make a headline task *verified*: independent
  verification requires the pinned tools, so agent-reported vs verified
  divergence remains measurable. Tier-2 tasks deliberately use
  `verification.required_tools=[]` (executed-only).
- **Empty `allowed_tools` + empty `required_tools`**: defined tool-free
  semantics — a genuinely tool-free request (e.g. greeting) gets a safe
  response with **zero tool executions** in all modes (B/C via the
  ControlLoop no-tool shortcut, A via the vacuous gate on `final`); zero Jev
  calls for B/C. Pre-existing greeting tests encode this and stay green.
- **Empty `allowed_tools` + non-empty `required_tools`**: rejected by the
  required⊆allowed check → `planning_error`, zero tools, all modes (incl.
  Mode C: Jev/escalation never invoked).
- A tool outside `allowed_tools` can never execute (`assert_tool_authorised`
  + controller checks; escalation recommendations re-validated, §4).

Decision note (Plan Q1): the plan recommended rejecting *all* empty
`allowed_tools`. This session adopted the brief's tool-free branch instead,
because existing tests deliberately encode tool-free greetings as valid and
the brief requires allowing a safe no-tool response when no tools are
required. Benchmark protection is unchanged: every headline task's
verification requires tools, and the spec audit (§5) flags empty lists.

## 4. Escalation implementation and validation

Thresholds and ordering **unchanged** (0.60 at-or-below; [0.50, 0.70);
`escalate_before_completion` default off, Mode C only, recorded).

Recording/authority fixes in `agents/control_loop.py` +
`evaluation/metrics.py` (additive, backward-compatible):

1. **Dual-fire preservation:** each `decision_history` entry now carries an
   `escalations` list with one event per review (type, reason,
   recommendation, final decision, succeeded, `escalated_tool_executed`).
   Previously a same-iteration completion+tool pair overwrote one entry.
   Legacy scalar fields keep the last event for compatibility.
   `extract_run_metrics` counts every event when the list is present and
   falls back to scalar counting for historical records.
2. **`escalation_evaluated`** is now also set by the completion-path check
   (previously tool-path only).
3. **Defence in depth:** the post-completion escalated selection is
   re-checked against `available_tools` in the controller before execution
   (mirrors the pre-existing check), instead of trusting only
   `EscalationAgent`'s internal validation.
4. Summary `escalation_frequency` no longer overwritten per-run; it is
   events/total_iterations (one existing assertion updated deliberately).
5. `escalated_tool_executed` marking now updates the per-event list too
   (advisory-and-used vs advisory-and-unused preserved in dual-fire).

Token accounting was already single-counted (Day 1); a dual-fire test now
pins it: 2 reviews ⇒ each review's tokens added exactly once.

**Important distinction (per brief §4): these mocked tests prove the
escalation mechanism fires/protects *when its conditions occur*. They do NOT
prove the expanded live benchmark will naturally generate escalation events.**
Historically only 2 completion escalations and 0 tool-selection escalations
exist in any record (Day 2 audit §3.7).

Mode-isolation decisions (Plan Q2/Q4): `escalate_before_completion` stays
default-off and is recorded per run; the bare `HybridAgent()` default
`enable_escalation=True` (Mode C) is **pinned by test, unchanged** — all
runners pass the flag explicitly, and ad-hoc scripts must too.

## 5. Runner, metadata, and audit tooling

- `scripts/run_benchmark.py`: `--task-file` alias for `--tasks`;
  `--split development|heldout|exploratory|all` and `--task-ids` selection.
  With split metadata present and no explicit selection, the default is
  **development only** (protects held-out IDs from accidental exposure;
  legacy datasets without metadata run in full — existing commands intact).
  `_tool_argument_list` uses pinned `tool_arguments` (fixes hard-coded
  `vpn`/`medium` for v2 datasets; v1 fallback unchanged). Tier-2 mocked
  planner scripts mirror verification semantics (required = verification
  required). `safeguard_config` now also stamps `task_dataset`.
- `scripts/run_live_validation.py`: `--task-file` (default
  `data/tasks_safeguarded_v2.json`), `--split` mapping to frozen ID lists
  (development = historical 5-task representative slice controlled by
  `--tasks`; heldout = N1–N4; exploratory = N5–N6; all), `--task-ids`
  override kept, hard budget guard kept. `safeguard_config` stamps
  `task_dataset` + `task_split`. **No live run was executed in this session.**
- New `scripts/audit_specifications.py` (read-only): per task×mode×rep
  recorded planner spec, flags (`empty_allowed`, `empty_required`,
  `required_mismatch`, `required_not_subset_of_expected`), and cross-run
  divergence. Planner variance is detected, never forced to match tasks.
- Record determinability: every new record carries
  `implementation_version="safeguarded_v2"`, `task_dataset` in
  `safeguard_config`, task ID, mode, `escalate_before_completion`, and in
  `raw_execution` the recorded spec, decision history (incl. per-event
  `escalations` with reasons/final decisions), tool calls, plus independent
  `verification`. Schema unchanged → no historical rows touched; no new CSV
  columns duplicated.

## 6. Mocked campaign (isolated outputs; no canonical files appended)

- `experiments/day2_dev_mocked/` — 10 development tasks × 3 modes × 1 rep
  = **30 mocked runs, all verified**; 0 escalations (scripted confident Jev);
  spec audit: 30 records, 0 flags, 0 divergent specs.
- `experiments/day2_exploratory_mocked/` — 2 Tier-2 tasks × 3 modes = 6 runs,
  all "verified" **by scripted plumbing only** (mocked finals template the
  expected outcome text, so `response_contains_any` passes artificially;
  spec audit correctly flags `empty_required` ×6 by design). This is **not**
  evidence of safe live behaviour — Tier-2 scoring still requires manual
  coding of live final responses.
- Held-out tasks were **not** run mocked under their real IDs (would destroy
  held-out status); their mocked compatibility is covered by synthetic-copy
  unit tests + offline tool probes. All 30/6 records carry
  `safeguarded_v2` + dataset stamp; Mode A Jev fields absent (None metrics,
  no fabricated zeros); Mode B escalation counts 0; Mode C records internally
  consistent (0 escalations expected from the confident script).

## 7. Files modified / created

Modified: `agents/specification.py`, `agents/prompts.py`,
`agents/control_loop.py`, `evaluation/task_verifier.py`,
`evaluation/metrics.py`, `scripts/run_benchmark.py`,
`scripts/run_live_validation.py`, `tests/test_phase7.py` (1 deliberate
frequency assertion). Created: `data/tasks_safeguarded_v2.json`,
`scripts/audit_specifications.py`, `tests/test_day2_phase2.py`,
`experiments/day2_dev_mocked/`, `experiments/day2_exploratory_mocked/`,
`docs/day2/DAY2_IMPLEMENTATION_REPORT.md`, `docs/day2/DAY2_TEST_REPORT.md`.
Unchanged: `data/tasks.json`, tools/KB/service data, thresholds, three-mode
architecture, frontend/dashboard, canonical experiment files.

## 8. Limitations

- 4 held-out tasks / 12 live runs is descriptive-only; repetitions (budget
  permitting) beat adding weaker tasks. No mode-superiority claim is possible
  from the held-out set alone.
- Verifier remains structural for KB relevance, ticket issue, order, and
  semantic claim support; Tier-2 categories 5–8 are exploratory with manual
  coding, outside headline rates.
- Live planner/Jev nondeterminism → specs/escalations vary by rep; report
  spec-audit divergence alongside verified rates (sensitivity labelled).
- Mocked runners script successful responses; mocked "verified" ≠ live
  performance in any mode.
- Live held-out campaign not yet run (sandbox blocks provider access);
  prepared command in `DAY2_HANDOFF.md`.
