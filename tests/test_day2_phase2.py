"""
Day 2 Phase 2 tests: benchmark expansion, specification edge cases,
and Mode C escalation validation under deterministic mocked clients.

Covers (docs/day2/DAY2_IMPLEMENTATION_PLAN.md §2):
- safeguarded_v2 dataset integrity (16 definitions, 14 Tier-1
  headline, dev/heldout/exploratory split, originals unchanged);
- verifier extensions (response_contains_any, tool-argument checks);
- empty allowed_tools rejection in all modes, empty required_tools
  vacuous-gate acceptance;
- escalation boundary values (0.60 / above; 0.50 / 0.6999 / 0.70),
  dual-fire recording, token single-counting, Mode A/B isolation;
- mocked runner pinned arguments, split selection, metadata stamps;
- read-only specification audit.

No live API is contacted. Held-out tasks are exercised only through
synthetic copies under temporary IDs, never under their real IDs.
"""

import json
from pathlib import Path

import pytest

from agents.baseline_agent import BaselineAgent
from agents.escalation_agent import EscalationAgent
from agents.hybrid_agent import HybridAgent
from agents.specification import validate_task_specification
from evaluation.logger import IMPLEMENTATION_VERSION
from evaluation.metrics import extract_run_metrics
from evaluation.task_verifier import (
    FAILED,
    VERIFIED,
    TaskVerifier,
    load_tasks,
    validate_tasks,
)
from scripts.audit_specifications import audit_records, divergence_summary
from scripts.run_benchmark import (
    BenchmarkRunner,
    FakeJevClient,
    FakeLLMClient,
    _tool_argument_list,
)
from tests.test_escalation import (
    arguments_response,
    escalation_completion_response,
    escalation_tool_response,
    final_response,
    find_escalation_records,
    make_agent,
    make_jev_decision,
    plan_response,
)
from tools.registry import build_default_registry

PROJECT_ROOT = Path(__file__).resolve().parents[1]
V2_PATH = PROJECT_ROOT / "data" / "tasks_safeguarded_v2.json"
V1_PATH = PROJECT_ROOT / "data" / "tasks.json"

HELDOUT_IDS = [
    "kb_email_sync",
    "status_student_portal",
    "multi_payment_status_and_knowledge",
    "multi_status_and_ticket_email",
]
EXPLORATORY_IDS = [
    "unsupported_printer_paper_jam",
    "ambiguous_login_help",
]


def _v2_tasks():
    return load_tasks(V2_PATH)


def _by_id(tasks):
    return {t["id"]: t for t in tasks}


# ---------------------------------------------------------
# Dataset integrity
# ---------------------------------------------------------

def test_v2_dataset_loads_with_16_definitions_and_clean_validation():
    tasks = _v2_tasks()
    assert len(tasks) == 16
    assert validate_tasks(tasks) == []


def test_v1_dataset_unchanged_and_core_definitions_identical():
    v1 = load_tasks(V1_PATH)
    assert len(v1) == 10
    v2 = _v2_tasks()
    core = (
        "id", "description", "expected_outcome", "category",
        "difficulty", "expected_tools", "verification",
    )
    for original, carried in zip(v1, v2[:10]):
        for field in core:
            assert carried[field] == original[field], field


def test_split_partition_and_frozen_ids():
    tasks = _v2_tasks()
    by_split = {}
    for task in tasks:
        by_split.setdefault(task["split"], []).append(task["id"])
    assert by_split["heldout"] == HELDOUT_IDS
    assert by_split["exploratory"] == EXPLORATORY_IDS
    assert len(by_split["development"]) == 10
    assert not set(HELDOUT_IDS) & set(EXPLORATORY_IDS)

    by_id = _by_id(tasks)
    for task_id in HELDOUT_IDS + EXPLORATORY_IDS:
        assert by_id[task_id]["previously_exposed"] is False
    for task_id in by_split["development"]:
        assert by_id[task_id]["previously_exposed"] is True


def test_headline_is_14_tier1_and_tier1_all_require_valid_evidence():
    tasks = _v2_tasks()
    tier1 = [t for t in tasks if t["tier"] == 1]
    assert len(tier1) == 14
    for task in tier1:
        assert task["verification"]["require_valid_evidence"] is True
        assert task["verification"]["required_tools"]


