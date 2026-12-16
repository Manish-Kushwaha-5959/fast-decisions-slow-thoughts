# Day 2 — Handoff (Phase 1 audit complete; implementation NOT started)

## Key findings (details in `DAY2_BENCHMARK_AUDIT.md`)

1. **Benchmark:** 10 existing tasks, all mechanically live-eligible, all previously used live **and**
   mocked (canonical: mocked 6/task… i.e. 2 reps × 3 modes; live 15 runs for the 5 default tasks,
   3 runs for the other 5; plus demo/post_phase11/session2 mocked and session3/session5 live campaigns,
   all disjoint run_ids). Coverage: KB/status/ticket/multi present; ambiguous selection, incomplete
   info, insufficient evidence, cannot-fulfil **missing**; unsupported-claims and stop-rather-than-repeat
   only implicit/unit-level. `email_setup` article and `wifi`/`email`/`student_portal` services unused.
2. **Verifier limits:** structural evidence only (KB relevance-blind, service/ticket arguments unchecked,
   order-blind, conjunctive substrings only). `unknown` service / 0-result KB ⇒ invalid evidence, so
   safe-stop tasks need `require_valid_evidence=false` + extensions + manual coding.
3. **Escalation:** thresholds intact (≤0.60; [0.50,0.70)). Default ordering means the tool-selection
   path is unreachable whenever completion ≥0.70 (breaks first) — `escalate_before_completion` fixes
   reachability and is now supported **and recorded** (`safeguard_config`) by both runners for Mode C
   only. Mode B cannot escalate via runners (`escalation_agent is None`), but bare `HybridAgent()`
   defaults to Mode C. Jev keeps final authority; token **cost** counted exactly once (Day 1 fix),
   but dual-fire same-iteration events overwrite one `decision_history` entry (typed counts wrong).
   History: **2 completion escalations, 0 tool-selection escalations** in all scanned records.
   Never claim a task will trigger escalation.
4. **Spec edge cases:** empty `required_tools` = vacuous gate in all modes (by design; planner prompt
   permits it; no benchmark task is legitimately tool-free). Empty `allowed_tools` still accepted by
   `validate_task_specification` → B/C instant success (`no_tool_execution_required`, zero tools);
   A reaches zero-tool success only via vacuous-required `final`. **Untested, not resolved.**
   Planner specs recorded per run; 0 empty lists historically; 1 observed cross-run divergence
   (`kb_payment_failure` Mode C). Detect via post-hoc spec audit — do not force specs to match tasks.
5. **Landmines:** `tests/test_phase7.py:354` caps tasks at 12; mocked runner hard-codes service `vpn`
   + ticket priority `medium`; no `safeguarded_v2` campaign records exist yet.

## Decisions made in this audit (proposals, pending human approval in Implementation Plan §5)

- Add **6 definitions**: Tier-1 held-out candidates `kb_email_sync`, `status_student_portal`,
  `multi_payment_status_and_knowledge`, `multi_status_and_ticket_email`; Tier-2 exploratory
  `unsupported_printer_paper_jam`, `ambiguous_login_help`. Headline live set becomes **14** (10 dev + 4 held-out).
- Split: development = existing 10 (+ Tier-2 exploratory, separately reported); held-out = the 4 Tier-1
  new tasks **only if frozen before any run under their real IDs** — otherwise there is no held-out set
  and that must be stated honestly. 4 tasks/12 runs is descriptive-only.
- Recommended (not yet applied): reject empty `allowed_tools`; verifier `response_contains_any` +
  argument checks; runner `--split` filters + `tool_arguments`; escalation dual-fire recording fix.

## Unresolved questions (need human decision before implementation)

Q1 empty-`allowed_tools` policy · Q2 `escalate_before_completion` as recorded campaign arm or fixed off ·
Q3 Tier-2 manual coding acceptable? · Q4 `HybridAgent(enable_escalation=True)` default ·
Q5 keep brittle legacy `response_excludes:["ticket"]` · Q6 held-out live budget/repetitions ·
Q7 (Day 1 carry-over) disposition of uncommitted canonical rows + untracked `app_v3.py`.
Full text: `DAY2_IMPLEMENTATION_PLAN.md` §5.

## Exact files to inspect during implementation

