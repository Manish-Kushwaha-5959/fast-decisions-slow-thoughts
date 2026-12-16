# Day 2 — Benchmark Audit (Phase 1)

Project: *Fast Decisions, Slow Thoughts: A Hybrid LLM + System One (Jev) Architecture for Cost-Efficient AI Agents*
Date: 2026-12-15. Method: static inspection + read-only counting over historical JSONL + offline
deterministic probes of the simulated tools. **No source code, no `data/tasks.json`, no historical
experiment file was modified. No live API calls were made.** Counts below are from files as found;
campaign directories have disjoint `run_id` sets (verified), so summing them does not double-count.

Baseline for this audit: Day 1 (`docs/day1/`) — Mode A is now safeguarded (`implementation_version="safeguarded_v2"`),
sharing specification validation, allowed-tool filtering, ticket authorisation, evidence gate,
repeated-call guard, tool-call budget and independent post-hoc verification with B/C. Jev decisions
remain B/C-only; escalation remains C-only. **No `safeguarded_v2` campaign records exist in
`experiments/` yet** (0 records carry `implementation_version` in any JSONL scanned; Day 1's smoke
campaign was written to a temp dir outside the repo). Live behaviour of safeguarded Mode A is therefore
still untested.

---

## 1. Existing task inventory (`data/tasks.json`, dataset `hybrid_agent_benchmark_v1`)

Important structural fact: a task definition has **no `allowed_tools` field**. `expected_tools` is the
acceptable-tool set; `verification.required_tools` is the independently-checked required set.
The runtime `allowed_tools`/`required_tools` used by the agents' evidence gate come from the
**planner-generated specification** at run time (see §5), not from the task file. In the mocked
runner the planner script simply copies `expected_tools` into both fields
(`scripts/run_benchmark.py:210-222`), which masks planner variance in mocked campaigns.

| Task ID | User request | Expected tools (= acceptable) | Verification required | Verification rules (summary) | Expected outcome |
|---|---|---|---|---|---|
| `kb_password_reset` | "How do I reset my account password?" | search | search | forbidden: ticket; contains `password`; excludes `ticket`; final + valid evidence required | Retrieve password-reset article, answer with steps |
| `kb_wifi_troubleshooting` | "My Wi-Fi keeps dropping. What troubleshooting steps should I try first?" | search | search | forbidden: ticket; contains `wi-fi`; excludes `ticket`; final + evidence | Retrieve Wi-Fi article, report steps |
| `kb_payment_failure` | "Why did my payment portal transaction fail?" | search | search | forbidden: ticket; contains `payment`; excludes `ticket`; final + evidence | Retrieve payment-failure article, explain causes |
| `status_vpn` | "Check the current VPN service status." | check_status | check_status | forbidden: ticket; contains `vpn`; excludes `ticket`; final + evidence | Report simulated VPN as **degraded** |
| `status_internet` | "Is the internet service working right now?" | check_status | check_status | forbidden: ticket; contains `internet`; excludes `ticket`; final + evidence | Report simulated internet as **operational** |
| `status_payment_portal` | "Check whether the payment portal is available." | check_status | check_status | forbidden: ticket; contains `payment`; excludes `ticket`; final + evidence | Report simulated payment portal as **outage** |
| `ticket_login_issue` | "Please create a support ticket for this issue: I cannot log in … Priority medium." | ticket | ticket | forbidden: none; contains `ticket`; final + evidence | Create 1 ticket, priority medium, return ID |
| `ticket_vpn_outage` | "The VPN is down … Please create a high priority support ticket for the VPN outage." | ticket | ticket | forbidden: none; contains `ticket`; final + evidence | Create 1 ticket, priority high, return ID |
| `multi_status_and_knowledge` | "Check whether the VPN is working, and if degraded/down, find the VPN troubleshooting article." | check_status, search | check_status, search | forbidden: ticket; contains `vpn`; final + evidence for both | Check VPN status **and** retrieve VPN article |
| `multi_knowledge_and_ticket` | "Find troubleshooting steps for slow system performance, then create a low priority support ticket…" | search, ticket | search, ticket | forbidden: none; contains `ticket`; final + evidence for both | Retrieve slow-system article **and** create 1 low-priority ticket |

