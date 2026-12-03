"""Escalation summary endpoint tests."""

from fastapi.testclient import TestClient
from app.api.main import app


class TestEscalationSummary:
    """Tests for GET /api/v1/escalations/summary."""

    def test_returns_200(self):
        """Escalation summary returns 200."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/escalations/summary")
            assert resp.status_code == 200
            data = resp.json()
            assert "data" in data
            assert "per_mode" in data["data"]
            assert "overall" in data["data"]

    def test_per_mode_structure(self):
        """Per-mode entry has count, tool_selection, completion, succeeded, frequency."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/escalations/summary")
            data = resp.json()["data"]
            for mode in ("A", "B", "C"):
                entry = data["per_mode"][mode]
                assert set(entry.keys()) == {"count", "tool_selection", "completion", "succeeded", "frequency"}

    def test_overall_structure(self):
        """Overall entry has total_escalations, overall_frequency, success_rate_after_escalation, breakdown."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/escalations/summary")
            data = resp.json()["data"]
            ov = data["overall"]
            assert "total_escalations" in ov
            assert "overall_frequency" in ov
            assert "success_rate_after_escalation" in ov
            assert "escalation_breakdown" in ov

    def test_no_escalations_zero(self):
        """When no escalation events exist, counts are zero, not fabricated."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/escalations/summary")
            data = resp.json()["data"]
            assert data["overall"]["total_escalations"] == 0
            assert data["overall"]["overall_frequency"] == 0
            assert data["overall"]["success_rate_after_escalation"] is None

    def test_per_mode_zero_when_none(self):
        """Each mode shows 0 escalations when there are none."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/escalations/summary")
            data = resp.json()["data"]
            for mode in ("A", "B", "C"):
                assert data["per_mode"][mode]["count"] == 0
                assert data["per_mode"][mode]["frequency"] == 0

    def test_tool_selection_pct_none_when_zero(self):
        """tool_selection_pct is None when no escalations (not zero)."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/escalations/summary")
            data = resp.json()["data"]
            assert data["overall"]["escalation_breakdown"]["tool_selection_pct"] is None
            assert data["overall"]["escalation_breakdown"]["completion_pct"] is None