`data/tasks.json` · `evaluation/task_verifier.py` (validation `:123`, checks `:402`) ·
`scripts/run_benchmark.py` (`_tool_argument_list:162`, `_plan_response:210`, `_safeguard_config:352`, CLI `:808`) ·
`scripts/run_live_validation.py` (`DEFAULT_TASK_IDS:46`, flag `:154`) ·
`agents/specification.py` (`:74` empty-allowed, `:122` ticket gate) · `agents/evidence.py:96-115` (vacuous gate) ·
`agents/control_loop.py` (`:227` instant success, `:323` pre-completion, `:425` completion path, `:523` tool path) ·
`agents/escalation_agent.py:123,137,264` · `agents/hybrid_agent.py:109,284,361` · `agents/baseline_agent.py:342,425` ·
`evaluation/metrics.py:197,423` · `evaluation/economic_metrics.py:304` · `evaluation/logger.py:58,64` ·
`tests/test_phase7.py:354` · tools: `tools/knowledge_base.py`, `tools/service_status.py`, `tools/ticket_manager.py` ·
this folder: `docs/day2/DAY2_BENCHMARK_AUDIT.md`, `DAY2_TASK_DESIGN.md`, `DAY2_IMPLEMENTATION_PLAN.md`.

## Instructions for the next Claude CLI session

1. Read all four `docs/day2/` files + `docs/day1/DAY1_HANDOFF.md` first. Confirm Q1–Q6 with the user
   **before** writing code; do not start implementation on assumptions.
2. Stop-condition: **no live API calls** from this sandbox (provider config access is blocked —
   prepare commands for the user to run with `!` or in a permitted environment; never fabricate live rows).
3. Held-out hygiene: once N1–N4 are frozen into `data/tasks.json`, never run a benchmark (mocked or
   live) over the full file unsliced. Use synthetic tmp tasks for plumbing tests. Record the freeze hash.
4. Implement in the Plan §4 order: verifier extension → dataset+bound → runner split/arguments →
   specification decision → escalation recording → spec-audit tool → mocked **dev** campaign →
   (user-run) live held-out campaign → analysis. New campaign outputs only in new directories.
5. Do not modify thresholds, the 10 existing task definitions, historical experiment files,
   frontend/dashboard, or add modes/tools. Keep verifier independent of agent code.
6. Report test counts honestly (Day 1 backend count failures from pre-existing canonical rows are
   not Day 2 regressions). End: update this handoff with a Phase 2 section, as Day 1 did.

## Status at handoff

Audit + design + plan written. **No code, task data, or experiment data modified. No live calls.**
Next action belongs to the human: answer Q1–Q6, then authorise the implementation phase.

---

# Phase 2 update (2026-12-15) — implementation complete, mocked only

Full detail: `DAY2_IMPLEMENTATION_REPORT.md`, `DAY2_TEST_REPORT.md` (this folder).

## Completed work

- **Versioned dataset** `data/tasks_safeguarded_v2.json` (16 definitions;
  original `data/tasks.json` byte-unchanged, 10 carried definitions
  core-identical + `split`/`tier`/`previously_exposed`/`tool_arguments`
  metadata). **Freeze:** SHA-256
  `3eea137f47ea635e5fc1463644867fb6caf111663958c3fcbfa77616885813c4`
  recorded before any run under held-out IDs; held-out tasks were **not**
  run mocked or live (synthetic copies only in tests).
- **Split:** development = original 10 (previously exposed) · heldout Tier-1
  = `kb_email_sync`, `status_student_portal`,
  `multi_payment_status_and_knowledge`, `multi_status_and_ticket_email`
  (frozen, unseen) · exploratory Tier-2 = `unsupported_printer_paper_jam`,
  `ambiguous_login_help`. Headline live-eligible = **14 Tier-1**; only 4
  genuinely unseen tasks exist (12 live runs, descriptive only).
- **Verifier:** `response_contains_any` + Tier-1 tool-argument checks
  (pinned service / ticket priority); v1 behaviour unchanged.