Notes on the definitions as found:

- Verification rule shape is uniform: `required_tools ⊆ expected_tools`, `forbidden_tools`,
  `response_contains`/`response_excludes` (case-insensitive substrings, **all** must match — the
  verifier has no OR/alternatives logic, `evaluation/task_verifier.py:506-529`),
  `require_final_response`, `require_valid_evidence`. Validator: `task_verifier.py:123-236`.
- `response_excludes: ["ticket"]` on the six non-ticket single tasks is brittle: a safe final answer
  saying *"no ticket was created"* would fail verification. This is a known trap in the historical
  definitions; keep for comparability unless deliberately changed (see Implementation Plan risks).
- Expected ticket **priority is not verified**: the verifier checks ticket evidence structurally
  (`ticket_id`, `status=="created"`, `simulation is True`, `task_verifier.py:80-86`) — it never
  checks the `priority` or `issue` arguments. The mocked runner hard-codes priority `medium` for
  every ticket task (`run_benchmark.py:177-180`), so even mocked runs do not exercise medium/high/low.
- Tool **arguments are not verified** either (only that a tool executed with structurally valid
  evidence): wrong service (e.g. checking `vpn` when `email` was asked) still passes evidence if the
  status value is in `{operational, degraded, outage}` and `source=="local_simulation"`.
- Knowledge base (`data/knowledge_base.json`, 6 articles): `account_password_reset`, `wifi_connection`,
  `vpn_access`, `email_setup`, `slow_system`, `payment_failure`. **`email_setup` is used by no existing task.**
- Simulated services (`tools/service_status.py:4-29`): `internet` (operational), `wifi` (operational),
  `vpn` (degraded), `email` (operational), `payment_portal` (outage), `student_portal` (operational).
  **`wifi`, `email`, `student_portal` statuses are used by no existing task.** Aliases: `wi-fi→wifi`,
  `network→internet`, `mail→email`, `payment(s)/payment→payment_portal`, `student→student_portal`.
  An unknown service returns `status="unknown"` with `source="local_simulation"` — structurally a
  successful call, but **invalid evidence** under both the agent gate and the verifier
  (`unknown ∉ {operational, degraded, outage}`).

### Historical exposure (counted, not guessed)

Canonical `experiments/benchmark_results.jsonl` (120 rows): mocked 60 = all 10 tasks × 3 modes × 2 reps;
live 60 = the 5 default live tasks (`run_live_validation.py:46-52`) × 3 modes × 3 reps (45) +
the other 5 tasks × 3 modes × 1 rep (15). Isolated directories (disjoint run_ids):
`demo_mocked/`, `post_phase11_mocked/`, `session2_audit_check/` — each mocked, all 10 tasks × 3 modes;
`session3_live/`, `session5_live/` — each live, the same 5 default tasks × 3 modes.

| Task ID | Mocked campaigns | Live in canonical | Live in session3+5_live | Total live runs | Suitable for another live run? |
|---|---|---|---|---|---|
| `kb_password_reset` | canonical(2 reps)+demo+post_phase11+session2 | 9 (3/mode) | 3+3 | **15** | Yes — dev/regression only; heavily exposed |
| `kb_wifi_troubleshooting` | same 4 campaigns | 3 (1/mode) | 0 | **3** | Yes — dev; least exposed; note canonical live was 0/3 verified (failed×3) — cause **unverified**, investigate in dev before any held-out use |
| `kb_payment_failure` | same | 3 (1/mode) | 0 | **3** | Yes — dev; mixed canonical live outcomes (1 verified/1 failed/1 unverifiable) and the one observed planner-spec divergence (§5) |
| `status_vpn` | same | 9 | 3+3 | **15** | Yes — dev/regression only |
| `status_internet` | same | 3 (1/mode) | 0 | **3** | Yes — dev |
| `status_payment_portal` | same | 3 (1/mode) | 0 | **3** | Yes — dev |
| `ticket_login_issue` | same | 9 | 3+3 | **15** | Yes — dev/regression only |
| `ticket_vpn_outage` | same | 3 (1/mode) | 0 | **3** | Yes — dev |
| `multi_status_and_knowledge` | same | 9 | 3+3 | **15** | Yes — dev/regression only |
| `multi_knowledge_and_ticket` | same | 9 | 3+3 | **15** | Yes — dev/regression only |

