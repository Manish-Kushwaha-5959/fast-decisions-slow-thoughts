# Day 1 — Codebase Audit

Project: *Fast Decisions, Slow Thoughts: A Hybrid LLM + System One (Jev) Architecture for Cost-Efficient AI Agents*

Audit date: 2026-12-14 (Day 1, Phase 1). Method: static inspection of source and tests only.
No source code was modified, no experiment dataset was modified, no live API calls were made.
Line citations are to the working tree as inspected on this date. Anything not inspectable is
labelled **Unverified**.

> Pre-existing working-tree state at audit start (not created by this audit, not touched):
> `experiments/benchmark_results.csv` and `.jsonl` modified (+34/+30 lines vs HEAD),
> `app_v3.py` untracked. A human must decide the disposition of those rows before any new
> campaign (see §7).

---

## 1. Repository structure and important files

| Area | File(s) | Responsibility |
|---|---|---|
| Mode A (LLM-only) | `agents/baseline_agent.py` (`BaselineAgent.run`, line 148) | Single LLM loop: LLM chooses action, tool, arguments, and completion each iteration. |
| Mode B/C control | `agents/control_loop.py` (`ControlLoop.run`, line 246) | Jev-driven loop: Jev picks next tool / completion / loop; LLM only generates arguments. Hosts evidence gate, allowed-tools check, repeated-call guard, iteration cap. |
| Mode B/C agent | `agents/hybrid_agent.py` (`HybridAgent.run`, line 303; `_validate_task_specification`, line 177) | LLM planning + specification validation, then `ControlLoop`, then LLM final response. `enable_escalation=False` ⇒ Mode B, `True` ⇒ Mode C (line 140). |
| Mode C escalation | `agents/escalation_agent.py` (`EscalationAgent`, line 47) | Advisory Groq reviews of uncertain Jev decisions; controller retains authority. Thresholds at lines 123/137. |
| Prompts | `agents/prompts.py` | Baseline system prompt (line 4), hybrid planning (99), argument (221), final (270), escalation tool (310) / completion (385) prompts. |
| Tools | `tools/registry.py`, `tools/knowledge_base.py`, `tools/service_status.py`, `tools/ticket_manager.py` | Shared registry (3 simulated tools), argument-shape validation in `execute` (registry line 78), deterministic local simulations, in-memory ticket state with `reset_state`. |
| LLM client | `models/llm_client.py` (`GroqLLMClient`) | Groq chat client; temperature/tokens from `config/settings.py`. |
| Jev client | `models/jev_client.py` (`JevClient.evaluate_state`) | TypeSafe System One: Choice (next tool), Noul ×2 (complete, loop), Score (progress 1–5). Raises `JevClientError`. |
| Independent verification | `evaluation/task_verifier.py` (`TaskVerifier.verify`, line 287) | Post-hoc deterministic verification from tool-call evidence + task rules; deliberately does **not** import agent evidence code (lines 19–21). |
| Metrics | `evaluation/metrics.py` (`extract_run_metrics` 153, `summarize_runs` 277); `evaluation/economic_metrics.py` | Provider-separated token/latency/escalation extraction; estimated-cost accounting (`create_task_metrics_from_execution`, line 246). |
| Storage | `evaluation/logger.py` (`ExperimentLogger.log`, line 115) | Append-only CSV (41-field schema `CSV_FIELDS`) + JSONL with full raw execution under `experiments/`. |
| Benchmark runner | `scripts/run_benchmark.py` (`BenchmarkRunner`, line 329) | Mocked (deterministic fakes) and opt-in live paths; verifies and logs every run. `_run_live` line 295. |
| Live campaign | `scripts/run_live_validation.py` | Budgeted live A/B/C; sole caller that can enable `escalate_before_completion`. |
| Single-run scripts | `scripts/run_baseline.py`, `scripts/run_hybrid.py`, `scripts/demo_mode_c.py`, `scripts/smoke_test_mode_c.py` | Manual/demo runs; print results, no verification/logging (run_baseline/run_hybrid). |
| Tasks | `data/tasks.json` (`hybrid_agent_benchmark_v1`, 10 tasks) | Shared task definitions incl. `verification` blocks (required/forbidden tools, response contains/excludes). |
| Config | `config/settings.py`, `config/pricing.py` | Env-driven model/temperature/thresholds (`TOOL_CONFIDENCE_THRESHOLD` etc.). Pricing contents: **Unverified** (only referenced for `pricing_version` stamping). |
| Dashboard (Streamlit) | `app.py` (≈1,600 lines) | Loads canonical `experiments/benchmark_results.*` + `experiments/post_phase11_mocked/`, tags `dataset`. |
| Dashboard (API+React) | `app/api/` (FastAPI), `frontend/` (React) | Read-only API over the same experiment dirs (`app/api/config/paths.py`); React frontend. **Not modified per constraints; loading logic only spot-checked.** |
| Tests | `tests/test_agents.py`, `test_hybrid_agent.py`, `test_escalation.py`, `test_phase7.py`, `test_tools.py`, `test_economic_metrics.py`, `test_logging_economic.py`, `tests/backend/*` | 297 test functions total (206 core + 91 backend, counted statically; suite not re-run in this audit). |

