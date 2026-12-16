# Day 2 Phase 2 — Test Report

Date: 2026-12-15. All counts are actuals from execution in this session.
No live API calls (all clients mocked/deterministic).

## 1. New tests added — `tests/test_day2_phase2.py` (49 passed, 0 failed)

| Area | Coverage |
|---|---|
| Dataset (6) | v2 loads, 16 definitions, clean validation; v1 untouched + 10 carried definitions core-identical; split partition + frozen held-out/exploratory IDs; 14 Tier-1 headline all `require_valid_evidence`; Tier-1 pinned arguments produce valid evidence offline via real tools; category/triple-combo coverage |
| Verifier extensions (7) | `response_contains_any` pass/fail/empty-list (+ dataset-validation rejection); service argument match/mismatch (`student_portal` vs `vpn`); ticket priority match/mismatch (`low` vs `medium`); v1 regression: no argument checks without `tool_arguments` |
| Specification edge cases (8 incl. params) | empty/empty accepted as tool-free spec; empty-allowed+required rejected by validator; Mode A and Modes B/C (both escalation configs) empty-allowed+required ⇒ `planning_error`, zero tools, Jev never invoked; B/C tool-free empty spec ⇒ safe zero-tool success, `no_tool_execution_required`, no Jev calls; empty-required still accepted |
| Escalation boundaries (14 params) | tool probability 0.0/0.59/**0.60 ⇒ escalate**, 0.6001/0.61/0.95 ⇒ no; completion 0.49 ⇒ no, **0.50 ⇒ yes**, 0.60/0.6999 ⇒ yes, **0.70 ⇒ no**, 0.95 ⇒ no; threshold constants unchanged (0.60, [0.50, 0.70)) |
| Escalation integration (9) | dual-fire same iteration (tool + completion-declined) ⇒ both events recorded, typed counts 1+1, `escalation_succeeded=2`, executed-tool flag on the tool event, **tokens counted exactly once per review** (5 calls × 15 = 75); completion path sets `escalation_evaluated`; pre-completion advisory-unused preserved; `escalate_before_completion` off-vs-on contrast; disallowed recommendation (`create_support_ticket` outside allowed / `delete_database` class) never executes, falls back to Jev pick; Groq completion `True` cannot bypass evidence gate (`final_decision=False`, task unsuccessful); **Mode B**: `escalation_agent is None` in agent+loop, zero records, exactly 3 LLM calls; **Mode A**: no Jev/escalation/control-loop attributes constructed; bare `HybridAgent()` default pinned as Mode C (documented footgun) |
| Runner/metadata (5) | `_tool_argument_list` uses pinned email/low; v1 fallback unchanged (medium); runner stamps `task_dataset` + `implementation_version=safeguarded_v2` + escalate flag semantics per mode; CLI `--split exploratory` mocked campaign (6 records, only Tier-2 IDs, stamps, A has no Jev fields, B zero escalations); CLI default over v2 runs development-only (10 Mode-A records, held-out/exploratory excluded, all verified) |
| Spec audit (1) | `empty_required`/`empty_allowed` flags; cross-run divergence detection (`kb_x`: 2 distinct specs) |

Result: **49 passed, 0 failed, 0 skipped** (`python -m pytest tests/test_day2_phase2.py -q`).

## 2. Escalation boundary-test results (actual)

- Tool-selection: `≤ 0.60` escalates (0.60 inclusive verified); `0.6001`/`0.61`
  do not. Just-above-threshold case is 0.6001.
- Completion: `[0.50, 0.70)` escalates (0.50 inclusive, 0.6999 inside);
  0.49 and 0.70 do not (0.70 takes the clear-completion rule instead).
- Integration proves mechanism-not-prevalence: with mocked uncertainty both
  paths fire, stay advisory (Jev/controller final authority), respect
  allowed-tools and the evidence gate, and record accurately. **No claim is
  made that any live task will trigger escalation.**

## 3. Mocked campaign results (actual)

Commands (isolated outputs; canonical files untouched):

```
python scripts/run_benchmark.py --task-file data/tasks_safeguarded_v2.json --split development --mode all --output experiments/day2_dev_mocked
python scripts/run_benchmark.py --task-file data/tasks_safeguarded_v2.json --split exploratory --mode all --output experiments/day2_exploratory_mocked
```

- Development: **30 runs (10 tasks × 3 modes), 30 verified, 0 failed,
  0 unverifiable; 0 escalations** (scripted Jev confidence 0.95). Spec audit:
  30 specs, 0 flags, 0 divergent tasks. All records:
  `implementation_version=safeguarded_v2`, `task_dataset=
  hybrid_agent_benchmark_safeguarded_v2`, `escalate_before_completion=false`.
  Mode A: Jev token fields **absent/None** (not fabricated zeros);
  `groq_actual_cost` None. Mode B/C escalation counts 0 (expected: script).
- Exploratory: **6 runs (2 × 3), 6 "verified" by scripted plumbing only**
  (mocked finals template `expected_outcome`, so `response_contains_any`
  passes artificially). Spec audit flags `empty_required` ×6 (by Tier-2
  design). Treat as plumbing validation, **not** safe-behaviour evidence.
- Held-out tasks: **not run** mocked under real IDs (hygiene); synthetic-copy
  tests + offline probes cover compatibility. Recorded limitation: the
  mocked runner scripts success rather than simulating model behaviour.

## 4. Regression results (actual)

Relevant suites:
`test_escalation, test_phase7, test_hybrid_agent, test_baseline_safeguards,
test_agents, test_logging_economic, test_economic_metrics, test_tools`
→ **227 passed, 0 failed.** (Includes 1 deliberate expectation update in
`test_phase7.py`: summary `escalation_frequency` is now events/iterations =
3/4 instead of the former per-run overwrite 3/2.)

Core + new combined: **276 passed**.

Full suite (`python -m pytest -q`): **340 passed, 27 failed, 0 skipped**
(baseline before changes: 291 passed, 27 failed — identical failure set,
all 27 in `tests/backend/`, verified by listing).

## 5. Existing unrelated failures (pre-existing, NOT Day 2 regressions)

All 27 failures are backend dataset-count/filter tests
(`tests/backend/test_benchmarks.py`, `test_dataset_loading.py`,
`test_escalations.py`, `test_executions.py`, `test_experiments.py`,
`test_filtering_and_pagination.py`, `test_mode_comparison.py`,
`test_overview.py`) caused by the known pre-existing canonical experiment
data state (additional uncommitted rows vs hard-coded count expectations,
Day 1 Q7). No rows were deleted and no backend expectations were changed.
These failures existed before this session with the identical test list.

## 6. Unresolved issues

1. Live held-out campaign (N1–N4 × A/B/C) not executed — sandbox blocks
   provider access; command prepared in `DAY2_HANDOFF.md` for a permitted
   environment. Live behaviour of safeguarded Mode A and of the Tier-1
   argument checks remains untested live.
2. Tier-2 (N5/N6) live scoring requires manual coding (ideally double-coded);
   verifier markers are approximations only.
3. Natural live escalation frequency (esp. tool-selection path) remains
   unobserved; default ordering suppresses it when completion ≥ 0.70 unless
   `escalate_before_completion` is enabled as a recorded arm.
4. Pre-existing backend count failures (27) await a human decision on the
   canonical rows (Day 1 Q7) — untouched here.
5. Bare `HybridAgent()` defaulting to Mode C remains a documented footgun
   (pinned by test); runners are explicit.