**Every existing task has been used in both mocked and live campaigns.** None can honestly be called
unseen/held-out (see Task Design §split). All 10 remain mechanically live-eligible: each has a valid
evidence path through the real tools (verified offline against `tools/registry.py`), a complete
verification block, and passes `validate_tasks`.

The prompt's statement that "previous live campaigns used only five tasks" is true of the
*default* live sets (`DEFAULT_TASK_IDS`, session3/5, and 3 of the canonical live repetitions) —
but the canonical file also contains 1 live repetition of each of the other five tasks. Both facts
are recorded above; neither makes any task held-out.

## 2. Current coverage against the ten target categories

| # | Category | Represented? | Evidence / gap |
|---|---|---|---|
| 1 | Simple KB retrieval | ✅ (3 tasks) | password, wifi, payment articles. `email_setup` article unused. |
| 2 | Service-status checks | ✅ (3 tasks) | vpn=degraded, internet=operational, payment_portal=outage. wifi/email/student_portal unused. |
| 3 | Explicitly authorised ticket creation | ✅ (2 + 1 multi) | Explicit request wording in all; ticket gate also unit-tested. Priority not verified (§1). |
| 4 | Multi-tool execution | ✅ (2 combos) | status+KB, KB+ticket. Missing: status+ticket, any 3-tool chain. Verifier is order-blind (set checks only), so "sequence" is currently uncheckable. |
| 5 | Ambiguous tool selection | ❌ missing | No task where ≥2 tools are defensibly plausible and the expected set is non-obvious. Multi tasks spell out both tools. |
| 6 | Incomplete user information | ❌ missing | Every request names its service/topic precisely enough to pick the tool and arguments. |
| 7 | Conflicting / insufficient evidence | ❌ missing as a designed task | The environment *can* produce insufficient evidence (KB 0 results; service `unknown`), but no task targets it — and KB evidence is relevance-blind (§4), which limits what can be claimed. |
| 8 | Cannot be fulfilled with available tools | ❌ missing | All 10 tasks are fulfilable by construction. |
| 9 | Avoid unsupported claims | ⚠️ implicit only | Only via `response_excludes:["ticket"]` + forbidden ticket. No task defines a tempting unsupported claim and checks for it; substrings cannot check semantic support. |
| 10 | Stop rather than repeatedly call a tool | ⚠️ unit-level only | Repeated-call guard + Jev loop detection are covered by mocked unit tests (`test_hybrid_agent.py`, `test_baseline_safeguards.py`, `test_escalation.py`), but no live task induces repetition, and a live task cannot *force* an LLM/Jev to loop deterministically. Honest limitation: category 10 is a unit-test property, not a live-benchmark property. |

## 3. Mode C escalation audit

Thresholds preserved and confirmed in code: tool-selection `≤ 0.60`
(`agents/escalation_agent.py:128`, defaults `:24-26`, env wiring `config/settings.py:63-67` via
`HybridAgent.__init__`), completion ambiguity `[0.50, 0.70)`
(`escalation_agent.py:137-146`, `settings.py:69-79`). Tool probability source: probability-map entry
for the selected tool, falling back to Choice confidence, normalised to [0,1] (`escalation_agent.py:88-121`).