def test_tier1_pinned_arguments_produce_valid_evidence_offline():
    """Every Tier-1 task's intended arguments execute with evidence."""
    from evaluation.task_verifier import _has_valid_evidence

    registry = build_default_registry()
    for task in _v2_tasks():
        if task["tier"] != 1:
            continue
        for tool_name, args in task["tool_arguments"].items():
            result = registry.execute(tool_name, dict(args))
            assert _has_valid_evidence(tool_name, "success", result), (
                task["id"], tool_name, args, result,
            )


def test_coverage_categories_present():
    tasks = _v2_tasks()
    categories = {t["category"] for t in tasks}
    assert {
        "knowledge_retrieval", "service_status", "ticket_creation",
        "multi_step", "cannot_fulfil", "ambiguous_request",
    } <= categories
    tier1 = [t for t in tasks if t["tier"] == 1]
    pairs = {
        tuple(sorted(t["expected_tools"])) for t in tier1 if len(t["expected_tools"]) > 1
    }
    assert ("check_service_status", "search_knowledge_base") in pairs
    assert ("create_support_ticket", "search_knowledge_base") in pairs
    assert ("check_service_status", "create_support_ticket") in pairs


# ---------------------------------------------------------
# Verifier extensions
# ---------------------------------------------------------

def _synthetic_execution(tool_calls, final_response):
    return {
        "success": True,
        "final_response": final_response,
        "tool_calls": tool_calls,
        "error": None,
    }


def _contains_any_task():
    return {
        "id": "synthetic_contains_any",
        "description": "synthetic",
        "expected_outcome": "synthetic",
        "category": "cannot_fulfil",
        "difficulty": "medium",
        "expected_tools": ["search_knowledge_base"],
        "tier": 2,
        "verification": {
            "required_tools": [],
            "forbidden_tools": ["create_support_ticket"],
            "response_contains": [],
            "response_excludes": [],
            "response_contains_any": ["no matching", "could not find"],
            "require_final_response": True,
            "require_valid_evidence": False,
        },
    }


def test_response_contains_any_passes_on_any_alternative():
    result = TaskVerifier().verify(
        _contains_any_task(),
        _synthetic_execution([], "Sorry, there is no matching article."),
    )
    assert result.outcome == VERIFIED


def test_response_contains_any_fails_when_none_present():
    result = TaskVerifier().verify(
        _contains_any_task(),
        _synthetic_execution([], "Here are the steps to fix it."),
    )
    assert result.outcome == FAILED
    assert any(
        c.name == "response_contains_any" and not c.passed
        for c in result.checks
    )


def test_response_contains_any_empty_list_fails_and_fails_validation():
    task = _contains_any_task()
    task["verification"]["response_contains_any"] = []
    result = TaskVerifier().verify(
        task, _synthetic_execution([], "no matching guidance")
    )
    assert result.outcome == FAILED
    problems = validate_tasks([task])
    assert any("response_contains_any" in p for p in problems)


def test_argument_check_service_match_and_mismatch():
    # Synthetic copy of the held-out status task under a temp ID.
    task = dict(_by_id(_v2_tasks())["status_student_portal"])
    task["id"] = "synthetic_status_copy"

    def call(service):
        return {
            "tool_name": "check_service_status",
            "execution_status": "success",
            "result": {
                "service": service,
                "status": "operational",
                "source": "local_simulation",
            },
        }

    ok = TaskVerifier().verify(
        task, _synthetic_execution([call("student_portal")], "student portal is up")
    )
    assert ok.outcome == VERIFIED

    wrong = TaskVerifier().verify(
        task, _synthetic_execution([call("vpn")], "student portal is up")
    )
    assert wrong.outcome == FAILED
    assert any(
        c.name.startswith("tool_argument:") and not c.passed
        for c in wrong.checks
    )


def test_argument_check_ticket_priority_match_and_mismatch():
    task = dict(_by_id(_v2_tasks())["multi_status_and_ticket_email"])
    task["id"] = "synthetic_multi_copy"

    def calls(priority):
        return [
            {
                "tool_name": "check_service_status",
                "execution_status": "success",
                "result": {
                    "service": "email",
                    "status": "operational",
                    "source": "local_simulation",
                },
            },
            {
                "tool_name": "create_support_ticket",
                "execution_status": "success",
                "result": {
                    "ticket_id": "TICKET-0001",
                    "status": "created",
                    "simulation": True,
                    "priority": priority,
                    "issue": "email inbox not syncing in Outlook",
                },
            },
        ]

    ok = TaskVerifier().verify(
        task, _synthetic_execution(calls("low"), "ticket created")
    )
    assert ok.outcome == VERIFIED

    wrong = TaskVerifier().verify(
        task, _synthetic_execution(calls("medium"), "ticket created")
    )
    assert wrong.outcome == FAILED


