"""Shared deterministic evidence predicates for agent control loops.

Extracted verbatim from ``ControlLoop`` (Day 1 safeguard
harmonisation) so Modes A, B and C apply identical evidence rules.
``ControlLoop``'s static helpers now delegate here; behaviour is
unchanged. The independent verifier in ``evaluation/task_verifier.py``
deliberately keeps its own copy so verification never depends on
agent internals.
"""

import json


def call_signature(tool_name: str, arguments: dict) -> str:
    return json.dumps(
        {
            "tool_name": tool_name,
            "arguments": arguments
        },
        sort_keys=True,
        ensure_ascii=False
    )


def has_valid_evidence(
    tool_name: str,
    execution_status: str,
    tool_result: dict
) -> bool:
    """
    Check whether a successful tool execution produced useful,
    structurally valid evidence.
    """

    if execution_status != "success":
        return False

    if not isinstance(tool_result, dict):
        return False

    if "error" in tool_result:
        return False

    if tool_name == "check_service_status":
        return (
            isinstance(tool_result.get("service"), str)
            and bool(tool_result["service"].strip())
            and tool_result.get("status")
            in {"operational", "degraded", "outage"}
            and tool_result.get("source") == "local_simulation"
        )

    if tool_name == "search_knowledge_base":
        results = tool_result.get("results")

        return (
            isinstance(results, list)
            and len(results) > 0
            and tool_result.get("result_count", 0) > 0
        )

    if tool_name == "create_support_ticket":
        return (
            isinstance(tool_result.get("ticket_id"), str)
            and bool(tool_result["ticket_id"])
            and tool_result.get("status") == "created"
            and tool_result.get("simulation") is True
        )

    # Generic fallback for future registered tools.
    return bool(tool_result)


def get_fulfilled_required_tools(
    required_tools: list[str],
    tool_history: list[dict]
) -> list[str]:
    """Return required tools that have produced valid evidence."""

    fulfilled = set()

    for call in tool_history:
        if has_valid_evidence(
            call["tool_name"],
            call["execution_status"],
            call["result"]
        ):
            fulfilled.add(call["tool_name"])

    return [
        tool for tool in required_tools
        if tool in fulfilled
    ]


def required_tools_fulfilled(
    required_tools: list[str],
    tool_history: list[dict]
) -> bool:
    """
    True only when every mandatory tool has executed successfully
    and produced structurally valid evidence.

    An empty required_tools list imposes no evidence requirement
    and therefore returns True.
    """
    if not required_tools:
        return True

    fulfilled = get_fulfilled_required_tools(
        required_tools,
        tool_history
    )

    return len(fulfilled) == len(required_tools)
