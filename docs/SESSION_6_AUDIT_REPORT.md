# Session 6 — Escalation Control-Flow Audit Report

## Audit Objective

Trace the exact execution order around the completion break and both escalation blocks in `agents/control_loop.py`, inspect Session 5 decision-history records for two Mode C decisions with low `tool_confidence` and high `completion_probability`, determine whether the pre-completion escalation check executes before or after the completion break, verify the semantics of `tool_selection_required()`, and verify the new `escalation_evaluated` field placement.

## Evidence and Findings

### 1. Execution Order in `agents/control_loop.py`

The per-iteration control flow (confirmed by reading lines 312-465 of `control_loop.py`):

| Step | Lines | Description |
|---|---|---|
| 1 | 317-330 | Jev evaluates state; records decision in `decision_history` (with `escalation_evaluated: None`) |
| 2 | 382-435 | **Pre-completion escalation block**: if `escalate_before_completion=True` and `escalation_agent is not None`, sets `escalation_evaluated=True`, calls `tool_selection_required(decision)`, and if triggered, runs `escalate_tool_selection` and records escalation fields |
| 3 | 437-442 | Progress history appended |
| 4 | 461-465 | **Completion check**: `if completion_probability >= self.completion_threshold and required_tools_fulfilled` → `success=True`, `termination_reason="jev_detected_completion"`, `break` |
| 5 | 481-529 | Post-completion ambiguous-completion escalation block |
| 6 | 579-618 | Post-completion tool-selection block: guarded by `not escalated_this_iteration` |

**Conclusion:** The pre-completion escalation block (step 2) executes **before** the completion break check (step 4).

### 2. Session 5 Decision-History Records for the Two Mode C Decisions

From `experiments/session5_live/benchmark_results.jsonl`:

| Row | Run ID | Iteration | `tool_confidence` | `completion_probability` | `escalation_count` | `termination_reason` |
|---|---|---|---|---|---|---|
| 15 | `C-multi_knowledge_and_ticket-01-live-b39014` | 3 | 0.42 | 0.71 | 0 | `jev_detected_completion` |
| (ref) | `C-multi_knowledge_and_ticket-01-live-633857` | 3 | 0.20 | 0.75 | 0 | `jev_detected_completion` |

Both decisions had `tool_confidence ≤ 0.60` and `completion_probability ≥ 0.70` with `required_tools_fulfilled`, yet `escalation_count=0` and `termination_reason="jev_detected_completion"`.

### 3. Pre-completion Escalation Check: Before or After the Completion Break?

**BEFORE.** The pre-completion escalation block (lines 382-435) executes **before** the completion break check (line 461-465). The code ordering confirms this: the `if self.escalate_before_completion ...` block at line 382 precedes the `if completion_probability >= self.completion_threshold ...` block at line 461.

### 4. `tool_selection_required()`: Selected-tool Probability or `tool_confidence`?

From `agents/escalation_agent.py:123-135` and `_selected_tool_probability()` at lines 97-121:

- `tool_selection_required(decision)` calls `_selected_tool_probability(decision)` (line 126)
- `_selected_tool_probability()` prioritizes **selected-tool probability from the probability map**:
  - First checks `decision.tool_probabilities` dict for `decision.selected_tool` (lines 108-114)
  - If found, returns that value with source="probability"
  - If not found/fails, falls back to `decision.tool_confidence` with source="confidence" (lines 116-121)
- Then checks if value ≤ `tool_confidence_threshold` (default 0.60)

**The trigger uses selected-tool probability from the probability map, with `tool_confidence` as fallback.**

### 5. `escalation_evaluated` Field: Meaning and Placement

- **Added in Session 6** to `agents/control_loop.py` decision history entries (line 368-373, 393)
- **Set to `True`** when the pre-completion escalation eligibility check runs (line 393: `result.decision_history[-1]["escalation_evaluated"] = True`), and also in the post-completion block (updated in Session 6)
- **Default `None`** when no escalation block runs
- **Purpose**: unambiguous post-hoc analysis — distinguishes "evaluated but condition not met" from "not evaluated at all"
- **Existing Session 5 records do not contain this key at all** (0 of 79 Mode C decision entries across live campaigns carry the field), because it was added in Session 6 *after* those records were generated. This is correct and expected — the field will appear only in future experiments.

### 6. Test Results

- Full suite: **206 passed** (no regressions)
- Escalation test suite: **30 passed** (no regressions)

## Resolution of the Apparent Contradiction

The contradiction between Sessions 5 and 6 is **not a control-flow defect**. Here is the exact sequence for each of the two Mode C decisions:

1. **Pre-completion escalation block runs first** (line 382-435), evaluating `tool_selection_required(decision)`
2. `_selected_tool_probability()` checks the **selected-tool probability from the probability map**, **not** `tool_confidence`
3. Both decisions had `tool_confidence=0.42/0.20` (which is ≤ 0.60), but their **selected-tool probability was > 0.60**, so `tool_selection_required()` returned `False`
4. Escalation correctly did not trigger — the condition was not met
5. **Then the completion break check runs** (line 461-465): `completion_probability ≥ 0.70 AND required_tools_fulfilled` → `termination_reason="jev_detected_completion"`, `break`

This is exactly what the Session 5 findings already documented at §5.2 and §6.1: *"Critical Semantics: `EscalationAgent.tool_selection_required()` uses the **selected tool's probability from the probability map** (not `tool_confidence`). The threshold is on the probability distribution, not the separate `Choice.confidence` field. Both cases had selected-tool probability > 0.60, so escalation correctly did not trigger."*

The `escalation_evaluated` field added in Session 6 will, in all future records, be `True` for both decisions, documenting that the eligibility check was performed but the condition was not met. The existing Session 5 records have `None` for this field (correct, as it didn't exist when those records were generated).

## Conclusion

**No control-flow defect exists.** The execution order is correct: pre-completion escalation check → completion check → post-completion blocks. The two Mode C decisions had selected-tool probability above the 0.60 threshold even though `tool_confidence` was below it, so escalation correctly did not fire. The completion break then terminated the iteration as expected. The `escalation_evaluated` field (Session 6) provides the missing observability for future analysis.

## Files Inspected (No Changes Needed)

- `agents/control_loop.py` — Control flow verified correct; `escalation_evaluated` field added in Session 6
- `agents/escalation_agent.py` — `tool_selection_required()` uses selected-tool probability, confirmed
- `docs/FINDINGS.md` — Escalation semantics already correctly documented
- `docs/SESSION_5_FINAL_REPORT.md` — Probability vs. confidence distinction already documented
- `docs/RESEARCH_IMPROVEMENT_PLAN.md` — Already reflects correct state
- `experiments/session5_live/benchmark_results.jsonl` — Raw records confirm the findings
- `tests/test_escalation.py` — All 30 tests pass, no regressions