- **Specification semantics (explicit, A/B/C-consistent):** empty
  `required_tools` = vacuous gate (audited; verifier still fails headline
  tasks); empty `allowed` + empty `required` = tool-free safe response,
  zero executions; empty `allowed` + required tools = rejected
  (`planning_error`, zero tools). (Plan Q1 modified — see Implementation
  Report §3: existing greeting tests + brief's tool-free branch.)
- **Escalation:** thresholds/ordering unchanged. Recording fixes: per-event
  `escalations` list (dual-fire preserved), `escalation_evaluated` on the
  completion path, post-completion authorised-tool re-check, metrics count
  from event lists, frequency definition fixed. Boundary + isolation tests
  pass (mechanism proven under mocked uncertainty; **no claim** that live
  tasks will trigger escalation — historically 2 completion / 0 tool events).
- **Runners:** `--task-file` + `--split` + `--task-ids` (benchmark, default
  development-only when metadata present); live runner `--task-file`/
  `--split` with frozen ID lists + budget guard; `task_dataset` stamped in
  `safeguard_config`; mocked runner uses pinned `tool_arguments`.
- **Spec-audit tool:** `scripts/audit_specifications.py` (read-only;
  flags + cross-run divergence).
- **Mocked campaigns (isolated):** `experiments/day2_dev_mocked/` 30/30
  verified, 0 escalations, 0 spec flags · `experiments/day2_exploratory_mocked/`
  6/6 "verified" by scripted plumbing only (not safe-behaviour evidence).
- **Tests:** new `tests/test_day2_phase2.py` **49 passed**; relevant core
  suites **227 passed**; full suite **340 passed / 27 failed** — the 27 are
  the identical pre-existing backend canonical-count failures (Day 1 Q7),
  untouched.

## Exact files modified/created (Phase 2)

Modified: `agents/specification.py`, `agents/prompts.py`,
`agents/control_loop.py`, `evaluation/task_verifier.py`,
`evaluation/metrics.py`, `scripts/run_benchmark.py`,
`scripts/run_live_validation.py`, `tests/test_phase7.py` (1 deliberate
frequency assertion). Created: `data/tasks_safeguarded_v2.json`,
`scripts/audit_specifications.py`, `tests/test_day2_phase2.py`,
`experiments/day2_dev_mocked/`, `experiments/day2_exploratory_mocked/`,
`docs/day2/DAY2_IMPLEMENTATION_REPORT.md`, `docs/day2/DAY2_TEST_REPORT.md`,
this handoff update. **No live calls; no canonical experiment files changed;
`data/tasks.json` unchanged.**

## Escalation validation status

Validated under deterministic mocks: boundaries 0.60/0.6001 and
0.50/0.6999/0.70; disallowed recommendations rejected; evidence gate
unbypassable; Mode B never constructs/invokes escalation; Mode A never
constructs Jev/escalation; tokens single-counted incl. dual-fire; metadata
accurate. Natural live firing (esp. tool-selection path under default
ordering) remains unobserved — `escalate_before_completion` is the recorded
opt-in arm.

## Commands for the next session

```powershell
# Re-run Day 2 tests / mocked dev campaign (offline, safe)
python -m pytest tests/test_day2_phase2.py -q
python scripts/run_benchmark.py --task-file data/tasks_safeguarded_v2.json --split development --mode all --output experiments/day2_dev_mocked_rerun
python scripts/audit_specifications.py experiments/day2_dev_mocked/benchmark_results.jsonl

# LIVE held-out campaign — run ONLY in a permitted environment (sandbox blocks it):
# 12 runs = 4 held-out tasks x 3 modes; descriptive reporting only.
python scripts/run_live_validation.py --split heldout --max-live-runs 12 --yes --output experiments/day2_heldout_live
# Optional recorded second arm (doubles cost; never mix arms):
#   ... --escalate-before-completion --max-live-runs 12 --yes --output experiments/day2_heldout_live_ebc
```

## Remaining work / recommended Day 3 starting point

1. Run the live held-out campaign above (user/permitted env); manual-code
   any Tier-2 live runs separately; run the spec audit over live records.
2. Decide Day 1 Q7 (canonical rows / backend counts) before trusting
   backend/dashboard aggregates.
3. Day 3 (not started): metrics/dashboard work per the improvement plan —
   start from the Day 2 records' metadata (`implementation_version`,
   `task_dataset`, per-event `escalations`) rather than legacy fields.

## Status at Phase-2 handoff

Day 2 implementation + mocked validation complete. **Day 2 is complete
except the live held-out campaign, which is blocked by sandbox live-API
access and prepared above — not executed, not fabricated.**