Untracked `app_v2.py`/`app_v3.py` exist at repo root; `app_v3.py` was **not inspected** (Unverified).

## 2. Actual execution flow per mode

### Mode A — `BaselineAgent.run` (`agents/baseline_agent.py:148`)
1. `registry.reset_state()`; system prompt lists **all registered tools** (`get_llm_tool_schemas()`).
   No planning/specification step.
2. Loop `range(max_iterations)` (default 5): one LLM call per iteration returns JSON
   `{action: tool_call|final, ...}` — the LLM selects tool, arguments, continuation, completion.
3. `final` + non-empty text ⇒ `success=True`, `termination_reason="llm_decided_complete"` (lines 227–241).
   No evidence check. Invalid action type ⇒ corrective prompt and retry (consumes an iteration);
   unparseable JSON ⇒ terminate `invalid_llm_response`. Unknown/bad tool ⇒ registry error recorded,
   fed back to LLM (lines 277–299).
4. Loop exhaustion ⇒ `maximum_iterations_reached`, `success` stays `False`, but a best-effort
   final response is synthesized from gathered results (lines 343–359).

### Mode B — `HybridAgent(enable_escalation=False)` + `ControlLoop`
1. LLM planning call → `{plan, task_specification}`; `_validate_task_specification` (hybrid_agent.py:177)
   requires exactly 5 fields, registered/non-duplicate `allowed_tools`, `required_tools ⊆ allowed_tools`,
   and — if `create_support_ticket` is allowed — an explicit ticket request in the user text
   (regex, lines 274–288). Any failure ⇒ `planning_error`, no tools executed.
2. `ControlLoop.run` (control_loop.py:246): each iteration calls Jev `evaluate_state` first
   (loop runs `range(max_iterations + 1)`), then deterministic gates in order:
   completion+evidence (462) → completion-without-evidence termination (470) →
   Jev loop detection (549) → tool-call cap (562) → authorised-tool check (571) →
   LLM argument generation (644; failure terminates `argument_generation_error`) →
   repeated-call guard (684; stops *before* executing a 3rd identical call) → registry execution (704).
3. LLM final-response call; `success = loop.success and final_response.strip()` (hybrid_agent.py:467).
   Jev error ⇒ canned failure response, no final call (line 406).

### Mode C — Mode B + `EscalationAgent`
- Tool-selection uncertainty (`prob ≤ 0.60`, escalation_agent.py:123) and completion ambiguity
  (`[0.50, 0.70)`, line 137) trigger advisory Groq reviews. Recommendations are re-validated:
  tool must be in allowed set (escalation_agent.py:264–270); completion accepted only if Groq says
  true **and** required-tools evidence gate passes (control_loop.py:515–537). Jev retains authority.
- `escalate_before_completion=True` additionally evaluates tool uncertainty *before* the completion
  break (control_loop.py:387). Default `False`. In the default ordering, tool escalation is
  unreachable whenever `completion_probability ≥ 0.70` because the loop breaks first.
- Wiring: only `scripts/run_live_validation.py:153` can enable it. `BenchmarkRunner` never passes it
  (`scripts/run_benchmark.py:350`, mocked path 281–292), and no CLI flag exists. The flag is **not
  recorded** in logged rows.

## 3. Safeguard comparison (actual implementation)

Legend: ✅ enforced in code path · ⚠️ prompt-only/partial · ❌ absent · — not applicable by design.

