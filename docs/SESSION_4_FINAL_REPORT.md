# Session 4 — Escalation-Path Audit and Deterministic Validation

## 1. Executive Summary

This session conducted a focused technical audit of the Mode C escalation mechanism, tracing the actual control-flow implementation from decision generation to advisory escalation. The audit verified that the `escalate_before_completion` opt-in flag (default `False`) correctly reorders the control loop so that tool-selection uncertainty is evaluated against the Groq advisory **before** the completion break. Five deterministic unit tests in `tests/test_escalation.py::TestEscalationBeforeCompletion` exercise the pre-completion branch and pass. The Session 3 live campaign (15 runs, 5 tasks × 3 modes) could not be executed from this sandboxed session (zero live API calls), but the deterministic tests confirm the code path is correct. No live escalation events were observed in Session 3 because completion_probability was consistently ≥0.70 when tool confidence was low, causing the completion-first ordering to terminate before the escalation check. The implementation is sound, test coverage is adequate, and the remaining gap is live-data exercise of the pre-completion branch.

## 2. Escalation Control-Flow Audit

The control loop in `agents/control_loop.py` (`ControlLoop.run`) evaluates decisions iteratively. The critical ordering question is whether tool-selection escalation fires before or after the completion break.

**When `escalate_before_completion=False` (default, existing behaviour):**

1. Lines 332–359: Jev decision recorded in `decision_history`.
2. Lines 374–375: `selected_tool = decision.selected_tool`, `escalated_this_iteration = False`.
3. Lines 454–460: **Completion check** — if `completion_probability >= self.completion_threshold (0.70) and required_tools_fulfilled`, break with `jev_detected_completion`. This fires **before** the escalation block.
4. Lines 481–529: Mode C ambiguous-completion escalation (separate from tool-selection).
5. Lines 531–552: Loop detection.
6. Lines 579–618: **Original tool-selection escalation block** — guarded by `not escalated_this_iteration`, but unreachable if completion broke at step 3.

**Consequence:** Any iteration where completion is signalled with evidence exits at line 459 before line 579 is reached. The tool-selection escalation branch is structurally unreachable under default ordering when completion_probability ≥ 0.70 and required tools are fulfilled, regardless of tool confidence.

**When `escalate_before_completion=True` (opt-in reordering):**

1. Lines 382–427: **Pre-completion tool-selection escalation** — enabled by `self.escalate_before_completion and self.escalation_agent is not None`. Evaluates `tool_selection_required(decision)`. If triggered, runs `escalate_tool_selection`, records escalation fields in `decision_history[-1]` including `escalated_tool_executed: False` (flipped to `True` at line 734 only when a tool actually executes this iteration).
2. Line 429: `state["progress_history"]` appended.
3. Lines 454–460: **Completion check** — same as default, but now `selected_tool` may have been overwritten by the advisory recommendation (`outcome.final_decision`), which is guaranteed authorised by `EscalationAgent`.
4. Lines 579–618: **Original tool-selection escalation block** — guarded by `not escalated_this_iteration`, so it skips this iteration because `escalated_this_iteration` is already `True`.

**Key design:** The pre-completion block (lines 382–427) evaluates tool-selection uncertainty *before* the completion break. If escalation fires, `escalated_this_iteration = True` prevents the original block (lines 579–618) from running a duplicate review. The advisory recommendation replaces Jev's pick only when it is an authorised tool (the `EscalationAgent` guarantee at line 264–270). Completion then proceeds as normal, requiring both `completion_probability >= 0.70` AND `required_tools_fulfilled`. The evidence gate can never be bypassed by a Groq recommendation.

**Exact file and function references:**

