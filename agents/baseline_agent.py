import json
import re
import time

from dataclasses import dataclass, field
from typing import Any, Optional

from models.llm_client import GroqLLMClient
from tools.registry import (
    ToolRegistry,
    ToolExecutionError,
    build_default_registry
)

from agents.evidence import (
    call_signature,
    required_tools_fulfilled
)
from agents.prompts import (
    build_baseline_system_prompt,
    build_hybrid_planning_prompt,
    build_initial_user_message
)
from agents.specification import (
    assert_tool_authorised,
    validate_task_specification
)


@dataclass
class AgentRunResult:
    task: str
    final_response: str
    success: bool

    iterations: int = 0
    tool_calls: list[dict] = field(default_factory=list)

    llm_input_tokens: int = 0
    llm_output_tokens: int = 0
    llm_total_tokens: int = 0

    llm_latency_seconds: float = 0.0
    tool_latency_seconds: float = 0.0
    total_latency_seconds: float = 0.0

    termination_reason: str = ""

    # Day 1 safeguarded Mode A: shared planning/specification outputs
    # and the invalid-action retry counter (defaults keep historical
    # result construction backward-compatible).
    plan: str = ""
    task_specification: dict = field(default_factory=dict)
    invalid_action_retries: int = 0

    def to_dict(self) -> dict:
        return {
            "task": self.task,
            "final_response": self.final_response,
            "success": self.success,
            "iterations": self.iterations,
            "tool_calls": self.tool_calls,
            "llm_input_tokens": self.llm_input_tokens,
            "llm_output_tokens": self.llm_output_tokens,
            "llm_total_tokens": self.llm_total_tokens,
            "llm_latency_seconds": round(
                self.llm_latency_seconds, 4
            ),
            "tool_latency_seconds": round(
                self.tool_latency_seconds, 4
            ),
            "total_latency_seconds": round(
                self.total_latency_seconds, 4
            ),
            "termination_reason": self.termination_reason,
            "plan": self.plan,
            "task_specification": self.task_specification,
            "invalid_action_retries": self.invalid_action_retries
        }