| Safeguard | Mode A | Mode B | Mode C | Identical where shared? |
|---|---|---|---|---|
| Specification validation (`_validate_task_specification`) | ❌ no spec exists | ✅ hybrid_agent.py:177, pre-loop | ✅ same | n/a — A missing entirely |
| Allowed-tool filtering | ⚠️ prompt lists all tools; any registered tool executable; unknown tool errors via registry | ✅ spec `allowed_tools` subset passed to Jev; selection checked pre-execution (control_loop.py:571) | ✅ + escalation rec restricted to allowed (escalation_agent.py:267) | No — A has no filtering |
| Explicit ticket authorisation | ⚠️ prompt: “unless user requests it or task clearly requires it” (prompts.py:49) | ✅ deterministic regex gate in spec validation (hybrid_agent.py:274) | ✅ same | No — B/C deterministic, A soft prompt |
| Evidence-based completion gate | ❌ LLM `final` accepted on non-empty text (baseline_agent.py:235); even after tool error (see `test_agents.py:107`) | ✅ `completion ≥0.70` **and** all `required_tools` have valid evidence (`_has_valid_evidence` control_loop.py:133); Jev-complete-without-evidence terminates failed (470) | ✅ same gate also guards Groq-confirmed completion (515) | No — A missing |
| Repeated-call guard | ⚠️ prompt line only (“Do not repeat…”, prompts.py:46) | ✅ signature count `> max_identical_calls=2` stops before execution (control_loop.py:684–698) | ✅ same | No — A missing |
| Jev loop detection | — | ✅ `loop_prob ≥0.70` + ≥2 calls + progress/5 ≤0.20 (549–553) | ✅ same | Jev-specific by design |
| Max iteration limit | ⚠️ `range(5)` counts **LLM decisions** incl. `final` and invalid-action retries (baseline_agent.py:184) | ✅ tool calls capped at 5 checked at 562; loop `range(6)` gives a 6th Jev evaluation/completion check after 5 tools | ✅ same | **Different semantics** (see §5.1) |
| Argument validation | ✅ shared `ToolRegistry.execute` (registry.py:78): missing/unexpected keys rejected. Non-dict args coerced to `{}` first (baseline_agent.py:267) | ✅ same registry; but argument-generation/parse failure **terminates** the run (control_loop.py:676–682) | ✅ same | Registry layer identical; error handling differs |
| Independent task verification | ✅ `TaskVerifier` post-hoc in `BenchmarkRunner.run_task` (run_benchmark.py:401) for all modes | ✅ same | ✅ same | **Yes — shared.** Verifier evidence copy is intentionally independent (task_verifier.py:40) |
| Escalation (uncertainty review) | — | — | ✅ exclusive | Mode-C-specific by design |
| Tool-selection / completion / progress decisions | LLM (each iteration) | Jev | Jev (+advisory LLM) | Treatment definition — do not equalise |

Thresholds: Jev completion/loop `0.70`, `max_identical_calls=2`, progress divisor 5 with `≤0.20`
cut-off are hard-coded `ControlLoop.__init__` defaults (control_loop.py:59–64), **not** env config.
Escalation thresholds come from settings/env with duplicated defaults in `escalation_agent.py:24–26`.

Edge cases in B/C worth knowing: empty `required_tools` ⇒ evidence gate vacuous (control_loop.py:216);
empty `allowed_tools` ⇒ immediate `success=True`/`no_tool_execution_required` (291–294);
`required_tools` are planner-chosen at runtime (mocked runner scripts them = `expected_tools`,
run_benchmark.py:213–222), so gate strictness varies with planner output — inherent to B/C treatment,
absent in A.

## 4. Experimental fairness problems (prioritised)

1. **Mode A lacks three deterministic safeguards B/C have** (spec/allowed-tools, evidence gate,
   repeated-call guard) plus the ticket-authorisation gate. Its only protections are prompt text.
   This is the central fairness defect the Day-1 plan addresses. Direction of bias: A is handicapped
   on *verified* outcomes (verifier checks required-tool evidence/forbidden tools identically), but
   A's `agent_reported_success` is inflated (see `test_agents.py:107–135`: unknown-tool error then
   `final` ⇒ `success=True`). Metrics keep the two separate (`evaluation/metrics.py`), which mitigates
   but does not remove the in-loop asymmetry.
2. **Iteration-budget semantics differ.** A spends budget on the `final` decision and on invalid-action
   retries: a task needing 5 tool calls can never emit `final` within budget. B/C cap *tool calls* at 5
   and get a 6th Jev evaluation that can declare completion after the 5th tool. Nominal `max_iterations=5`
   is not the same budget. Also `iterations` metrics therefore measure LLM decisions (A) vs Jev
   evaluations (B/C) — not directly comparable as “effort”.
3. **Error-handling asymmetry.** A retries on invalid action (consuming budget) and terminates on invalid
   JSON; B/C terminate on argument-generation failure with no retry; tool errors continue in both but
   feed different deciders next iteration. Acceptable as treatment difference only if budget semantics
   (point 2) are fixed.
4. **Mode C cost double-count.** `ControlLoop` already records real escalation-review tokens into LLM
   totals (`_record_escalation_usage`), then `EconomicMetricsCalculator._calculate_escalation_cost`
   (economic_metrics.py:304–320) adds a synthetic 10-in/5-out tokens per escalation on top. Mode C
   estimated cost is systematically overstated (small, but one-directional).
