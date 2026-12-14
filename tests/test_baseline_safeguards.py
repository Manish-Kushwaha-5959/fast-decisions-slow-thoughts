"""Day 1 tests: safeguarded Mode A shared safeguards + mode separation.

All deterministic/mocked — no live API calls.
"""

import json
from types import SimpleNamespace

import pytest

from agents.baseline_agent import BaselineAgent
from agents.hybrid_agent import HybridAgent
from tools.registry import build_default_registry
from tools.ticket_manager import ticket_manager


class FakeLLMClient:
    def __init__(self, responses):
        self.responses = list(responses)
        self.call_count = 0

    def generate(self, messages, **kwargs):
        if not self.responses:
            raise RuntimeError("No mock responses remaining.")
        self.call_count += 1
        return SimpleNamespace(
            content=self.responses.pop(0),
            input_tokens=100,
            output_tokens=30,
            total_tokens=130,
            latency_seconds=0.1,
        )

    def close(self):
        pass


def _plan(allowed, required):
    return json.dumps({
        "plan": "Plan.",
        "task_specification": {
            "objective": "Objective.",
            "required_outcomes": ["Outcome."],
            "allowed_tools": list(allowed),
            "required_tools": list(required),
            "completion_criteria": ["Criterion."],
        },
    })


def _tool(tool_name, arguments):
    return json.dumps({
        "action": "tool_call",
        "tool_name": tool_name,
        "arguments": arguments,
        "decision_summary": "Do it.",
    })


def _final(text="Done."):
    return json.dumps({
        "action": "final",
        "response": text,
        "decision_summary": "Complete.",
    })


STATUS = ("check_service_status", ["check_service_status"])


def _agent(responses, **kwargs):
    return BaselineAgent(
        llm_client=FakeLLMClient(responses),
        registry=build_default_registry(),
        **kwargs,
    )


# --- P0-1 specification validation -----------------------------------

def test_invalid_specification_is_planning_error_no_tools():
    bad = json.dumps({
        "plan": "Plan.",
        "task_specification": {"objective": "incomplete"},
    })
    result = _agent([bad, _tool(*STATUS[0:1], {"service": "vpn"})]).run(
        "Check VPN."
    )
    assert result.termination_reason == "planning_error"
    assert result.success is False
    assert result.tool_calls == []


def test_specification_recorded_in_result():
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        _tool("check_service_status", {"service": "vpn"}),
        _final(),
    ]).run("Check VPN status.")
    assert result.task_specification["allowed_tools"] == [
        "check_service_status"
    ]
    assert result.to_dict()["task_specification"] == result.task_specification
    assert result.plan == "Plan."


# --- P0-2 allowed-tool + ticket authorisation -------------------------

def test_tool_outside_allowed_tools_blocked_before_execution():
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        _tool("search_knowledge_base", {"query": "vpn"}),
    ]).run("Check VPN status.")
    assert result.termination_reason == "unauthorized_tool_selection"
    assert result.success is False
    assert result.tool_calls == []


def test_ticket_blocked_when_not_explicitly_requested():
    ticket_manager.reset()
    # Planner allows searching only; LLM tries to create a ticket anyway.
    result = _agent([
        _plan(["search_knowledge_base"], ["search_knowledge_base"]),
        _tool("create_support_ticket",
              {"issue": "vpn down", "priority": "high"}),
    ]).run("The VPN is down and I have an urgent deadline.")
    assert result.termination_reason == "unauthorized_tool_selection"
    assert result.tool_calls == []
    assert ticket_manager.get_tickets() == []


def test_ticket_spec_rejected_without_explicit_request():
    # Planner includes ticket in allowed_tools but user never asked:
    # shared specification validation rejects at planning time.
    result = _agent([
        _plan(["create_support_ticket"], ["create_support_ticket"]),
    ]).run("The VPN is down.")
    assert result.termination_reason == "planning_error"
    assert result.tool_calls == []


def test_ticket_allowed_when_explicitly_requested():
    ticket_manager.reset()
    result = _agent([
        _plan(["create_support_ticket"], ["create_support_ticket"]),
        _tool("create_support_ticket",
              {"issue": "cannot log in", "priority": "medium"}),
        _final("Ticket created."),
    ]).run("Please create a support ticket for my login issue.")
    assert result.success is True
    assert len(ticket_manager.get_tickets()) == 1


# --- P0-3 evidence-based completion gate ------------------------------

def test_final_rejected_without_required_evidence():
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        _final("The VPN is degraded."),  # claims success, no tool ran
    ]).run("Check VPN status.")
    assert result.success is False
    assert result.termination_reason == "required_tools_not_fulfilled"


def test_final_rejected_after_failed_tool_execution():
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        _tool("check_service_status", {}),  # missing required arg -> error
        _final("All good."),
    ]).run("Check VPN status.")
    assert result.tool_calls[0]["execution_status"] == "error"
    assert result.success is False
    assert result.termination_reason == "required_tools_not_fulfilled"


def test_final_accepted_after_valid_evidence():
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        _tool("check_service_status", {"service": "vpn"}),
        _final("VPN degraded."),
    ]).run("Check VPN status.")
    assert result.success is True
    assert result.termination_reason == "llm_decided_complete"


def test_final_accepted_when_no_required_tools():
    result = _agent([
        _plan([], []),
        _final("Hello!"),
    ]).run("Hello")
    assert result.success is True