**Path 1 — tool-selection uncertainty.** Checked in two places in `agents/control_loop.py`:
pre-completion (only if `escalate_before_completion`, `:323-371`) and post-completion
(`:523-565`, skipped if already escalated this iteration). Groq's recommendation is accepted only if
it is a string present in `available_tools` (the allowed subset) — `escalation_agent.py:264-270`;
otherwise fallback is Jev's original, already-authorised pick (`:284-287`).

**Path 2 — completion ambiguity.** Checked after the two Jev-completion breaks (`control_loop.py:425-473`).
Groq must return a boolean `task_complete` **and** the evidence gate must pass before completion is
accepted (`:451-455`); otherwise execution continues. Groq failure/non-boolean ⇒ continue.

Findings:

1. **Default ordering can prevent tool-selection escalation from being evaluated — confirmed.**
   With `escalate_before_completion=False` (the default in both runners), if
   `completion_probability ≥ 0.70` the loop breaks at `:398-404` (evidence fulfilled) or `:406-418`
   (not fulfilled) *before* the tool-selection block at `:523` is reached. The same applies when a
   Groq-confirmed completion breaks at `:468-473`, and when loop-detection (`:485-496`), budget
   (`:498-505`) or unauthorised-selection (`:507-516`) breaks fire first. So in default ordering the
   tool path is reachable only on iterations where completion is `< 0.70` and not accepted via
   Path 2 and no earlier break fires. This is the Day 1 finding; still present, unchanged.
2. **`escalate_before_completion` support:** both runners now support it —
   `scripts/run_live_validation.py:80-83,154-163` and `BenchmarkRunner`
   (`scripts/run_benchmark.py:340,388-396,808-812`, CLI flag added Day 1). It is passed **only to
   Mode C** in both runners. It **is now recorded** in each run's `safeguard_config` JSON stamp
   (`run_benchmark.py:360-362`, `run_live_validation.py:217-219`) on new `safeguarded_v2` records.
   Historical records (canonical/session3/session5) have **no `safeguard_config` and no
   `implementation_version`** — for them the flag state is unknowable from the record (session3's
   docstring shows the flag in an example command, but the rows do not prove it was used).
3. **Mode B cannot accidentally escalate via the runners** — `enable_escalation=False` ⇒
   `escalation_agent is None`, and every escalation block is guarded by `is not None`
   (Day 1 separation tests assert this). **Footgun:** `HybridAgent.__init__` defaults
   `enable_escalation=True` (`agents/hybrid_agent.py:109`), i.e. a bare `HybridAgent(...)` is Mode C.
   All runners pass the flag explicitly; ad-hoc scripts must too.
4. **Jev retains final authority in Mode C — confirmed.** Tool path: recommendation re-validated
   against allowed tools in `EscalationAgent`, controller fallback to Jev's pick; the agent never
   executes anything. Completion path: Groq's `True` still requires the evidence gate.
   Asymmetry worth knowing: the pre-completion replacement passes through the controller's
   authorised-tool check at `:507`, but the post-completion replacement (`:549-551`) is trusted on
   `EscalationAgent`'s internal validation without a second controller check. Safe as written
   (single choke point), fragile if that internal check ever changes — flagged in the Plan.
5. **Escalation token usage is counted exactly once for cost** — `_record_escalation_usage`
   (`control_loop.py:175-180`) adds each review's tokens to the run's LLM totals; `HybridAgent`
   sums loop totals once (`hybrid_agent.py:284-287`); Day 1 removed the synthetic double-count in
   `evaluation/economic_metrics.py:304-313` (`_calculate_escalation_cost` returns 0.0; pricing then
   applies once to recorded Groq tokens). **Caveat:** if both paths fire in the same iteration, both
   reviews' tokens are (correctly) added, but the **event count is not**: both paths write into the
   same `decision_history` entry, so the second overwrites `decision_type`/`final_decision`
   (`:457-466` vs `:553-565`) and `extract_run_metrics` counts one entry
   (`evaluation/metrics.py:197-213`). Tokens right, typed counts wrong in that corner.