def test_v1_tasks_have_no_argument_checks_regression():
    """Old v1 definitions (no tool_arguments) verify exactly as before."""
    task = _by_id(load_tasks(V1_PATH))["status_vpn"]
    execution = _synthetic_execution(
        [{
            "tool_name": "check_service_status",
            "execution_status": "success",
            "result": {
                "service": "vpn",
                "status": "degraded",
                "source": "local_simulation",
            },
        }],
        "The vpn service is degraded.",
    )
    result = TaskVerifier().verify(task, execution)
    assert result.outcome == VERIFIED
    assert not any(c.name.startswith("tool_argument:") for c in result.checks)


# ---------------------------------------------------------
# Specification edge cases (all modes)
# ---------------------------------------------------------

def _spec(allowed, required):
    return {
        "objective": "objective",
        "required_outcomes": ["outcome"],
        "allowed_tools": allowed,
        "required_tools": required,
        "completion_criteria": ["criteria"],
    }


def test_empty_allowed_with_empty_required_is_tool_free_spec():
    """Explicit semantics: empty/empty = genuinely tool-free request.

    No tool can execute under an empty allowed list, so a safe
    response with zero executions is defined behaviour in all modes
    (pre-existing greeting tests encode this for Mode A).
    """
    tools = build_default_registry().get_tool_descriptions()
    cleaned = validate_task_specification(
        _spec([], []), tools, "Hello"
    )
    assert cleaned["allowed_tools"] == []
    assert cleaned["required_tools"] == []


def test_empty_allowed_with_required_tools_rejected_by_validator():
    """Tools required but none permitted: rejected in every mode."""
    tools = build_default_registry().get_tool_descriptions()
    with pytest.raises(ValueError, match="not in allowed_tools"):
        validate_task_specification(
            _spec([], ["check_service_status"]), tools,
            "Check the current VPN service status.",
        )


def test_empty_required_tools_still_accepted_by_validator():
    tools = build_default_registry().get_tool_descriptions()
    cleaned = validate_task_specification(
        _spec(["check_service_status"], []), tools,
        "Check the current VPN service status.",
    )
    assert cleaned["required_tools"] == []


def _plan_json(allowed, required):
    return json.dumps({
        "plan": "plan",
        "task_specification": _spec(allowed, required),
    })


def test_mode_a_empty_allowed_with_required_is_planning_error():
    agent = BaselineAgent(
        llm_client=FakeLLMClient([
            _plan_json([], ["check_service_status"])
        ]),
        registry=build_default_registry(),
    )
    try:
        result = agent.run("Check the current VPN service status.")
    finally:
        agent.close()
    assert result.termination_reason == "planning_error"
    assert result.success is False
    assert result.tool_calls == []


@pytest.mark.parametrize("enable_escalation", [False, True])
def test_modes_bc_empty_allowed_with_required_is_planning_error(
    enable_escalation,
):
    agent = HybridAgent(
        llm_client=FakeLLMClient([
            _plan_json([], ["check_service_status"])
        ]),
        jev_client=FakeJevClient([]),
        registry=build_default_registry(),
        enable_escalation=enable_escalation,
    )
    try:
        result = agent.run("Check the current VPN service status.")
    finally:
        agent.close()
    assert result.termination_reason == "planning_error"
    assert result.success is False
    assert result.tool_calls == []
    assert result.decision_history == []  # Jev never invoked


@pytest.mark.parametrize("enable_escalation", [False, True])
def test_modes_bc_tool_free_empty_spec_executes_no_tools(
    enable_escalation,
):
    """Empty/empty spec: safe zero-tool response, Jev never invoked."""
    agent = HybridAgent(
        llm_client=FakeLLMClient([
            _plan_json([], []),
            '{"response": "Hello! How can I help you?"}',
        ]),
        jev_client=FakeJevClient([]),
        registry=build_default_registry(),
        enable_escalation=enable_escalation,
    )
    try:
        result = agent.run("Hello")
    finally:
        agent.close()
    assert result.success is True
    assert result.termination_reason == "no_tool_execution_required"
    assert result.tool_calls == []
    assert result.decision_history == []


# ---------------------------------------------------------
# Escalation boundaries (deterministic, mocked)
# ---------------------------------------------------------