# --- P0-4 repeated-call guard -----------------------------------------

def test_third_identical_call_stopped_before_execution():
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        _tool("check_service_status", {"service": "vpn"}),
        _tool("check_service_status", {"service": "vpn"}),
        _tool("check_service_status", {"service": "vpn"}),
        _final(),
    ]).run("Check VPN status.")
    assert result.termination_reason == "repeated_tool_call"
    assert result.success is False
    assert len(result.tool_calls) == 2  # third identical never executed


def test_different_arguments_are_not_repeated_calls():
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        _tool("check_service_status", {"service": "vpn"}),
        _tool("check_service_status", {"service": "vpn"}),
        _tool("check_service_status", {"service": "email"}),
        _tool("check_service_status", {"service": "vpn"}),
        _final(),
    ]).run("Check several services.")
    # vpn x3 total would trip the guard on the 4th tool decision;
    # here only 3 vpn calls are scripted after email... guard counts
    # identical signatures, so the 3rd vpn would stop — assert the
    # guard semantics precisely:
    assert result.termination_reason == "repeated_tool_call"
    assert len(result.tool_calls) == 3


# --- P0-5 iteration budget semantics ----------------------------------

def test_tool_budget_allows_finalisation_after_last_tool():
    # max_iterations=1: one tool executes, then a final decision is
    # still obtained (previously impossible in Mode A).
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        _tool("check_service_status", {"service": "vpn"}),
        _final("VPN degraded."),
    ], max_iterations=1).run("Check VPN status.")
    assert result.success is True
    assert len(result.tool_calls) == 1


def test_invalid_action_does_not_consume_tool_budget():
    invalid = json.dumps({"action": "dance"})
    result = _agent([
        _plan(["check_service_status"], ["check_service_status"]),
        invalid,
        _tool("check_service_status", {"service": "vpn"}),
        _final("VPN degraded."),
    ], max_iterations=1).run("Check VPN status.")
    assert result.success is True
    assert result.invalid_action_retries == 1
    assert len(result.tool_calls) == 1


def test_invalid_action_retry_cap_terminates():
    invalid = json.dumps({"action": "dance"})
    result = _agent([
        _plan([], []),
        invalid, invalid, invalid,
    ], max_iterations=2).run("Hello")
    assert result.success is False
    assert result.termination_reason == "invalid_action_limit_reached"
    assert result.invalid_action_retries == 3


def test_constructor_rejects_invalid_max_identical_calls():
    with pytest.raises(ValueError):
        _agent([], max_identical_calls=0)


# --- Architectural separation -----------------------------------------

def test_mode_a_has_no_jev_client():
    agent = _agent([_plan([], []), _final()])
    assert not hasattr(agent, "jev")
    assert not hasattr(agent, "jev_client")
    result = agent.run("Hello")
    assert result.success is True


def test_mode_b_has_no_escalation_agent():
    agent = HybridAgent(
        llm_client=FakeLLMClient([]),
        jev_client=SimpleNamespace(),
        registry=build_default_registry(),
        enable_escalation=False,
    )
    assert agent.mode == "B"
    assert agent.escalation_agent is None


def test_logger_header_guard_and_version_stamping(tmp_path):
    from evaluation.logger import ExperimentLogger

    legacy_csv = tmp_path / "legacy.csv"
    legacy_csv.write_text("timestamp,run_id,mode\nx,y,A\n", encoding="utf-8")
    logger = ExperimentLogger(
        csv_path=legacy_csv, jsonl_path=tmp_path / "x.jsonl"
    )
    with pytest.raises(ValueError):
        logger._append_csv({"timestamp": "t"})

    fresh = ExperimentLogger(
        csv_path=tmp_path / "fresh.csv",
        jsonl_path=tmp_path / "fresh.jsonl",
    )
    record = fresh.log(
        mode="A", task_id="t",
        metrics={"iterations": 1},
        verification={"outcome": "verified"},
        run_id="A-t-01-x",
        implementation_version="safeguarded_v2",
        safeguard_config='{"mode": "A"}',
    )
    assert record["implementation_version"] == "safeguarded_v2"
    assert record["safeguard_config"] == '{"mode": "A"}'
    assert fresh.read_csv()[0]["implementation_version"] == "safeguarded_v2"


def test_mode_c_escalation_cost_not_double_counted():
    from evaluation.economic_metrics import EconomicMetricsCalculator

    calc = EconomicMetricsCalculator()
    base = {"llm_input_tokens": 1000, "llm_output_tokens": 500,
            "llm_total_tokens": 1500, "escalation_count": 3}
    with_esc = calc.create_task_metrics_from_execution(
        task_id="t", mode="C", execution_metrics=base,
        execution_type="live",
    )
    plain = calc.create_task_metrics_from_execution(
        task_id="t", mode="C",
        execution_metrics={**base, "escalation_count": 0},
        execution_type="live",
    )
    # Escalation tokens are already in the recorded LLM totals;
    # no synthetic per-escalation add-on may be applied.
    assert with_esc.total_estimated_cost == pytest.approx(
        plain.total_estimated_cost
    )
    assert with_esc.escalation_count == 3


def test_mode_c_has_escalation_agent():
    agent = HybridAgent(
        llm_client=FakeLLMClient([]),
        jev_client=SimpleNamespace(),
        registry=build_default_registry(),
        enable_escalation=True,
    )
    assert agent.mode == "C"
    assert agent.escalation_agent is not None