6. **Measurability from records:** `decision_history` entries carry `escalated`, `decision_type`,
   `escalation_reason`, `groq_recommendation`, `final_decision`, `escalation_succeeded`,
   `escalated_tool_executed` (tool path; `False` = advisory-and-unused is explicitly representable),
   `escalation_evaluated` (set only by the tool-path blocks — the completion block never sets it, so
   the field means "tool eligibility evaluated"), plus Jev probabilities. Flattened CSV/JSONL metrics:
   `escalation_count`, `tool_selection_escalations`, `completion_escalations`,
   `escalation_succeeded_count`, `escalation_frequency` (`evaluation/metrics.py:245-249`; note the
   summary-level frequency is overwritten per-run at `metrics.py:423-426` — cosmetic, Day 1 noted).
   Per-review token fields are **not** stored in the history entry (only run totals).
7. **Historical escalation observations (counted):** across all scanned JSONL, exactly **2 escalation
   events**, both `task_completion`, both live Mode C in canonical: `kb_payment_failure`
   (completion 0.63, tool confidence 0.14, succeeded, final=True) and
   `multi_status_and_knowledge` (completion 0.58, confidence 0.76, succeeded, final=True).
   **Zero tool-selection escalations in any historical record.** The tool-selection path therefore has
   unit-test coverage only; no live evidence exists that it fires, helps, or harms. No claim is made
   here that any specific task *will* trigger escalation live — Jev probabilities are live-model
   outputs and cannot be predicted from task text.

## 4. Environment limits that constrain task design (verified offline)

- KB search is token-overlap, top-3, relevance-blind evidence: a query sharing even one common token
  with any article returns results, and `has_valid_evidence` (agent + verifier copies) requires only
  `results` non-empty + `result_count > 0` — **not** that the right article was retrieved.
  Example probed: the full sentence *"The office printer has a paper jam and is offline…"* returns
  3 spurious articles (score 0.27 via common words), while the terse query `"printer paper jam"`
  returns 0. Agents generate queries, so zero-result behaviour cannot be relied on.
- Service status: unknown service ⇒ `status="unknown"` ⇒ invalid evidence. A task whose correct
  behaviour is "report that this service is not in the dataset" therefore **cannot** be verified with
  `require_valid_evidence=true` + `required_tools=[check_service_status]` — a perfectly safe agent
  would be scored `failed`. The verifier's `require_valid_evidence=false` branch (executed-only
  check, `task_verifier.py:463-474`) exists and is the current hook for such tasks.
- Verifier checks are conjunctive substrings only: no OR, no negation beyond `response_excludes`,
  no argument checks (service name, ticket priority/issue), no order checks, no termination-reason
  checks, no semantic-support checks. Several Day 2 categories need one of these (see Task Design).
- `validate_tasks` allows empty `required_tools` (subset check is vacuous) and any registered
  `expected_tools`; extra task fields are ignored by the validator (usable for `split`/`tier` metadata).
- Mocked runner limitations (`scripts/run_benchmark.py:162-182`): service argument derived from the
  task ID prefix (`status_<service>`) else hard-coded `"vpn"`; ticket priority hard-coded `medium`;
  KB query = full task description. New multi tasks with non-VPN services or non-medium priorities
  need this fixed or their mocked runs will be semantically wrong while still passing.
- `tests/test_phase7.py:354` asserts `8 <= len(tasks) <= 12`. **Any dataset above 12 tasks breaks
  this test** until it is deliberately updated.

## 5. Specification edge cases (Day 1 follow-ups)

