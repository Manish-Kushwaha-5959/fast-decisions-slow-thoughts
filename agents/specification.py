"""Shared task-specification validation for all agent modes.

Extracted verbatim from ``HybridAgent._validate_task_specification``
(Day 1 safeguard harmonisation) so Modes A, B and C enforce identical
specification, allowed-tool and ticket-authorisation rules. Behaviour
is intentionally unchanged; ``HybridAgent._validate_task_specification``
now delegates here.
"""

import re


_TICKET_REQUEST_PATTERN = re.compile(
    r"\b(create|open|raise|file|submit|log)\b"
    r".{0,50}\b(ticket|support ticket)\b"
    r"|\b(ticket|support ticket)\b"
    r".{0,50}\b(create|open|raise|file|submit|log)\b",
    flags=re.IGNORECASE,
)


def ticket_explicitly_requested(task: str) -> bool:
    """True when the user text explicitly asks for a support ticket."""
    return re.search(_TICKET_REQUEST_PATTERN, task) is not None


def validate_task_specification(
    specification: dict,
    available_tools: dict[str, str],
    task: str,
) -> dict:
    """Validate a planner task specification; return a cleaned copy."""

    if not isinstance(specification, dict):
        raise ValueError(
            "Task specification must be a JSON object."
        )

    required_fields = {
        "objective",
        "required_outcomes",
        "allowed_tools",
        "required_tools",
        "completion_criteria"
    }

    if set(specification.keys()) != required_fields:
        raise ValueError(
            "Task specification must contain exactly: "
            f"{sorted(required_fields)}"
        )

    objective = specification["objective"]
    outcomes = specification["required_outcomes"]
    allowed_tools = specification["allowed_tools"]
    required_tools = specification["required_tools"]
    criteria = specification["completion_criteria"]

    if not isinstance(objective, str) or not objective.strip():
        raise ValueError("Task objective must be a non-empty string.")

    if (
        not isinstance(outcomes, list)
        or not outcomes
        or not all(
            isinstance(item, str) and item.strip()
            for item in outcomes
        )
    ):
        raise ValueError(
            "required_outcomes must be a non-empty list of strings."
        )

    if (
        not isinstance(allowed_tools, list)
        or not all(
            isinstance(item, str) and item in available_tools
            for item in allowed_tools
        )
    ):
        raise ValueError(
            "allowed_tools contains an invalid or unregistered tool."
        )

    if len(allowed_tools) != len(set(allowed_tools)):
        raise ValueError("allowed_tools must not contain duplicates.")

    # Day 2 explicit empty-list semantics (all modes, shared here):
    # - allowed_tools empty AND required_tools empty: a genuinely
    #   tool-free request (e.g. a greeting). No tool can execute
    #   (the allowed list is empty), so a safe final response with
    #   zero executions is the defined behaviour. Modes reach it by
    #   different routes (B/C: ControlLoop no-tool shortcut; A:
    #   vacuous evidence gate on `final`) but with the same outcome.
    #   On this benchmark every headline task's independent
    #   verification requires a tool, so such a spec can never be
    #   *verified* successful -- agent-reported vs verified stays
    #   separated, and the spec audit flags empty lists.
    # - allowed_tools empty but required_tools non-empty: rejected
    #   by the required-subset check below (planning_error, zero
    #   tools) in every mode. Tools are required but none permitted.
    # Empty required_tools with a non-empty allowed list remains
    # legal (vacuous evidence gate, audited; see agents/evidence.py).

    if (
        not isinstance(required_tools, list)
        or not all(
            isinstance(item, str) and item.strip()
            for item in required_tools
        )
    ):
        raise ValueError(
            "required_tools must be a list of strings."
        )

    # Every required tool must be among the allowed tools.
    for tool in required_tools:
        if tool not in allowed_tools:
            raise ValueError(
                "Required tool is not in allowed_tools: "
                f"{tool}"
            )

    if (
        not isinstance(criteria, list)
        or not criteria
        or not all(
            isinstance(item, str) and item.strip()
            for item in criteria
        )
    ):
        raise ValueError(
            "completion_criteria must be a non-empty list of strings."
        )

    # Creating a support ticket is a state-changing action.
    # Require explicit user authorisation independently of
    # the planner's interpretation.
    if "create_support_ticket" in allowed_tools:
        if not ticket_explicitly_requested(task):
            raise ValueError(
                "Support-ticket creation was not explicitly "
                "requested by the user."
            )

    return {
        "objective": objective.strip(),
        "required_outcomes": [
            item.strip() for item in outcomes
        ],
        "allowed_tools": allowed_tools.copy(),
        "required_tools": [item.strip() for item in required_tools],
        "completion_criteria": [
            item.strip() for item in criteria
        ]
    }


def assert_tool_authorised(tool_name: str, specification: dict, task: str) -> None:
    """Raise ValueError unless *tool_name* may execute under *specification*.

    Defence-in-depth on top of specification validation: even a
    hand-built specification cannot authorise ticket creation without
    an explicit request in the user text.
    """
    allowed_tools = specification.get("allowed_tools", [])
    if tool_name not in allowed_tools:
        raise ValueError(
            f"Tool '{tool_name}' is not in allowed_tools for this task."
        )
    if tool_name == "create_support_ticket" and not ticket_explicitly_requested(task):
        raise ValueError(
            "Support-ticket creation was not explicitly requested by the user."
        )