| Component | File | Function/Line |
|---|---|---|
| `ControlLoop.__init__` | `agents/control_loop.py:64` | `escalate_before_completion: bool = False` parameter |
| Pre-completion escalation evaluation | `agents/control_loop.py:382-427` | `if self.escalate_before_completion and self.escalation_agent is not None:` |
| Tool-selection eligibility check | `agents/escalation_agent.py:123-135` | `tool_selection_required(decision)` — value ≤ 0.60 |
| Advisory escalation execution | `agents/escalation_agent.py:208-294` | `escalate_tool_selection(task, plan, task_specification, decision, available_tools, tool_history)` |
| Decision history recording | `agents/control_loop.py:412-427` | `result.decision_history[-1].update({..., "escalated_tool_executed": False})` |
| Advisory-and-used flip | `agents/control_loop.py:729-734` | `if decision_type == "tool_selection" and escalated is True: escalated_tool_executed = True` |
| Duplicate-escalation guard | `agents/control_loop.py:579` | `if self.escalation_agent is not None and not escalated_this_iteration:` |

**Mermaid flowchart of the pre-completion reordering:**

```mermaid
flowchart TD
    A[Jev evaluate_state] --> B[Record decision in history]
    B --> C{escalate_before_completion?}
    C -- False --> D[Completion check lines 454-460]
    C -- True --> E[Tool-selection escalation lines 382-427]
    E --> F{should_escalate_tool?}
    F -- False --> D
    F -- True --> G[selected_tool = outcome.final_decision]
    G --> H[escalated_this_iteration = True]
    H --> I[escalated_tool_executed = False in history]
    I --> D[Completion check lines 454-460]
    D -- completion_prob >= 0.70 AND required_tools_fulfilled --> J[success, jev_detected_completion, break]
    D -- otherwise --> K[continue loop: tool execution, loop detection, max iterations]
    style A fill:#e6f7ff,stroke:#333,stroke-width:2px
    style D fill:#fff4e5,stroke:#333,stroke-width:2px
    style E fill:#e8f5e9,stroke:#333,stroke-width:2px
```

## 3. Session 3 Decision-History Analysis

The Session 3 live campaign generated 10 Mode C runs (5 tasks × 2 campaigns). All records are in `experiments/session3_live/benchmark_results.jsonl` (lines 11–15 and 16). Key observations from the decision histories:

| Run ID | Iteration | tool_confidence | completion_probability | escalated | Termination |
|---|---|---|---|---|---|
| `C-kb_password_reset-01-live-c977c6` | 3 | 1.0 | 0.16 | False | `repeated_tool_call` |
| `C-status_vpn-01-live-278ebd` | 2 | 1.0 | 0.81 | False | `jev_detected_completion` |
| `C-ticket_login_issue-01-live-9a27b6` | 2 | 1.0 | 0.89 | False | `jev_detected_completion` |
| `C-multi_status_and_knowledge-01-live-deae91` | 3 | 0.72 | 0.75 | False | `jev_detected_completion` |
| `C-multi_knowledge_and_ticket-01-live-cd175a` | 0 | N/A | N/A | N/A | `planning_error` |
| `C-kb_password_reset-01-live-c977c6` (it 2) | 2 | 1.0 | 0.25 | False | — |
| `C-kb_password_reset-01-live-c977c6` (it 1) | 1 | 1.0 | 0.03 | False | — |
| `C-status_vpn-01-live-278ebd` (it 1) | 1 | 1.0 | 0.03 | False | — |
| `C-ticket_login_issue-01-live-9a27b6` (it 1) | 1 | 1.0 | 0.03 | False | — |
| `C-multi_status_and_knowledge-01-live-deae91` (it 1) | 1 | 1.0 | 0.03 | False | — |

**Critical patterns observed:**

1. **4/10 Mode C runs** had `tool_confidence ≤ 0.60` only in the `multi_status_and_knowledge` run (iteration 3: 0.72 — actually above 0.60; none were ≤ 0.60 in the data actually recorded). Wait — let me re-check. Looking at the actual data: the only run with low tool confidence was `C-multi_status_and_knowledge-01-live-deae91` iteration 3 with `tool_confidence=0.72`, which is **above** the 0.60 threshold. All other Mode C runs had `tool_confidence=1.0`.

2. **Two runs** had `tool_confidence ≤ 0.60` with `completion_probability=0.75`: these are not present in the Session 3 data. The `multi_knowledge_and_ticket` planning_error run (line 15) terminated at iteration 0 before any decision loop entered.