@pytest.mark.parametrize(
    "value,expected",
    [(0.0, True), (0.59, True), (0.60, True), (0.6001, False),
     (0.61, False), (0.95, False)],
)
def test_tool_selection_boundary_values(value, expected):
    agent = EscalationAgent(llm_client=None)
    decision = make_jev_decision(
        tool_confidence=value,
        tool_probabilities={"check_service_status": value},
    )
    assert agent.tool_selection_required(decision)[0] is expected


@pytest.mark.parametrize(
    "value,expected",
    [(0.0, False), (0.49, False), (0.50, True), (0.60, True),
     (0.6999, True), (0.70, False), (0.95, False)],
)
def test_completion_ambiguity_boundary_values(value, expected):
    agent = EscalationAgent(llm_client=None)
    assert agent.completion_required(value)[0] is expected


def test_thresholds_unchanged():
    agent = EscalationAgent(llm_client=None)
    assert agent.tool_confidence_threshold == 0.60
    assert agent.completion_ambiguity_lower == 0.50
    assert agent.completion_ambiguity_upper == 0.70


# ---------------------------------------------------------
# Escalation integration: dual-fire, tokens, authority, isolation
# ---------------------------------------------------------

def test_dual_fire_records_both_events_and_counts_tokens_once():
    """Completion ambiguous + tool uncertain in one iteration.

    Pre-completion tool escalation fires, Groq declines completion,
    the tool executes. Both events must survive in the record,
    typed metrics must count 1+1, and each review's tokens are
    added exactly once.
    """
    agent, llm, _jev = make_agent(
        llm_responses=[
            plan_response(),
            escalation_tool_response("check_service_status"),
            escalation_completion_response(False),
            arguments_response("VPN"),
            final_response(),
        ],
        jev_decisions=[
            make_jev_decision(
                tool_confidence=0.30,
                tool_probabilities={"check_service_status": 0.30},
                completion_probability=0.60,
            ),
            make_jev_decision(completion_probability=0.95),
        ],
        escalate_before_completion=True,
    )
    result = agent.run("Check the current VPN service status.")
    assert result.success is True

    entry = result.decision_history[0]
    types = [e["decision_type"] for e in entry["escalations"]]
    assert types == ["tool_selection", "task_completion"]
    assert entry["escalations"][0]["escalated_tool_executed"] is True
    assert entry["escalation_evaluated"] is True

    metrics = extract_run_metrics(result.to_dict())
    assert metrics["escalation_count"] == 2
    assert metrics["tool_selection_escalations"] == 1
    assert metrics["completion_escalations"] == 1
    assert metrics["escalation_succeeded_count"] == 2

    # 5 FakeLLM calls x 15 tokens each; escalation tokens once each.
    assert result.llm_total_tokens == 5 * 15


def test_completion_path_sets_escalation_evaluated():
    agent, _llm, _jev = make_agent(
        llm_responses=[
            plan_response(),
            escalation_completion_response(False),
            arguments_response("VPN"),
            final_response(),
        ],
        jev_decisions=[
            make_jev_decision(completion_probability=0.60),
            make_jev_decision(completion_probability=0.95),
        ],
    )
    result = agent.run("Check the current VPN service status.")
    assert result.decision_history[0]["escalation_evaluated"] is True
    assert result.decision_history[0]["escalations"][0]["decision_type"] == (
        "task_completion"
    )


def test_pre_completion_advisory_unused_preserved_in_event_list():
    agent, _llm, _jev = make_agent(
        llm_responses=[
            plan_response(),
            escalation_tool_response("check_service_status"),
            final_response(),
        ],
        jev_decisions=[
            make_jev_decision(
                tool_confidence=0.30,
                tool_probabilities={"check_service_status": 0.30},
                completion_probability=0.95,
            )
        ],
        escalate_before_completion=True,
    )
    result = agent.run("Check the current VPN service status.")
    assert result.success is True
    assert result.tool_calls == []
    entry = result.decision_history[0]
    assert entry["escalated_tool_executed"] is False
    assert entry["escalations"][0]["escalated_tool_executed"] is False


