"""Mode comparison endpoint tests."""

from fastapi.testclient import TestClient
from app.api.main import app


class TestModeComparison:
    """Tests for GET /api/v1/comparisons/modes."""

    def test_returns_200(self):
        """Mode comparison returns 200."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            assert resp.status_code == 200

    def test_baseline_mode_a(self):
        """Default baseline is Mode A."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            assert data["baseline_mode"] == "A"

    def test_compared_modes_bc(self):
        """Compared modes are B and C."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            assert data["compared_modes"] == ["B", "C"]

    def test_success_rates_present(self):
        """Verified and agent rates present for all modes."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            for mode in ("A", "B", "C"):
                assert "verified_rate" in data["success_rate_comparison"][mode]
                assert "agent_rate" in data["success_rate_comparison"][mode]

    def test_mode_a_verified_rate(self):
        """Mode A verified rate ~0.92."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            assert abs(data["success_rate_comparison"]["A"]["verified_rate"] - 0.92) < 1e-9

    def test_mode_b_verified_rate(self):
        """Mode B verified rate 1.0."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            assert data["success_rate_comparison"]["B"]["verified_rate"] == 1.0

    def test_agent_rates_separate(self):
        """Agent-reported rates kept separate from verified rates."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            # Mode A: both 0.92
            assert data["success_rate_comparison"]["A"]["verified_rate"] == data["success_rate_comparison"]["A"]["agent_rate"]
            # Mode B: verified=1.0, agent=0.96
            assert data["success_rate_comparison"]["B"]["verified_rate"] != data["success_rate_comparison"]["B"]["agent_rate"]

    def test_latency_comparison(self):
        """Latency means present."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            for mode in ("A", "B", "C"):
                assert "mean" in data["latency_comparison"][mode]

    def test_token_comparison(self):
        """Token comparison has LLM and Jev means."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            assert data["token_comparison"]["A"]["jev_mean"] is None
            assert data["token_comparison"]["B"]["jev_mean"] is not None

    def test_cost_comparison(self):
        """Cost comparison has data when Phase 11 available."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes")
            data = resp.json()["data"]
            assert data["cost_comparison"]["has_cost_data"] is True

    def test_baseline_mode_param(self):
        """baseline_mode parameter is currently ignored by backend (always returns A)."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/comparisons/modes?baseline_mode=B")
            data = resp.json()["data"]
            # Backend currently ignores baseline_mode param and always uses A
            assert data["baseline_mode"] == "A"