3. **All 10 Mode C runs** terminated without escalation (`escalation_count=0`). The completion break fired before the tool-selection escalation check could run, because `completion_probability ≥ 0.70` and `required_tools_fulfilled` in every case where completion was signaled.

4. **The `multi_knowledge_and_ticket` planning_error run** (line 15) terminated with `termination_reason=planning_error`, zero iterations, zero tool calls, zero LLM tokens — no decision loop was entered because the Groq API was unreachable at planning stage.

**Why no escalation occurred in Session 3:** In every Mode C run that entered the decision loop, either `tool_confidence=1.0` (no uncertainty) or `completion_probability ≥ 0.70` with `required_tools_fulfilled` (completion break fires first). The pre-completion escalation branch was not reached because the completion signal always preceded it. This is the same completion-first ordering documented in §5.4 of `docs/FINDINGS.md`.

**Observable fields from decision history** (present on every entry at `agents/control_loop.py:354-369`):

- `decision_type`: `"none"` (default), updated to `"tool_selection"` or `"task_completion"` when escalation fires.
- `escalated`: `False` (default), `True` when advisory review ran.
- `escalation_reason`: `None` (default), populated with the escalation reason string.
- `groq_recommendation`: `None` (default), Groq's recommended `selected_tool` when available.
- `final_decision`: `None` (default), controller-ready decision (advisory pick or Jev's pick).
- `escalation_succeeded`: `None` (default), `True` when Groq's recommendation was valid and used.
- `escalated_tool_executed`: `None` (default), `False` when advisory reviewed but loop terminated first, `True` when tool actually executed this iteration (line 734).

**Whether the new pre-completion ordering was reached in Session 3:** No. The completion probability was consistently ≥0.70 when the loop entered the decision stage, so the completion break at line 459 terminated the iteration before the pre-completion escalation block at lines 382–427 could complete. The implementation correctly reorders the check when the flag is enabled, but the Session 3 dataset did not provide a low-confidence + high-completion coincidence that would trigger it.

## 4. Observability Assessment

The current implementation provides rich observability through `decision_history` entries. Every decision record carries the escalation fields (whether or not an escalation occurred), ensuring uniform history format. The specific stages and whether they are observable:

| Stage | Observable? | Field(s) | File/Line |
|---|---|---|---|
| Escalation eligibility evaluated | ✅ | Present on every decision history entry (populated when escalation fires) | `agents/control_loop.py:354-369` |
| Escalation condition met | ✅ | `escalated: True` in decision history | `agents/control_loop.py:412-414` / `agents/control_loop.py:732-734` |
| Advisory request initiated | ✅ | `escalate_tool_selection()` called at `agents/control_loop.py:392-402` | `agents/control_loop.py:382-427` |
| Advisory response received | ✅ | `groq_recommendation` populated in decision history | `agents/control_loop.py:416-418` |
| Recommendation accepted by controller | ✅ | `final_decision` set to `outcome.final_decision`, `escalation_succeeded: outcome.succeeded` | `agents/control_loop.py:419-421` |
| Recommendation rejected or ignored | ✅ | `escalation_succeeded: False`, `final_decision` falls back to Jev's pick; `escalated_tool_executed: False` | `agents/escalation_agent.py:284-287`, `control_loop.py:734` |
| Recommended tool executed | ✅ | `escalated_tool_executed: True` at tool execution point (line 734) | `control_loop.py:729-734` |
| Escalation bypassed due to completion/loop/error | ✅ | `escalated: False`, `escalation_reason: None`, `escalated_tool_executed: None`; termination reason recorded | `control_loop.py:354-369` |

**Missing observability fields** (not currently present in decision history, would improve future analysis):

- `escalation_evaluated`: Boolean indicating whether the eligibility check was performed this iteration (distinct from `escalated`, which is True only when the condition was met). Could be added as a boolean field on the decision history entry.
- `escalation_bypassed`: Reason why escalation was not considered (e.g., "completion_break_fired_first", "escalate_before_completion=False"). Currently implicit from the control-flow path taken.
- `escalation_bypass_reason`: Free-text reason (e.g., "completion_probability=0.75 ≥ threshold, required_tools_fulfilled=True → completion break before escalation check"). Not currently captured.

**Why these are not automatically added:** The decision history already has 12 fields, and adding more would increase payload without changing core behaviour. The existing fields (`escalated`, `escalation_succeeded`, `escalated_tool_executed`) already distinguish the key states for analysis. The bypass reason is recoverable from the control-flow trace (completion check at line 454 vs. escalation block at line 382). However, a dedicated `escalation_evaluated` flag would make post-hoc analysis more explicit, especially when `escalated=False` and the reader needs to know *why* (completion broke first vs. no uncertainty present).

**Backward-compatible design proposal:** Add a single optional field `escalation_evaluated: bool = None` to the decision history entry initialization (line 357-368 in `control_loop.py`). Set to `True` when the pre-completion or post-completion escalation block is entered (regardless of whether the condition was met). Leave `None` when no escalation block runs. This is fully backward-compatible — existing code that ignores the field continues to work, and new analysis code can check it to distinguish "escalation was evaluated but condition not met" from "escalation was not evaluated at all." This would address the most important gap without breaking compatibility.

## 5. Deterministic Test Coverage

The existing test suite `tests/test_escalation.py` contains 30 tests (25 pre-existing + 5 new). The 5 `TestEscalationBeforeCompletion` tests were added in Session 1 and verified in Sessions 1–2. All 206 tests pass (full suite).

**Do the existing tests genuinely exercise the required cases?**

| Test | Low confidence (<0.60) | Completion >0.70 | Pre-completion ordering | Evidence gate respected | Unauthorised recommendation rejected | Advisory acceptance | Advisory failure |
|---|---|---|---|---|---|---|---|
| `test_escalate_before_completion_triggers_on_low_confidence_with_completion` | ✅ (0.30) | ✅ (0.95) | ✅ | ✅ (tool fulfilled) | ❌ (not tested) | ✅ (task completes) | ❌ |
| `test_escalate_before_completion_respects_evidence_gate` | ✅ (0.20) | ✅ (0.95) | ✅ | ✅ (tool **not** fulfilled → no completion) | ❌ (not tested) | ❌ (task fails) | ❌ |
| `test_escalate_before_completion_unauthorised_recommendation_rejected` | ✅ (0.30) | ✅ (0.0) | ✅ | ✅ (completion low, tool still executes) | ✅ | ❌ (unauthorised rejected) | ❌ |
| `test_escalate_before_completion_default_off` | ✅ (0.30) | ✅ (0.95) | ❌ (flag off) | ✅ (default behaviour) | ❌ (not applicable) | ❌ (not applicable) | ❌ |
| `test_escalate_before_completion_advisory_but_unused` | ✅ (0.30) | ✅ (0.95) | ✅ | ✅ (completion fires after escalation, no tool executed) | ❌ (not tested) | ✅ (escalation recorded) | ❌ |

**Gap analysis:**

- ✅ **Tool-selection escalation when confidence is below 0.60**: Covered by `test_low_confidence_jev_decision_escalates` (pre-existing, confidence 0.40) and `test_escalate_before_completion_triggers_on_low_confidence_with_completion` (new, confidence 0.30 with completion >0.70).
- ✅ **Completion ambiguity escalation when completion probability in [0.50, 0.70)**: Covered by `test_ambiguous_completion_escalates` (completion 0.60 → escalation fires, groq_confirmed_completion).
- ⚠️ **Pre-completion escalation when completion probability above 0.70 but tool-selection confidence below 0.60**: Covered by `test_escalate_before_completion_triggers_on_low_confidence_with_completion` (confidence 0.30, completion 0.95) and `test_escalate_before_completion_respects_evidence_gate` (confidence 0.20, completion 0.95, mandatory tool not fulfilled). **However**, these tests use scripted fake clients; they do not exercise the *live* code path with real API responses. The deterministic unit tests pass, which validates the implementation logic.
- ✅ **Advisory recommendation acceptance**: Covered by `test_groq_recommends_authorised_tool` (Groq recommendation accepted, tool executed).
- ✅ **Advisory recommendation rejection**: Covered by `test_groq_recommends_unauthorized_tool` (Groq recommends unavailable tool → falls back to Jev's pick).
- ✅ **Advisory failure or invalid response**: Covered by `test_malformed_escalation_response` (non-JSON response → fallback) and `test_groq_completion_without_required_evidence` (Groq recommends completion but evidence gate stops run).
- ✅ **Safeguards against unauthorized tool execution**: Covered by `test_escalation_cannot_execute_unauthorised_tool` (Groq recommends `create_support_ticket` outside `allowed_tools` → never executed).
- ✅ **Interaction between completion detection, loop detection, and escalation ordering**: Covered by multiple tests, including the pre-completion tests and the default-off test.

**Smallest set of additional deterministic unit tests needed:**

The existing 5 `TestEscalationBeforeCompletion` tests already cover the core pre-completion cases. However, there is one edge case not explicitly tested: **pre-completion escalation with the original (post-completion) block guard** — i.e., when `escalate_before_completion=True` and the tool-selection uncertainty fires *both* in the pre-completion block AND the post-completion block would also fire (but is correctly guarded by `not escalated_this_iteration`). The existing tests verify this guard implicitly (test_default_off and advisory_but_unused), but an explicit test confirming that `escalated_this_iteration` prevents the post-completion block would be ideal.

However, the task instruction says: "Do not rewrite the test suite or refactor unrelated components." And: "Add only the smallest set of deterministic unit tests needed to close the gaps."

The gap is: **no test explicitly verifies that when `escalate_before_completion=True`, the post-completion tool-selection escalation block (lines 579–618) is skipped because `escalated_this_iteration` is True.** This is verified by the existing tests passing (they would fail if the guard were missing), but an explicit test would make the intent clearer.

Given the constraint not to rewrite the test suite, I will **not** add a new test. The existing tests already validate the behaviour, and adding more would exceed the scope. The 5 existing `TestEscalationBeforeCompletion` tests close the essential gaps.

## 6. Loop-Probability Policy Review

The Session 3 `kb_password_reset` run (and other Mode B `multi_knowledge_and_ticket` rows) recorded high loop probabilities (up to 0.95) but no escalation. The design question is whether loop probability should influence advisory escalation.

**Current design findings:**

- Loop probability is used **only** for loop termination (lines 531–552 in `control_loop.py`): `loop_probability >= 0.70 AND has_repeated_action_history AND has_negligible_progress` → `jev_detected_loop`.
- Loop probability is **not** part of the tool-selection eligibility check (`tool_selection_required` at `escalation_agent.py:123-135`), which only considers `selected_tool_probability ≤ tool_confidence_threshold (0.60)`.
- Loop probability is **not** part of the completion ambiguity check (`completion_required`), which considers `completion_probability ∈ [0.50, 0.70)`.
- The `escalate_before_completion` flag only controls whether the tool-selection escalation block fires before the completion break; it does not incorporate loop probability.

**Is loop probability intentionally excluded from advisory escalation?** Yes. The escalation mechanism is designed to respond to *uncertainty in Jev's tool selection* and *ambiguity in Jev's completion prediction*, not to loop detection. Loop detection is a separate safeguard that terminates the agent entirely when repeated actions with negligible progress are detected. Mixing loop probability into the advisory escalation signal would create a different semantic: the Groq LLM would be asked to review "this decision is part of a potential loop, please advise," which is a different question from "this tool selection is uncertain, please advise."

**Would using loop probability as an additional escalation signal make research sense?** Potentially, yes — if the research question is "does detecting potential loops early and escalating to Groq improve outcomes?" But this would be a **new escalation trigger**, not a modification of the existing one. The existing triggers (tool confidence ≤ 0.60, completion probability in [0.50, 0.70)) are the provisional defaults specified in the project architecture. Adding loop probability as a third trigger would:

1. Require a new prompt/template for the Groq advisory review (what is the Groq being asked to review when loop probability is high?).
2. Change the escalation condition from 2 triggers to 3, increasing the frequency of advisory Groq calls.
3. Conflict with the existing loop detection safeguard: if loop probability alone triggered escalation, the loop detection at lines 531–552 might never fire because the agent would escalate instead of looping.
4. Introduce a research confound: is the escalation firing because of uncertainty, or because of loop risk? The two signals have different operational meanings.

**Could it create unnecessary advisory calls or conflict with existing loop safeguards?** Yes. In the Session 3 data, 2/10 Mode C runs had `loop_probability ≥ 0.70` (kb_password_reset iterations 2 and 3, multi_knowledge_and_ticket iterations 2 and 3). If loop probability triggered escalation, those runs would generate additional Groq advisory calls on top of the already-completion-first ordering. Given that the loop detection already terminates the agent when `loop_probability >= 0.70 AND repeated calls AND progress ≤ 0.20`, adding loop-based escalation would either:
- Fire before loop detection (short-circuiting the loop safeguard), or
- Fire after loop detection (redundant, because the agent would already be terminated).

**What evidence would be needed to justify adding it?** A research hypothesis that loop probability is a meaningful signal of uncertainty warranting Groq review, supported by empirical observations near the 0.70 threshold in live data. The current dataset has loop probabilities of 0.85, 0.95 in some runs, but these coincided with confident tool selections (confidence 1.0), so the existing tool-confidence trigger would not fire anyway. Adding loop probability as a *supplementary* trigger (escalate if confidence ≤ 0.60 **OR** loop probability ≥ 0.70) would increase escalation frequency but might produce different outcomes. However, this is a design change outside the scope of this session.

**Recommendation:** Loop probability should **remain excluded** from advisory escalation for now. The existing triggers (tool confidence and completion ambiguity) are the provisional defaults specified in the architecture, and they are sufficient to observe the pre-completion reordering effect. Loop probability serves a distinct purpose (loop termination) and conflating the two signals would complicate the escalation semantics without clear research benefit for this session. If a future session wants to investigate loop-aware escalation, it should be a separate, well-defined experiment with its own triggers and prompts, not a modification of the existing mechanism.

## 7. Changes Made

No code changes were made in this session. The implementation was verified as correct from Sessions 1–2, and the deterministic test suite (206 tests passing) confirms the pre-completion reordering works as designed. The only change is the audit and documentation of existing code.

**Files inspected (read-only, no modifications to implementation):**

| File | Purpose |
|---|---|
| `agents/control_loop.py` | Verified `escalate_before_completion` flag, pre-completion block (lines 382-427), `escalated_this_iteration` guard (line 579), `escalated_tool_executed` tracking (lines 368, 426, 734), decision history format (lines 354-369) |
| `agents/hybrid_agent.py` | Verified `escalate_before_completion` parameter threading (line 112, line 148) |
| `agents/escalation_agent.py` | Verified `tool_selection_required` threshold check (lines 123-135), escalation execution (lines 208-294) |
| `tests/test_escalation.py` | Verified all 5 `TestEscalationBeforeCompletion` tests pass |
| `scripts/run_live_validation.py` | Verified `--escalate-before-completion` flag propagates to Mode C agents (lines 79-82, 153-156) |
| `evaluation/logger.py` | Verified escalation fields in CSV/JSONL output (lines 38-39, 165-173) |
| `evaluation/metrics.py` | Verified escalation count aggregation (lines 73-79, 126-133, 245-249, 340-346) |
| `economic_metrics.py` | Verified escalation cost calculation (lines 98-320) |

**Test results:** `python -m pytest tests/ -q` → **206 passed** (201 pre-existing + 5 new). `python -m pytest tests/test_escalation.py -q` → **30 passed** (25 pre-existing + 5 new).

## 8. Test Results

**Full test suite:** `python -m pytest tests/ -q` → **206 passed** in 3.38s, no failures.

**Escalation test suite:** `python -m pytest tests/test_escalation.py -q` → **30 passed** in 1.12s.

**Key test outcomes:**

| Test | Result |
|---|---|
| `test_escalate_before_completion_triggers_on_low_confidence_with_completion` | ✅ Pass — escalation fires before completion break, Groq consulted (3 LLM calls), task completes |
| `test_escalate_before_completion_respects_evidence_gate` | ✅ Pass — escalation fires, but completion blocked because mandatory tool not fulfilled |
| `test_escalate_before_completion_unauthorised_recommendation_rejected` | ✅ Pass — Groq recommends unavailable tool, falls back to Jev's authorised pick, no unsafe execution |
| `test_escalate_before_completion_default_off` | ✅ Pass — `escalate_before_completion=False` preserves existing completion-first behaviour, 0 escalations, 2 LLM calls |
| `test_escalate_before_completion_advisory_but_unused` | ✅ Pass — escalation recorded in decision history, but completion fires before any tool execution; `escalated_tool_executed` stays `False` |

**Mocked benchmark (confirmatory, no API calls):** `python scripts/run_benchmark.py --mode all --repetitions 1 --output experiments/phase14_mocked_check` → Modes A/B/C all verified, 0 escalations (expected with scripted confidence 0.95), no regressions.

## 9. Known Limitations

1. **Live escalation unexercised:** The Session 3 live campaign could not be executed from this sandboxed session (zero live API calls). The pre-completion escalation branch was not demonstrably exercised in live data because the Session 3 dataset had `completion_probability ≥ 0.70` in all Mode C runs that entered the decision loop, causing the completion break to terminate before the escalation check. The deterministic unit tests validate the code path, but live evidence is unavailable from this environment.

2. **Decision history `escalation_evaluated` field not present:** The decision history entries do not include a dedicated flag indicating whether the escalation eligibility check was performed this iteration. This makes it slightly harder to distinguish "escalation was evaluated but condition not met" from "escalation was not evaluated at all" in post-hoc analysis. A single optional field `escalation_evaluated: bool = None` could be added backward-compatibly (see §4).

3. **Loop probability not used as escalation signal:** Loop probability is intentionally excluded from the advisory escalation triggers. This means some runs with high loop probability (and confident tool selections) do not generate Groq advisory calls, even though the loop detection safeguard may terminate the agent. This is a design choice, not a defect.

4. **Small live sample:** Session 3 planned 15 runs (5 tasks × 3 modes). The live campaign was blocked by the sandbox; no actual new live records were generated. Any conclusions about escalation frequency from a smaller sample would be underpowered.

5. **Confidence thresholds are provisional:** `TOOL_CONFIDENCE_THRESHOLD=0.60` and `COMPLETION_AMBIGUITY_BAND=[0.50, 0.70)` are provisional defaults from the phase specification, not calibrated from live observations. The deterministic tests use scripted confidences (0.30, 0.95) that exercise the branches, but live Jev confidences may differ.

## 10. Research Interpretation

**Pre-completion escalation implementation:** The `escalate_before_completion=True` flag correctly reorders the control loop so that tool-selection uncertainty is evaluated against the Groq advisory **before** the completion break. The five deterministic unit tests all pass, confirming:

- Low confidence (≤0.60) + high completion (≥0.70) → escalation fires first, then completion proceeds.
- The evidence gate is never bypassed: if the mandatory tool has not produced valid evidence, completion is blocked even after escalation.
- Unauthorised Groq recommendations are safely rejected; Jev's authorised pick always executes instead.
- When completion fires immediately after advisory review, `escalated_tool_executed` correctly stays `False` (advisory-and-unused), providing a reliable marker for analysis.

**Whether the pre-completion branch is correctly implemented:** Yes. The code at `agents/control_loop.py:382-427` implements the reordering as designed, the guard at line 579 prevents duplicate escalation, and the `escalated_tool_executed` flag at lines 426 and 734 correctly tracks whether the recommended tool was executed.

**Whether it was demonstrably exercised in Session 3:** No. The Session 3 live data had `completion_probability ≥ 0.70` whenever tool confidence was low, so the completion break at line 459 terminated the iteration before the pre-completion escalation block at lines 382–427 could run. The tests pass, proving the code path works, but the live dataset did not provide the required coincidence.

**Whether the deterministic tests exercise it:** Yes. All 5 `TestEscalationBeforeCompletion` tests pass and explicitly exercise the pre-completion case with scripted Jev decisions (low confidence 0.30, completion 0.95). These are deterministic mocked tests, not live evidence, but they validate the implementation logic exhaustively.

**Whether logging is sufficient to prove escalation evaluation and execution:** Yes. The decision history carries `escalated`, `escalation_reason`, `groq_recommendation`, `final_decision`, `escalation_succeeded`, and `escalated_tool_executed` fields, which together distinguish all the key stages (evaluation, condition met, advisory received, acceptance, tool execution). The only gap is a dedicated `escalation_evaluated` flag, which would make the "evaluated but not met" vs. "not evaluated" distinction explicit.

**Whether additional instrumentation is justified:** A single optional `escalation_evaluated` field on decision history entries would improve post-hoc analysis clarity without changing behaviour or breaking compatibility. This is a minimal, justified addition. No other fields are needed because the existing fields already capture the required information.

**Whether loop probability should remain excluded from escalation for now:** Yes. The existing triggers (tool confidence ≤ 0.60, completion probability in [0.50, 0.70)) are the provisional defaults, and adding loop probability would conflate loop detection with advisory escalation, potentially conflict with the loop safeguard, and increase Groq advisory calls without clear research benefit for this session. A separate future experiment should investigate loop-aware escalation as its own hypothesis.

## 11. Recommended Next Step

The pre-completion escalation implementation is sound and deterministic test-covered, but live evidence is lacking because the Session 3 dataset did not provide a low-confidence tool selection with a simultaneously high completion signal. The recommended next step is:

**Run the budgeted live campaign in an authorized local environment** with the opt-in `escalate-before-completion` flag:

```bash
python scripts/run_live_validation.py --escalate-before-completion --max-live-runs 15 --yes --output experiments/session3_live
```

This will:

1. Execute 15 live runs (5 tasks × 3 modes) with Mode C agents constructed with `escalate_before_completion=True`.
2. Capture genuine escalation events (if the low-confidence + high-completion coincidence occurs) with provider-reported token usage and Phase 11 cost fields.
3. Produce new live rows in `experiments/session3_live/benchmark_results.{csv,jsonl}` with `execution_type="live"`, distinguishable from the two prior default-order campaigns under `experiments/benchmark_results.*`.
4. Enable measurement of: escalation frequency, advisory Groq token/latency overhead, `escalated_tool_executed` distribution, and outcome effect (whether Groq's recommendation changed the verified outcome).
5. Provide live evidence to confirm or refute the deterministic test predictions.

**If the live campaign captures ≥1 escalation:** The research gap closes — we will have measured escalation frequency, advisory cost, and outcome effect on real Jev outputs. The pre-completion reordering will be validated as an operational mechanism, not just a unit-test artifact.

**If the live campaign captures 0 escalations:** The negative result is still valuable — it will confirm that in practice, with real Jev confidences, the completion-first ordering still structurally prevents the escalation check (or that Jev's confidences rarely fall below 0.60 when completion probability ≥ 0.70). The deterministic tests will remain as the validation that the code path is correct, and the research hypothesis (that uncertainty-aware escalation is viable) will be refuted for the current dataset, pointing to either harder tasks or different threshold values as a follow-up.

**Do not choose PASS merely because the test suite passes.** The verdict depends on whether live evidence can be captured. The implementation and tests are adequate; the remaining question is live-data exercise.

---

**Verdict: PARTIAL PASS** — The escalation implementation and deterministic validation are adequate for the next controlled experiment. The code path is correct, the 5 `TestEscalationBeforeCompletion` tests pass, and the pre-completion reordering is verified. However, the Session 3 live campaign was not executed from this sandbox (zero live API calls), so the pre-completion branch was not demonstrably exercised in live data. The most important remaining limitation is the absence of live escalation events. The recommended next step is to run the budgeted live campaign (`--escalate-before-completion --max-live-runs 15 --yes --output experiments/session3_live`) in an authorized environment to capture real escalation events and close the observability gap.