5. **`escalate_before_completion` is campaign-dependent and unrecorded.** Live-validation campaigns with
   the flag are a different Mode C than benchmark-runner campaigns; logged rows cannot distinguish them.
6. **Mocked runner ignores configured budget.** `_run_mode_a_mocked`/`_run_modes_bc_mocked` hard-code
   `max_iterations=5` (run_benchmark.py:273, 286); `--max-iterations` affects only the live path.
   Mocked scripts are also constructed to succeed, so mocked results validate plumbing only.
7. **Minor:** `summarize_runs` overwrites per-iteration `escalation_frequency` with per-run value
   (metrics.py:407–426). Cosmetic; fix opportunistically.

Shared correctly today: same tasks/verifier rules for all modes in `BenchmarkRunner` and
`run_live_validation.py`; same registry/tools/state reset; same Groq client/settings when live;
provider-separated token accounting with Mode A Jev fields `None` (never 0). Standalone scripts
(`run_baseline.py`, `run_hybrid.py`) bypass verification/logging entirely — experiments must not be
sourced from them.

## 5. Data integrity observations

Inventory (read-only count, 2026-12-14):

| Dataset | Rows | Schema |
|---|---|---|
| `experiments/benchmark_results.*` (canonical) | 120 | ⚠️ **Mixed:** 28-col header, 60 rows × 28 cols + 60 rows × 41 cols |
| `experiments/demo_mocked/` | 30 (10/mode, all verified) | 28 cols |
| `experiments/post_phase11_mocked/` | 30 (10/mode, all verified) | 41 cols |
| `experiments/session2_audit_check/` | 30 | 41 cols |
| `experiments/session3_live/` | 15 | 41 cols |
| `experiments/session5_live/` | 15 | 41 cols |
| `experiments/live/*.bak`, `results.csv` (3 rows), `experiment_logs.jsonl` (1 line) | legacy | predate Phase 7 schema |

- **Logger schema-drift bug (confirmed):** `ExperimentLogger._append_csv` writes the header only when
  the file is empty/new and always writes `CSV_FIELDS` (now 41) columns (logger.py:81–101). Appending
  Phase-11 rows to the older 28-column canonical CSV corrupted column alignment. JSONL (120 lines,
  keyed records) is unaffected. The canonical CSV must not be appended to again.
- **No implementation/config versioning in rows.** `logger.py` stores mode/task/execution_type/pricing
  version, but nothing identifies *which agent implementation* produced a Mode A row.
  `DATASET_VERSION` in run_benchmark.py:61 is never written. Old-A vs safeguarded-A rows would be
  indistinguishable in one file — the Day-1 plan fixes this by campaign directory + stamped fields.
- `mode` is stored as `A|B|C` with `execution_type mocked|live`; mocked and live are separable.
  Dashboard (`app.py`, `app/api/config/paths.py`) tags canonical/post_phase11/demo/live datasets;
  a new campaign directory will need an explicit loader entry later (out of Day-1 scope).
- Working tree already contains uncommitted appends to the canonical files (see header note).

## 6. Existing test coverage

206 core tests: `test_agents.py` (7, Mode A incl. the success-after-error behaviour above),
`test_hybrid_agent.py` (32: spec validation, ticket gate, evidence gate, repeated-call, unauthorised
selection), `test_escalation.py` (30: thresholds, fallbacks, `escalate_before_completion` on/off),
`test_phase7.py` (67: verifier/benchmark), `test_tools.py` (13), `test_economic_metrics.py` (46),
`test_logging_economic.py` (11). Backend API tests: 91 across `tests/backend/`.
Coverage gap directly relevant to Day 1: **no Mode A safeguard tests exist** (there were no safeguards);
several `test_agents.py` expectations encode the current unsafe behaviour and must be updated deliberately.

## 7. Limitations and uncertainties

- Live behaviour is **Unverified**: no API calls made (per constraints; this sandbox also blocks
  provider-config access). All live-path conclusions are from code reading.
- `config/pricing.py` internals and `app_v3.py`: not inspected — **Unverified**.
- Documentation in `docs/`/`documentations/` was treated as untrusted and not used as evidence.
- Whether live planners emit empty `required_tools`/`allowed_tools` for benchmark tasks: **Unverified**
  (would make B/C evidence gate vacuous / instant-success path reachable).
- Effect sizes (how often A currently violates forbidden-tool/evidence rules live): **Unverified** —
  canonical live rows show Mode A 13 verified / 1 failed / 6 unverifiable, but unverifiable ≠ safeguard
  violation and must not be over-interpreted.
