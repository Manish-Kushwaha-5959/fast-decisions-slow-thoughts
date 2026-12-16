# Day 2 — Implementation Plan

**Status: plan only. Nothing in this document has been implemented.** Thresholds, architecture,
the three modes, tools, KB/service data, historical experiment files and frontend/dashboard are
out of scope for change. Implementation order is in §4; decisions needed first are in §5.

## 1. Exact files requiring modification (later implementation phase)

| # | File | Proposed change | Why |
|---|---|---|---|
| 1 | `data/tasks.json` | Append N1–N6 exactly as specified in `DAY2_TASK_DESIGN.md`, plus additive metadata fields per task: `"split": "development"\|"heldout"\|"exploratory"`, `"tier": 1\|2`, and (for mocked-runner correctness) `"tool_arguments"` giving the intended service/query/priority per expected tool. Existing 10 tasks byte-identical. | Dataset of record; metadata is ignored by the current validator (verified) so this is backward-compatible. |
| 2 | `evaluation/task_verifier.py` | (a) Accept `response_contains_any` (list; passes if ≥1 phrase present, case-insensitive) — Tier-2 only. (b) Optional argument checks driven by task `tool_arguments`: e.g. a check that *some* `check_service_status` evidence has `result.service == expected`, ticket `result.priority == expected`. Keep verifier independent (no agent imports — its header contract). Old tasks without the new fields behave identically. | Cats. 7–9 cannot be scored honestly otherwise; Tier-1 multi tasks' service/priority specificity is currently untested (Audit §1). |
| 3 | `tests/test_phase7.py` | Update the hard-coded `8 <= len(tasks) <= 12` bound (`:354`) to the new exact count (16 definitions) with a comment recording the Day 2 decision; add split/tier integrity tests (unique IDs across splits, held-out list equals the frozen IDs, Tier-1 tasks all have `require_valid_evidence=true`). | Otherwise the suite fails on dataset growth — a deliberate, visible update, not a silent weakening. |
| 4 | `scripts/run_benchmark.py` | (a) `_tool_argument_list` (`:162-182`): derive arguments from task `tool_arguments` when present (fix hard-coded `"vpn"` service and `"medium"` priority). (b) Add `--split`/`--task-ids` filtering so dev/exploratory/held-out campaigns are separable and Tier-2 tasks are excluded from default mocked runs. (c) Keep `_plan_response` mocked behaviour (expected tools as planner script) — documented as plumbing only. | Mocked N3/N4 would otherwise check VPN / create medium tickets while reporting success. |
| 5 | `scripts/run_live_validation.py` | Add `--split` mapping to frozen ID lists (dev = existing 10 or the historical 5-task default; heldout = N1–N4; exploratory = N5–N6). Keep `--task-ids` override and the hard budget check (`tasks × modes ≤ max-live-runs`). Update `DEFAULT_TASK_IDS` semantics explicitly rather than silently. | Prevents accidental held-out exposure via the default 5-task slice; budget stays hard. |
| 6 | `agents/specification.py` | **Decision-dependent (§5 Q1).** Recommended: reject empty `allowed_tools` (non-empty list required) so the B/C instant-success path (`control_loop.py:227-230`) becomes unreachable via planner specs; keep empty `required_tools` legal (vacuous gate, audited). All modes share this validator, so parity is automatic. | Audit §5: empty-allowed is currently accepted, untested, and mode-asymmetric. |
| 7 | `agents/control_loop.py` | Recording-integrity fixes only (no threshold/order change): (a) when both escalation paths fire in one iteration, append a **second** decision-history entry (or an `escalations` list field) instead of overwriting `decision_type`/`final_decision`; (b) set `escalation_evaluated` for the completion-path check too, or rename/document the field as tool-path-only; (c) re-check the post-completion escalated tool against `available_tools` in the controller (defence in depth, mirroring the pre-completion path's `:507` check). | Typed escalation counts are wrong in the dual-fire corner; authority defence should not rely on a single internal check (Audit §3.4–3.5). |
| 8 | `evaluation/metrics.py` | Count escalation events from the fixed history shape (both entries in dual-fire iterations); fix the summary `escalation_frequency` overwrite (`:423-426`, cosmetic). | `escalation_count` / per-type counts must equal the number of reviews actually paid for. |
| 9 | `agents/hybrid_agent.py` | **Decision-dependent (§5 Q4), low priority.** Either change `enable_escalation` default to `False` (explicit Mode B unless opted in) and update dependent tests, or keep default `True` and pin current behaviour with a test + runner comment. Do not change silently. | Bare `HybridAgent(...)` is silently Mode C (Audit §3.3). |
| 10 | New: read-only spec-audit analysis (script or notebook-free module, e.g. `scripts/audit_specifications.py`) | Reads a campaign JSONL; emits per task×mode×rep: planner allowed/required, flags (empty required, empty allowed, required ≠ verification.required, required ⊄ expected), divergence rate; never writes to `experiments/`. | Detects/reports planner-spec inconsistency without touching the treatment (Audit §5). |
| 11 | New tests (below) + `docs/day2/` campaign logs | Freeze record for held-out tasks (IDs, file hash, date) before any run; campaign directories are new (`experiments/day2_dev_mocked/`, `experiments/day2_heldout_live/`, …) per Day 1 header-guard rules. | Held-out integrity is procedural; it must be auditable. |

## 2. Tests required

- **Dataset:** loads/validates at 16; IDs unique; `required ⊆ expected`; every Tier-1 task's intended
  tool arguments execute offline with valid evidence (deterministic, no APIs — mirrors Audit probes);
  split lists partition the dataset exactly; held-out IDs = {N1–N4}.
- **Verifier:** `response_contains_any` pass/fail/empty-list cases; argument checks (right/wrong
  service, right/wrong priority); regression: all 10 existing tasks' expected outcomes unchanged
  (synthetic executions through tmp task copies, existing pattern).
- **Specification (if Q1 adopted):** empty `allowed_tools` ⇒ `planning_error`, zero tools, for A, B, C;
  empty `required_tools` still accepted with vacuous gate (existing tests stay); ticket gate unchanged.
  If Q1 is rejected instead: pin current A/B/C empty-allowed behaviour with explicit tests so it is
  at least *known* behaviour, and the spec-audit flags it as a known-risk outcome class.
- **Escalation recording:** mocked dual-fire iteration (completion ambiguous + tool uncertain,
  Groq declines completion) ⇒ two recorded escalations, typed counts 1+1, token totals = sum of both
  reviews exactly once; pre-completion flag on + completion break ⇒ `escalated_tool_executed=False`
  preserved; Mode B (runners' wiring) ⇒ zero escalation fields populated.
- **Runner:** `_tool_argument_list` uses `tool_arguments` (email service, low priority for N4);
  `--split` filters select exactly the frozen ID sets; budget guard rejects held-out defaults that
  exceed `--max-live-runs`.
- **Full suite:** existing core suite green except the deliberate `test_phase7` bound update;
  backend count tests remain the pre-existing Day 1 data-state issue (canonical +30 rows) — not a Day 2 regression.

## 3. What must remain unchanged

- Thresholds: tool-selection `0.60` (at-or-below), completion band `[0.50, 0.70)`, Jev completion/loop `0.70`.
- Exactly three modes A/B/C; Jev decisions B/C-only; escalation C-only and advisory (Jev/controller final authority);
  default escalation ordering unless a campaign explicitly enables `escalate_before_completion` as a recorded factor.
- Shared safeguards from Day 1 and `implementation_version="safeguarded_v2"` stamping; verifier independence.
- `tools/`, KB data, service-status data; existing 10 task definitions; all historical experiment files;
  React/FastAPI/Streamlit code.
- No new tools, no fourth mode, no live calls from the test suite.

## 4. Recommended implementation order

1. **Decisions (§5)** — especially Q1 (empty allowed) and Q2 (escalate-before-completion as campaign factor).
2. **Verifier extension (#2) + its tests**, using synthetic tmp tasks only. Prove old-task semantics unchanged.
3. **`data/tasks.json` (#1) + bound/split tests (#3).** Freeze the file; record hash in `docs/day2/`.
   From this moment N1–N4 are held-out: no benchmark run under their real IDs.
4. **Runner fixes (#4, #5) + tests.** Mocked plumbing validation uses synthetic copies / dev tasks only.
5. **Specification empty-allowed change (#6, if adopted) + parity tests** across A/B/C.
6. **Escalation recording fixes (#7, #8) + dual-fire tests.** Additive history fields only; check
   dashboard/API loaders tolerate them (they use `.get()` per Day 1 spot-check — re-verify, don't assume).
7. **Spec-audit tool (#10)**; run it over historical JSONL as a dry check (expect: 0 empty lists,
   1 known divergence), then over the dev mocked campaign.
8. **Mocked dev campaign** into a new directory: 10 existing tasks (+ N5/N6 exploratory if their
   mocked scripts are made safe-stop-aware; otherwise exclude Tier 2 from mocked runs entirely).
   Inspect spec divergence + agent-reported vs verified divergence. No held-out IDs here.
9. **Budgeted live held-out campaign** (N1–N4 × A/B/C, repetitions by budget) — run by the user or in a
   permitted environment (sandbox blocks provider access; see Handoff). `escalate_before_completion`
   either fixed off (recommended default) or run as an explicit, recorded second arm — never mixed.
10. **Analysis:** held-out per-task descriptive results; dev spec-audit table; escalation measurability
    (counts by type, advisory-and-unused rate, dual-fire occurrences); Tier-2 manual coding reported separately.

## 5. Decisions needed before implementation

- **Q1 Empty `allowed_tools`:** adopt the recommendation (reject in `validate_task_specification`) or
  pin-and-audit current behaviour? Rejecting is a safeguard tightening discovered by the Day 1/2 audit;
  it makes B/C instant-success unreachable from planner specs. Affected: `agents/specification.py`,
  all-mode parity tests, Tier-2 N6 coding (planning_error becomes a possible outcome).
- **Q2 `escalate_before_completion`:** keep default-off for the held-out campaign (comparable with
  historical Mode C), or run on/off as two recorded arms (doubles live cost; the on-arm is the only
  way the tool-selection path can fire when completion is high)? Recommendation: default-off headline;
  optionally a separately-labelled dev arm to gain the first tool-selection observations.
- **Q3 Tier-2 scoring:** accept manual coding (with a written scheme, ideally double-coded) for
  N5/N6, reported outside headline rates — or drop Tier 2 from live runs and keep them as
  unit-test/verifier-extension fixtures only?
- **Q4 `HybridAgent` default:** change `enable_escalation=True` default or pin it (file #9)?
- **Q5 Existing brittle rules:** keep `response_excludes:["ticket"]` on the six legacy tasks for
  comparability (recommended), acknowledging the "no ticket was created" false-fail risk in the thesis?
- **Q6 Live budget/repetitions for held-out:** 12 runs (1 rep) minimum; how many reps can be afforded?
  (Determines whether held-out reporting stays purely descriptive — it should, unless reps ≥3.)
- **Q7 (carried from Day 1):** disposition of the pre-existing uncommitted canonical experiment rows
  and untracked `app_v3.py`; backend count tests stay red until a human decides. Untouched by Day 2.

## 6. Risks

- **Held-out contamination by convenience:** one mocked benchmark run on the full `tasks.json`
  (the default command) silently exposes N1–N4. Mitigated by `--split` defaults + freeze log; still the top procedural risk.
- **Small-N over-claiming:** 4 held-out tasks / 12 runs cannot support mode-superiority claims.
  Pre-commit to descriptive reporting.
- **Planner variance swamps task effects:** spec divergence (Audit §5) can masquerade as mode effects;
  the spec-audit sensitivity analysis is mandatory, not optional.
- **Substring brittleness:** response_contains/excludes failures may reflect phrasing (`WiFi` vs `wi-fi`),
  not capability. New Tier-1 tasks avoid known brittle tokens; legacy tasks keep theirs for comparability (Q5).
- **Relevance-blind evidence:** verified ≠ correct article/service/ticket content until argument
  checks (#2b) land; headline language in any write-up must say "verified under structural evidence rules".
- **History-format change (#7):** dashboard/API consumers of `decision_history` must be checked
  (read-only) before landing; keep changes additive.
- **Sandbox live-access block:** live steps must be run by the user / in a permitted environment;
  never fabricate live records (carried from Day 1 memory).