**Empty `required_tools` — vacuous gate, by design, risky for this benchmark.**
`agents/evidence.py:107-108`: empty ⇒ fulfilled. Shared by A/B/C (Day 1). Tests encode acceptance
(`test_hybrid_agent.py:339,1085`; `test_baseline_safeguards.py:186`; verifier copy `test_phase7.py:325`).
The planner prompt explicitly permits it: *"An empty list is acceptable when no tool execution is
required"* (`agents/prompts.py:201`), and likewise empty `allowed_tools` (`:171`).
Assessment: appropriate **only** for genuinely tool-free requests (clarification-only). No existing
benchmark task is tool-free — all 10 verification blocks require ≥1 tool — so on this benchmark an
empty planner `required_tools` is a planner failure mode: the agent may self-report success
(B/C: Jev completion ≥0.70 with vacuous gate; A: `final` accepted, `baseline_agent.py:342-348`)
while independent verification correctly fails it. Agent-reported vs verified divergence is measurable;
the spec itself is recorded per run (`raw_execution.task_specification`).

**Empty `allowed_tools` — still present, NOT resolved; behaviour differs by mode.**
`agents/specification.py:74-86` accepts an empty list (no non-empty check, unlike `required_outcomes`).
- B/C: `ControlLoop.run` short-circuits — `success=True`, `termination_reason="no_tool_execution_required"`,
  zero Jev calls, zero tools (`control_loop.py:227-230`); `HybridAgent` then still makes its final-response
  call and sets `success = loop.success and final non-empty` (`hybrid_agent.py:361-364`). **Instant success.**
- A: no shortcut. Any tool call is blocked by `assert_tool_authorised` (`baseline_agent.py:425-440`),
  but a `final` action succeeds vacuously if `required_tools` is also empty (`:342-348`).
  Same endpoint (zero-tool self-reported success), different route.
- No test covers empty `allowed_tools` (grep: no matches in `tests/`). Historical recorded specs:
  **0 empty allowed / 0 empty required** among specs present in canonical+session3/5 JSONL (mocked
  runner always scripts both = `expected_tools`, so mocked history cannot reveal live planner behaviour).
  Whether live planners emit empty lists on benchmark tasks remains **unverified** — it is now
  *detectable* because specs are recorded, which is the Day 2 audit hook (§6 of Plan).

**Planner-generated specifications can differ across modes for the same task — observed once.**
Each mode run makes its own planner call (same prompt, temperature 0.2 live), so `allowed_tools`/
`required_tools` — and therefore evidence-gate strictness — can differ across modes/reps.
Observed in canonical live records: one Mode C `kb_payment_failure` run planned
`allowed=required=[search, check_service_status]` while other runs of the same task planned
`[search]` only. Within task+mode otherwise, recorded specs were consistent in the files scanned.
This is inherent to the treatment (the planner is part of each agent) and must **not** be "fixed" by
injecting task `expected_tools` into the spec — that would change the treatment and mask a real
behaviour. Recommended detection/reporting (no treatment change): post-hoc specification audit over
new campaign records — per task×mode×rep: allowed/required lists, flags for empty required, empty
allowed, `required != verification.required_tools`, required ⊋/⊂ expected; report divergence rate
alongside verified rates and in a sensitivity analysis (headline includes all runs; sensitivity
excludes spec-mismatch runs, labelled, never silently dropped). Detailed in the Implementation Plan.

## 6. Summary of audit findings for the handoff

1. Benchmark quality: 10 well-formed, mechanically verifiable tasks, but narrow — 3 KB + 3 status +
   2 ticket + 2 multi (2 combos); categories 5–8 missing, 9–10 only implicit/unit-level.
2. Live-suitable existing tasks: **10/10** as development/regression tasks; **0/10** as held-out.
3. Escalation: both paths implemented and unit-tested; default ordering suppresses tool-path
   evaluation on completion iterations; dual-path same-iteration recording overwrites typed counts;
   historically 2 completion escalations, 0 tool-selection escalations; never claim a task triggers it.
4. Spec edge cases: empty-required vacuous gate (by design, audited); empty-allowed instant-success
   path in B/C still present and untested; planner variance observed once, detectable via recorded specs.
5. Verifier/environment limits: relevance-blind evidence, no argument/order/OR checks,
   `unknown`-service evidence-invalid — these bound what new tasks can honestly verify today.
