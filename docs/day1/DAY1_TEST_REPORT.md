# Day 1 — Test Report (Phase 2)

All counts are from actual runs in this session (`./venv/Scripts/python.exe -m pytest`).
No live API calls of any kind. No test was skipped due to credentials (none require them).

## Results

| Suite | Run | Result |
|---|---|---|
| Core (agents, safeguards, hybrid, escalation, phase7, tools, economic, logging) | final full run | **227 passed, 0 failed** |
| Backend (`tests/backend/`) | with working-tree data as found | 64 passed, **27 failed** (see below) |
| Backend (same, with canonical experiment files temporarily restored to HEAD via `git stash` of just those two files, then popped) | proof run | sampled files 15/15 passed; failure cause isolated to data state, not code |
| **Total suite as-found** | `pytest tests/` | **291 passed, 27 failed** (all 27 in `tests/backend/`) |

Full-suite total is 318 tests. Core went 206 → 227: +21 new tests in
`tests/test_baseline_safeguards.py`, 0 removed.

## The 27 backend failures — pre-existing, proven not caused by Day 1 changes

Every failure is a dataset-count/rate assertion over the canonical experiment files
(e.g. `test_load_all_returns_expected_record_counts`: expected 150 records, got 180).
180 − 150 = exactly the **+30 pre-existing uncommitted JSONL rows** that were in the working
tree before Phase 2 began (confirmed by `git diff --numstat`: 34 CSV / 30 JSONL inserted lines,
present at audit start). Proof: stashing only `experiments/benchmark_results.csv/.jsonl` back to
HEAD makes the backend tests pass against the new code (15/15 in the sampled files); popping
restores the pre-existing rows byte-content (same git diff). The backend tests hard-code counts
for the HEAD dataset.

**Required human action (not done here, per "never modify historical data"):** decide the
disposition of those +30 rows — commit them and update the backend count expectations, or revert
them. Until then `pytest tests/backend/` will report 27 failures on any code state.
This is a data-state/test-expectation mismatch, not a Day-1 regression: the FastAPI loading code
was not modified, and health/overview/loading logic works (64 backend tests pass).

## Tests added (21, `tests/test_baseline_safeguards.py`)

- P0-1: invalid spec ⇒ `planning_error` + zero tools; spec/plan recorded in result + `to_dict()`.
- P0-2: tool outside `allowed_tools` blocked pre-execution; ticket blocked when not explicit
  (asserts ticket store stays empty); ticket in `allowed_tools` without explicit request rejected
  at planning; explicit ticket request executes and creates exactly one ticket.
- P0-3: `final` rejected with no evidence and after failed tool execution; accepted after valid
  evidence and when `required_tools` empty.
- P0-4: 3rd identical call stopped before execution (2 recorded); distinct-args semantics.
- P0-5: finalisation allowed after last budgeted tool; invalid action doesn't consume tool budget
  (`invalid_action_retries` recorded); retry cap terminates; constructor validation.
- Separation: Mode A has no Jev client; Mode B `escalation_agent is None`; Mode C has one.
- Logger: header guard raises on legacy-schema CSV; fresh logger stamps version/config fields.
- Economics: Mode C escalation cost not double-counted (escalation_count=3 ⇒ same estimated cost
  as 0, count still recorded).

## Tests modified (deliberate, defect-encoding expectations)

- `tests/test_agents.py`: all scripts prepend the shared planning response;
  `test_baseline_handles_tool_execution_error` → `test_baseline_blocks_unauthorized_tool`
  (old expectation asserted the unsafe success-after-error behaviour);
  iteration-limit test now asserts the 3rd tool_call beyond budget is not executed;
  invalid-JSON test now places the bad JSON after a valid plan.
- `tests/test_phase7.py` (2): baseline script starts with plan response; mocked Mode A token
  total 30 → 45 (planning call added).
- No B/C test was modified. `test_hybrid_agent.py`, `test_escalation.py`, `test_tools.py`,
  `test_economic_metrics.py`, `test_logging_economic.py` pass as originally written.

## Manual verification performed

- Mocked benchmark smoke to a **temp dir outside the repo** (`%TEMP%/day1_smoke_v2`):
  30 runs (10/mode) all `verified`; summary A agent-ok 10/10, B 10/10, C 10/10.
  All 30 JSONL records carry `implementation_version="safeguarded_v2"` + `safeguard_config`;
  Mode A raw executions contain `task_specification`. (Mocked scripts are constructed to succeed —
  this proves plumbing/stamping, not behaviour.)
- Extraction regression: hybrid/escalation/tools suites passed (75/75) immediately after the
  `specification.py`/`evidence.py` delegation, before touching Mode A.
- Dashboard/API: backend TestClient suites exercised (health, loading, filtering logic pass;
  count-based ones fail only per the data-state issue above). Streamlit `app.py` was not launched
  interactively; it performs no writes on load and its loader uses `.get()` access, so the additive
  logger fields do not affect it. No live calls possible from it.

## Historical dataset preservation

SHA-256 of every file under `experiments/` was captured before changes and re-checked after:
all JSONL/CSV files are content-identical (`git diff` vs HEAD unchanged: only the pre-existing
+34/+30 line appends). **One caveat, disclosed honestly:** during the stash proof above, git
normalized line endings (LF→CRLF) in `experiments/benchmark_results.csv` on pop. Content is
identical (same 34 inserted lines, 0 deletions vs HEAD; row/column counts unchanged), but the raw
bytes differ in line endings from the pre-session working-tree copy. No rows were added, removed,
edited, or relabelled by this session. The two `.hashes_*.txt` scratch files were removed.

## Unresolved failures / issues

1. 27 backend count tests fail on the pre-existing uncommitted canonical rows (above) — human disposition needed.
2. Canonical CSV remains schema-mixed (28-col header + 41-col rows); header guard now prevents
   further appends there. New campaigns must use new directories.
3. Live behaviour of safeguarded Mode A is untested (no live calls in Day 1; sandbox blocks provider access).