class BaselineAgent:
    """
    LLM-only customer-support agent (Mode A, safeguarded).

    The Groq LLM controls:
    - Tool selection (within the specification's allowed_tools)
    - Tool argument generation
    - Continuation decisions
    - Completion proposals

    No Jev decisions are used in this agent. Deterministic safeguards
    shared with Modes B and C (specification validation, allowed-tool
    and ticket-authorisation checks, evidence-based completion gate,
    repeated-call guard, tool-call iteration budget) are enforced by
    this loop before execution / before accepting completion.
    """

    def __init__(
        self,
        llm_client: Optional[GroqLLMClient] = None,
        registry: Optional[ToolRegistry] = None,
        max_iterations: int = 5,
        max_identical_calls: int = 2,
        max_invalid_action_retries: Optional[int] = None
    ):
        if max_iterations < 1:
            raise ValueError(
                "max_iterations must be at least 1."
            )

        if max_identical_calls < 1:
            raise ValueError(
                "max_identical_calls must be at least 1."
            )

        if max_invalid_action_retries is not None and max_invalid_action_retries < 0:
            raise ValueError(
                "max_invalid_action_retries must be at least 0."
            )

        self.llm = llm_client or GroqLLMClient()

        self.registry = (
            registry or build_default_registry()
        )

        self.max_iterations = max_iterations
        self.max_identical_calls = max_identical_calls
        # Invalid-action retries do not consume the tool-call budget;
        # they are bounded separately (default: same value as the
        # tool budget), guaranteeing the loop always terminates.
        self.max_invalid_action_retries = (
            max_iterations
            if max_invalid_action_retries is None
            else max_invalid_action_retries
        )

    @staticmethod
    def _parse_action(content: str) -> dict:
        """
        Parse the JSON action returned by the LLM.

        Also handles accidental Markdown code fences.
        """

        if not isinstance(content, str) or not content.strip():
            raise ValueError("LLM returned an empty response.")

        cleaned = content.strip()

        # Remove optional Markdown code fences.
        cleaned = re.sub(
            r"^```(?:json)?\s*",
            "",
            cleaned,
            flags=re.IGNORECASE
        )

        cleaned = re.sub(
            r"\s*```$",
            "",
            cleaned
        )

        try:
            action = json.loads(cleaned)

        except json.JSONDecodeError:
            # Attempt to extract a JSON object if the model
            # accidentally included surrounding text.
            match = re.search(
                r"\{.*\}",
                cleaned,
                flags=re.DOTALL
            )

            if not match:
                raise ValueError(
                    "LLM response did not contain valid JSON."
                )

            action = json.loads(match.group(0))

        if not isinstance(action, dict):
            raise ValueError(
                "LLM action must be a JSON object."
            )

        return action

    def _record_llm_usage(self, result: AgentRunResult, response) -> None:
        result.llm_input_tokens += response.input_tokens
        result.llm_output_tokens += response.output_tokens
        result.llm_total_tokens += response.total_tokens
        result.llm_latency_seconds += response.latency_seconds

    def run(self, task: str) -> AgentRunResult:
        """
        Execute one customer-support task.
        """

        if not isinstance(task, str) or not task.strip():
            raise ValueError(
                "Task must be a non-empty string."
            )

        task = task.strip()

        self.registry.reset_state()

        result = AgentRunResult(
            task=task,
            final_response="",
            success=False
        )

        run_start = time.perf_counter()

        # Phase 1 (shared safeguard): LLM planning + specification
        # validation, identical to Modes B/C. Failure executes no tools.
        available_tools = self.registry.get_tool_descriptions()

        try:
            planning_response = self.llm.generate(
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are the task-planning component of a "
                            "customer-support agent. Return a valid "
                            "structured task specification."
                        )
                    },
                    {
                        "role": "user",
                        "content": build_hybrid_planning_prompt(
                            task=task,
                            available_tools=available_tools
                        )
                    }
                ],
                response_format={"type": "json_object"}
            )

            self._record_llm_usage(result, planning_response)

            planning_data = self._parse_action(planning_response.content)

            plan = planning_data.get("plan")
            specification = planning_data.get("task_specification")

            if not isinstance(plan, str) or not plan.strip():
                raise ValueError("LLM did not provide a usable plan.")

            result.plan = plan.strip()
            result.task_specification = validate_task_specification(
                specification=specification,
                available_tools=available_tools,
                task=task
            )

        except Exception as exc:
            result.termination_reason = "planning_error"
            result.final_response = (
                f"The planning stage could not be completed: {exc}"
            )
            result.total_latency_seconds = (
                time.perf_counter() - run_start
            )
            return result

        required_tools = result.task_specification.get("required_tools", [])

        messages = [
            {
                "role": "system",
                "content": build_baseline_system_prompt(
                    tool_schemas=self.registry.get_llm_tool_schemas(),
                    max_iterations=self.max_iterations,
                    task_specification=result.task_specification
                )
            },
            {
                "role": "user",
                "content": build_initial_user_message(task)
            }
        ]

        call_counts: dict[str, int] = {}
        decisions = 0
        # Hard safety bound: tool decisions + one finalisation
        # decision + bounded invalid-action retries.
        max_decisions = (
            self.max_iterations
            + 1
            + self.max_invalid_action_retries
        )

        while decisions < max_decisions:

            decisions += 1
            result.iterations = decisions

            # Ask the LLM to make the next control decision.
            llm_response = self.llm.generate(
                messages=messages,
                response_format={"type": "json_object"}
            )

            self._record_llm_usage(result, llm_response)

            # Parse the LLM's structured action.
            try:
                action = self._parse_action(
                    llm_response.content
                )

            except ValueError as exc:
                result.final_response = (
                    "I could not interpret the decision "
                    f"returned by the language model: {exc}"
                )

                result.termination_reason = "invalid_llm_response"
                break

            action_type = action.get("action")

            if action_type == "final":

                final_response = action.get("response", "")

                if not isinstance(final_response, str):
                    final_response = ""

                result.final_response = final_response

                # Shared evidence gate: completion is accepted only
                # when every required tool produced valid evidence
                # (vacuously true when required_tools is empty).
                if required_tools_fulfilled(
                    required_tools, result.tool_calls
                ):
                    result.success = bool(final_response.strip())
                    result.termination_reason = (
                        "llm_decided_complete"
                    )
                else:
                    result.success = False
                    result.termination_reason = (
                        "required_tools_not_fulfilled"
                    )

                break

            if action_type != "tool_call":

                result.invalid_action_retries += 1

                if result.invalid_action_retries > self.max_invalid_action_retries:
                    result.termination_reason = (
                        "invalid_action_limit_reached"
                    )
                    result.final_response = (
                        "I could not complete the request because the "
                        "language model repeatedly returned invalid "
                        "actions."
                    )
                    break

                messages.append({
                    "role": "assistant",
                    "content": llm_response.content
                })

                messages.append({
                    "role": "user",
                    "content": (
                        "Invalid action. The action field must be "
                        "'tool_call' or 'final'. Return a valid JSON "
                        "object using the required response format."
                    )
                })

                continue

            # Tool-call budget: counts executions, not decisions.
            # A further tool_call beyond the budget is not executed;
            # a final decision remains available (handled above).
            if len(result.tool_calls) >= self.max_iterations:
                result.termination_reason = (
                    "maximum_iterations_reached"
                )
                result.final_response = (
                    "I could not complete the request within "
                    f"the limit of {self.max_iterations} tool calls. "
                    "Here is the information gathered so far: "
                    + json.dumps(
                        [
                            call["result"]
                            for call in result.tool_calls
                        ],
                        ensure_ascii=False
                    )
                )
                break

            tool_name = action.get("tool_name")
            arguments = action.get("arguments")

            if not isinstance(tool_name, str):
                tool_name = ""

            if not isinstance(arguments, dict):
                arguments = {}

            decision_summary = action.get(
                "decision_summary", ""
            )

            # Shared pre-execution authorisation: allowed-tool
            # filtering + explicit ticket authorisation. Unauthorised
            # selections are never executed (mirrors Modes B/C).
            try:
                assert_tool_authorised(
                    tool_name,
                    result.task_specification,
                    task
                )
            except ValueError:
                result.termination_reason = (
                    "unauthorized_tool_selection"
                )
                result.final_response = (
                    "The agent selected a tool that is not "
                    "authorised for this task. Execution was stopped "
                    "for safety."
                )
                break

            # Shared repeated-call guard: stop before executing an
            # identical call more than max_identical_calls times.
            signature = call_signature(tool_name, arguments)
            call_counts[signature] = call_counts.get(signature, 0) + 1

            if call_counts[signature] > self.max_identical_calls:
                result.termination_reason = "repeated_tool_call"
                result.final_response = (
                    "The agent stopped because it was about to repeat "
                    "the same tool call without a new action."
                )
                break

            # Execute the requested tool.
            tool_start = time.perf_counter()

            try:
                tool_result = self.registry.execute(
                    tool_name,
                    arguments
                )

                execution_status = "success"

            except ToolExecutionError as exc:
                tool_result = {
                    "error": str(exc)
                }

                execution_status = "error"

            except Exception as exc:
                tool_result = {
                    "error": (
                        f"Unexpected tool execution error: {exc}"
                    )
                }

                execution_status = "error"

            tool_latency = (
                time.perf_counter() - tool_start
            )

            result.tool_latency_seconds += tool_latency

            result.tool_calls.append({
                "iteration": decisions,
                "tool_name": tool_name,
                "arguments": arguments,
                "decision_summary": decision_summary,
                "execution_status": execution_status,
                "result": tool_result,
                "latency_seconds": round(
                    tool_latency, 4
                )
            })

            # Add the model's decision and tool result
            # to the conversation history.
            messages.append({
                "role": "assistant",
                "content": llm_response.content
            })

            messages.append({
                "role": "user",
                "content": (
                    "TOOL EXECUTION RESULT:\n"
                    + json.dumps(
                        {
                            "tool_name": tool_name,
                            "execution_status": execution_status,
                            "result": tool_result
                        },
                        ensure_ascii=False
                    )
                    + "\n\nReview this result and decide "
                    "the next action. Return only valid JSON."
                )
            })

        else:
            result.termination_reason = (
                "maximum_iterations_reached"
            )

            result.final_response = (
                "I could not complete the request within "
                f"the limit of {self.max_iterations} tool calls. "
                "Here is the information gathered so far: "
                + json.dumps(
                    [
                        call["result"]
                        for call in result.tool_calls
                    ],
                    ensure_ascii=False
                )
            )

        result.total_latency_seconds = (
            time.perf_counter() - run_start
        )

        return result

    def close(self):
        """Close the underlying Groq client."""
        close_method = getattr(
            self.llm,
            "close",
            None
        )

        if callable(close_method):
            close_method()
