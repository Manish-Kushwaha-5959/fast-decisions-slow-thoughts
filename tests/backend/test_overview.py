"""Overview endpoint tests."""

from fastapi.testclient import TestClient
from app.api.main import app


class TestOverviewEndpoint:
    """Tests for GET /api/v1/overview."""

    def test_returns_200(self):
        """Overview returns 200."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/overview")
            assert resp.status_code == 200
            data = resp.json()
            assert isinstance(data, dict)

    def test_has_expected_fields(self):
        """Overview data has expected top-level fields."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/overview")
            data = resp.json()["data"]
            assert "total_runs" in data
            assert "mocked_runs" in data
            assert "live_runs" in data
            assert "mode_distribution" in data
            assert "verification_distribution" in data
            assert "latency_stats" in data
            assert "token_means" in data
            assert "escalation_stats" in data
            assert "cost_aggregates" in data

    def test_record_counts_correct(self):
        """Counts match dataset structure."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/overview")
            data = resp.json()["data"]
            # Historical: 60 mocked + 30 live = 90
            # Post-Phase 11: 30 mocked
            # Demo: 30 mocked
            assert data["total_runs"] == 150
            assert data["mocked_runs"] == 120
            assert data["live_runs"] == 30

    def test_mode_distribution(self):
        """Mode distribution: A=50, B=50, C=50."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/overview")
            data = resp.json()["data"]
            assert data["mode_distribution"] == {"A": 50, "B": 50, "C": 50}

    def test_verification_distribution(self):
        """Verification: 146 verified, 0 failed, 4 unverifiable."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/overview")
            data = resp.json()["data"]
            assert data["verification_distribution"] == {"verified": 146, "failed": 0, "unverifiable": 4}

    def test_cost_aggregates_present_when_phase11(self):
        """Cost aggregates shown when Phase 11 data exists."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/overview")
            data = resp.json()["data"]
            assert data["cost_aggregates"]["has_cost_data"] is True


class TestOverviewResearchIntegrity:
    """Research integrity checks for overview data."""

    def test_unverifiable_not_in_verified_failed(self):
        """Unverifiable count is separate from verified+failed."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/overview")
            data = resp.json()["data"]
            ov = data["verification_distribution"]
            assert ov["verified"] + ov["failed"] + ov["unverifiable"] == data["total_runs"]

    def test_token_means_exclude_missing(self):
        """Token means only include records with data."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/overview")
            data = resp.json()["data"]
            # Some Mode A records have null jev_total_tokens, those should be excluded from mean
            assert data["token_means"]["llm_mean"] is not None
            assert data["token_means"]["jev_mean"] is not None
