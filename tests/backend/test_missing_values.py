"""Missing value handling tests."""

from app.api.services.metrics import (
    compute_mode_aggregates,
    compute_overview_stats,
)
from app.api.services.normalization import normalize_record


class TestMissingValueHandling:
    """Tests that missing values stay null/N/A, never fabricated as zero."""

    def test_mode_a_jev_tokens_mean_null(self):
        """compute_mode_aggregates: Mode A jev_tokens_mean is None, not 0."""
        records = [
            {"mode": "A", "run_id": "A-t1-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 100, "jev_total_tokens": None,
             "total_latency_seconds": 1.0, "escalation_count": 0},
            {"mode": "A", "run_id": "A-t2-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 200, "jev_total_tokens": None,
             "total_latency_seconds": 2.0, "escalation_count": 0},
        ]
        agg = compute_mode_aggregates(records)
        assert agg["A"]["jev_tokens_mean"] is None

    def test_mode_b_jev_tokens_mean_not_null(self):
        """Mode B jev_tokens_mean is computed when data exists."""
        records = [
            {"mode": "B", "run_id": "B-t1-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 100, "jev_total_tokens": 50,
             "total_latency_seconds": 1.0, "escalation_count": 0},
            {"mode": "B", "run_id": "B-t2-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 200, "jev_total_tokens": 60,
             "total_latency_seconds": 2.0, "escalation_count": 0},
        ]
        agg = compute_mode_aggregates(records)
        assert agg["B"]["jev_tokens_mean"] is not None
        assert agg["B"]["jev_tokens_mean"] == 55.0

    def test_missing_latency_excluded_from_mean(self):
        """Records with missing total_latency_seconds are excluded from latency mean."""
        records = [
            {"mode": "A", "run_id": "A-t1-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 100, "jev_total_tokens": None,
             "total_latency_seconds": 1.0, "escalation_count": 0},
            {"mode": "A", "run_id": "A-t2-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 200, "jev_total_tokens": None,
             "total_latency_seconds": None, "escalation_count": 0},
        ]
        agg = compute_mode_aggregates(records)
        assert agg["A"]["latency_mean"] == 1.0

    def test_cost_fields_null_when_missing(self):
        """Cost fields are None when no cost data."""
        records = [
            {"mode": "A", "run_id": "A-t1-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 100, "jev_total_tokens": None,
             "total_latency_seconds": 1.0, "escalation_count": 0,
             "groq_estimated_cost": None, "jev_estimated_cost": None,
             "total_estimated_cost": None},
        ]
        agg = compute_mode_aggregates(records)
        assert agg["A"]["has_cost_data"] is False
        assert agg["A"]["groq_estimated_cost"] is None
        assert agg["A"]["jev_estimated_cost"] is None
        assert agg["A"]["total_estimated_cost"] is None

    def test_cost_aggregates_only_when_has_data(self):
        """Cost sums only include records with cost data."""
        records = [
            {"mode": "A", "run_id": "A-t1-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 100, "jev_total_tokens": None,
             "total_latency_seconds": 1.0, "escalation_count": 0,
             "groq_estimated_cost": 0.01, "jev_estimated_cost": 0.0,
             "total_estimated_cost": 0.01},
            {"mode": "A", "run_id": "A-t2-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 200, "jev_total_tokens": None,
             "total_latency_seconds": 2.0, "escalation_count": 0,
             "groq_estimated_cost": None, "jev_estimated_cost": None,
             "total_estimated_cost": None},
        ]
        agg = compute_mode_aggregates(records)
        assert agg["A"]["has_cost_data"] is True
        assert agg["A"]["total_estimated_cost"] == 0.01

    def test_normalization_sets_mode_a_jev_null(self):
        """normalize_record enforces Jev fields None for Mode A."""
        raw = {
            "run_id": "A-t1-1", "mode": "A", "task_id": "t1",
            "execution_type": "mocked", "outcome": "verified",
            "agent_reported_success": "true", "repetition": 1,
            "iterations": 1, "tool_calls": 1, "tool_execution_failures": 0,
            "llm_input_tokens": 10, "llm_output_tokens": 5, "llm_total_tokens": 15,
            "jev_input_tokens": 0, "jev_output_tokens": 0, "jev_total_tokens": 0,
            "combined_tokens": 15,
            "llm_latency_seconds": 1.0, "jev_latency_seconds": 0.5,
            "tool_latency_seconds": 0.1, "total_latency_seconds": 1.6,
            "escalation_count": 0, "tool_selection_escalations": 0,
            "completion_escalations": 0, "escalation_succeeded_count": 0,
            "termination_reason": "complete", "error": None,
        }
        normalized = normalize_record(raw)
        assert normalized["jev_input_tokens"] is None
        assert normalized["jev_output_tokens"] is None
        assert normalized["jev_total_tokens"] is None
        assert normalized["jev_latency_seconds"] is None


class TestVerificationOutcomeSeparation:
    """Tests that verified/failed/unverifiable remain separate."""

    def test_three_outcomes_separate_in_aggregates(self):
        """Aggregates track verified, failed, unverifiable separately."""
        records = [
            {"mode": "A", "run_id": "A-t1-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 100, "total_latency_seconds": 1.0, "escalation_count": 0},
            {"mode": "A", "run_id": "A-t2-1", "execution_type": "mocked",
             "outcome": "failed", "agent_reported_success": "false",
             "llm_total_tokens": 100, "total_latency_seconds": 1.0, "escalation_count": 0},
            {"mode": "A", "run_id": "A-t3-1", "execution_type": "mocked",
             "outcome": "unverifiable", "agent_reported_success": "true",
             "llm_total_tokens": 100, "total_latency_seconds": 1.0, "escalation_count": 0},
        ]
        agg = compute_mode_aggregates(records)
        assert agg["A"]["verified_successes"] == 1
        assert agg["A"]["verified_failures"] == 1
        assert agg["A"]["unverifiable"] == 1
        assert agg["A"]["run_count"] == 3

    def test_verified_success_rate_uses_verified_total(self):
        """Verified success rate = verified_succ / run_count."""
        records = [
            {"mode": "A", "run_id": "A-t1-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 100, "total_latency_seconds": 1.0, "escalation_count": 0},
            {"mode": "A", "run_id": "A-t2-1", "execution_type": "mocked",
             "outcome": "failed", "agent_reported_success": "false",
             "llm_total_tokens": 100, "total_latency_seconds": 1.0, "escalation_count": 0},
            {"mode": "A", "run_id": "A-t3-1", "execution_type": "mocked",
             "outcome": "unverifiable", "agent_reported_success": "true",
             "llm_total_tokens": 100, "total_latency_seconds": 1.0, "escalation_count": 0},
        ]
        agg = compute_mode_aggregates(records)
        assert abs(agg["A"]["verified_success_rate"] - 1/3) < 1e-9

    def test_agent_reported_rate_separate(self):
        """Agent-reported success rate is tracked separately."""
        records = [
            {"mode": "A", "run_id": "A-t1-1", "execution_type": "mocked",
             "outcome": "verified", "agent_reported_success": "true",
             "llm_total_tokens": 100, "total_latency_seconds": 1.0, "escalation_count": 0},
            {"mode": "A", "run_id": "A-t2-1", "execution_type": "mocked",
             "outcome": "failed", "agent_reported_success": "true",
             "llm_total_tokens": 100, "total_latency_seconds": 1.0, "escalation_count": 0},
        ]
        agg = compute_mode_aggregates(records)
        assert agg["A"]["verified_success_rate"] == 0.5
        assert agg["A"]["agent_reported_success_rate"] == 1.0