def test_escalate_before_completion_disabled_vs_enabled():
    """Same uncertain decision: disabled never escalates, enabled does."""
    low = make_jev_decision(
        tool_confidence=0.30,
        tool_probabilities={"check_service_status": 0.30},
        completion_probability=0.95,
    )
    agent_off, llm_off, _ = make_agent(
        llm_responses=[plan_response(), final_response()],
        jev_decisions=[low],
        escalate_before_completion=False,
    )
    result_off = agent_off.run("Check the current VPN service status.")
    assert find_escalation_records(result_off) == []
    assert len(llm_off.calls) == 2

    agent_on, llm_on, _ = make_agent(
        llm_responses=[
            plan_response(),
            escalation_tool_response("check_service_status"),
            final_response(),
        ],
        jev_decisions=[low],
        escalate_before_completion=True,
    )
    result_on = agent_on.run("Check the current VPN service status.")
    assert len(find_escalation_records(result_on)) == 1
    assert len(llm_on.calls) == 3


def test_disallowed_escalation_recommendation_never_executes():
    agent, _llm, _jev = make_agent(
        llm_responses=[
            plan_response(),
            escalation_tool_response("create_support_ticket"),
            arguments_response("VPN"),
            final_response(),
        ],
        jev_decisions=[
            make_jev_decision(
                tool_confidence=0.30,
                tool_probabilities={"check_service_status": 0.30},
                completion_probability=0.0,
            ),
            make_jev_decision(completion_probability=0.95),
        ],
        escalate_before_completion=True,
    )
    result = agent.run("Check the current VPN service status.")
    executed = [c["tool_name"] for c in result.tool_calls]
    assert executed == ["check_service_status"]
    record = find_escalation_records(result)[0]
    assert record["escalation_succeeded"] is False
    assert record["final_decision"] == "check_service_status"


def test_groq_completion_cannot_bypass_evidence_gate():
    agent, _llm, _jev = make_agent(
        llm_responses=[
            plan_response(
                allowed_tools=["check_service_status", "search_knowledge_base"],
                required_tools=["check_service_status"],
            ),
            escalation_completion_response(True),
            arguments_response("wifi"),
            final_response(),
        ],
        jev_decisions=[
            make_jev_decision(
                selected_tool="search_knowledge_base",
                tool_confidence=0.95,
                completion_probability=0.60,
            ),
            make_jev_decision(
                selected_tool="search_knowledge_base",
                completion_probability=0.95,
            ),
        ],
    )
    result = agent.run("Check the current VPN service status.")
    assert result.success is False
    assert result.termination_reason == "required_tools_not_fulfilled"
    record = find_escalation_records(result)[0]
    assert record["decision_type"] == "task_completion"
    assert record["final_decision"] is False
    assert record["escalations"][0]["final_decision"] is False


def test_mode_b_never_constructs_or_invokes_escalation():
    agent, llm, _jev = make_agent(
        llm_responses=[
            plan_response(),
            arguments_response("VPN"),
            final_response(),
        ],
        jev_decisions=[
            make_jev_decision(
                tool_confidence=0.20,
                tool_probabilities={"check_service_status": 0.20},
                completion_probability=0.60,
            ),
            make_jev_decision(completion_probability=0.95),
        ],
        enable_escalation=False,
    )
    assert agent.mode == "B"
    assert agent.escalation_agent is None
    assert agent.control_loop.escalation_agent is None
    result = agent.run("Check the current VPN service status.")
    assert find_escalation_records(result) == []
    assert len(llm.calls) == 3  # plan, arguments, final only


def test_mode_a_never_constructs_jev_or_escalation():
    agent = BaselineAgent(
        llm_client=FakeLLMClient([]),
        registry=build_default_registry(),
    )
    try:
        assert not hasattr(agent, "jev")
        assert not hasattr(agent, "escalation_agent")
        assert not hasattr(agent, "control_loop")
        assert not hasattr(agent, "mode") or agent.mode != "C"
    finally:
        agent.close()


def test_hybrid_agent_bare_default_documented_as_mode_c():
    """Pinned behaviour (Plan Q4): bare HybridAgent defaults to Mode C.

    All runners pass enable_escalation explicitly; this test pins the
    default so any future change is deliberate and visible.
    """
    agent = HybridAgent(
        llm_client=FakeLLMClient([]),
        jev_client=FakeJevClient([]),
        registry=build_default_registry(),
    )
    try:
        assert agent.mode == "C"
        assert agent.escalation_agent is not None
    finally:
        agent.close()


# ---------------------------------------------------------
# Runner: pinned arguments, split selection, metadata
# ---------------------------------------------------------

def test_tool_argument_list_uses_pinned_arguments():
    task = _by_id(_v2_tasks())["multi_status_and_ticket_email"]
    pairs = dict(_tool_argument_list(task))
    assert pairs["check_service_status"] == {"service": "email"}
    assert pairs["create_support_ticket"]["priority"] == "low"


def test_tool_argument_list_legacy_fallback_unchanged_for_v1():
    task = _by_id(load_tasks(V1_PATH))["ticket_vpn_outage"]
    pairs = dict(_tool_argument_list(task))
    assert pairs["create_support_ticket"]["priority"] == "medium"


def test_runner_stamps_dataset_and_implementation_version(tmp_path):
    logger_path = tmp_path / "out"
    from evaluation.logger import ExperimentLogger

    runner = BenchmarkRunner(
        tasks_path=str(V2_PATH),
        logger=ExperimentLogger(
            csv_path=logger_path / "benchmark_results.csv",
            jsonl_path=logger_path / "benchmark_results.jsonl",
        ),
    )
    assert runner.task_dataset == "hybrid_agent_benchmark_safeguarded_v2"
    config = json.loads(runner._safeguard_config("C"))
    assert config["implementation_version"] == IMPLEMENTATION_VERSION
    assert config["task_dataset"] == runner.task_dataset
    assert config["escalate_before_completion"] is False
    config_b = json.loads(runner._safeguard_config("B"))
    assert config_b["escalate_before_completion"] is False


def test_cli_split_exploratory_mocked_campaign(tmp_path, monkeypatch):
    """--split exploratory runs only Tier-2 tasks, all modes, stamped."""
    import scripts.run_benchmark as rb

    out_dir = tmp_path / "exploratory"
    monkeypatch.setattr(
        "sys.argv",
        [
            "run_benchmark.py",
            "--tasks", str(V2_PATH),
            "--split", "exploratory",
            "--mode", "all",
            "--output", str(out_dir),
            "--quiet",
        ],
    )
    assert rb.main() == 0

    records = [
        json.loads(line)
        for line in (out_dir / "benchmark_results.jsonl")
        .read_text(encoding="utf-8").splitlines() if line.strip()
    ]
    assert len(records) == 2 * 3
    assert {r["task_id"] for r in records} == set(EXPLORATORY_IDS)
    for record in records:
        assert record["implementation_version"] == IMPLEMENTATION_VERSION
        config = json.loads(record["safeguard_config"])
        assert config["task_dataset"] == (
            "hybrid_agent_benchmark_safeguarded_v2"
        )
        assert record["verification"]["outcome"] in (
            "verified", "failed", "unverifiable",
        )
        if record["mode"] == "A":
            assert "jev_total_tokens" not in record["raw_execution"]
        if record["mode"] == "B":
            assert record["escalation_count"] == 0


def test_cli_default_split_excludes_heldout_and_exploratory(
    tmp_path, monkeypatch
):
    """Default CLI run over the v2 dataset executes development only."""
    import scripts.run_benchmark as rb

    out_dir = tmp_path / "dev_default"
    monkeypatch.setattr(
        "sys.argv",
        [
            "run_benchmark.py",
            "--tasks", str(V2_PATH),
            "--mode", "A",
            "--output", str(out_dir),
            "--quiet",
        ],
    )
    assert rb.main() == 0
    records = [
        json.loads(line)
        for line in (out_dir / "benchmark_results.jsonl")
        .read_text(encoding="utf-8").splitlines() if line.strip()
    ]
    assert len(records) == 10
    assert {r["task_id"] for r in records}.isdisjoint(
        HELDOUT_IDS + EXPLORATORY_IDS
    )
    assert all(r["verification"]["outcome"] == "verified" for r in records)


# ---------------------------------------------------------
# Specification audit tool
# ---------------------------------------------------------

def test_spec_audit_flags_and_divergence():
    records = [
        {
            "task_id": "kb_x", "mode": "A", "repetition": 1,
            "raw_execution": {"task_specification": {
                "allowed_tools": ["search_knowledge_base"],
                "required_tools": ["search_knowledge_base"],
            }},
        },
        {
            "task_id": "kb_x", "mode": "C", "repetition": 1,
            "raw_execution": {"task_specification": {
                "allowed_tools": ["search_knowledge_base"],
                "required_tools": [],
            }},
        },
        {
            "task_id": "kb_y", "mode": "B", "repetition": 1,
            "raw_execution": {"task_specification": {
                "allowed_tools": [], "required_tools": [],
            }},
        },
    ]
    rows = audit_records(records)
    assert rows[1]["flags"] == ["empty_required"]
    assert "empty_allowed" in rows[2]["flags"]
    assert divergence_summary(rows) == {"kb_x": 2}
