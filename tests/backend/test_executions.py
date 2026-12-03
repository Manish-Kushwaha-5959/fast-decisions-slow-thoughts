"""Executions list and detail endpoint tests."""

from fastapi.testclient import TestClient
from app.api.main import app


class TestExecutionsList:
    """Tests for GET /api/v1/executions."""

    def test_returns_200(self):
        """Executions list returns 200."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions")
            assert resp.status_code == 200

    def test_default_limit_100(self):
        """Default pagination."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions")
            data = resp.json()
            assert data["count"] == 150

    def test_execution_type_filter_live(self):
        """execution_type=live returns 30 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions?execution_type=live&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 30

    def test_mode_filter_a(self):
        """mode=A returns 50 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions?mode=A&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 50

    def test_verification_outcome_filter(self):
        """verification_outcome filters work."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions?verification_outcome=unverifiable&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 4

    def test_task_id_filter(self):
        """task_id filter works."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions?task_id=kb_password_reset&limit=1000")
            data = resp.json()
            assert len(data["data"]) > 0

    def test_dataset_filter_historical(self):
        """dataset=historical_mocked returns 90 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions?dataset=historical_mocked&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 90

    def test_record_fields_present(self):
        """Records have expected fields."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions?limit=1")
            data = resp.json()
            r = data["data"][0]
            assert all(k in r for k in ["run_id", "mode", "task_id", "execution_type", "outcome"])


class TestExecutionDetail:
    """Tests for GET /api/v1/executions/{run_id}."""

    def test_returns_200(self):
        """Execution detail returns 200 with full record."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions/A-kb_password_reset-01-532312")
            assert resp.status_code == 200
            data = resp.json()
            assert "data" in data
            assert "verification" in data
            assert "task_definition" in data

    def test_record_has_all_fields(self):
        """Execution detail has all normalized record fields."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions/A-kb_password_reset-01-532312")
            data = resp.json()
            r = data["data"]
            assert all(k in r for k in [
                "run_id", "mode", "task_id", "execution_type", "repetition",
                "outcome", "agent_reported_success", "iterations", "tool_calls",
                "tool_execution_failures", "llm_input_tokens", "llm_output_tokens",
                "llm_total_tokens", "jev_input_tokens", "jev_output_tokens",
                "jev_total_tokens", "combined_tokens"
            ])

    def test_jev_null_for_mode_a(self):
        """Mode A has null Jev tokens in detail."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions/A-kb_password_reset-01-532312")
            data = resp.json()
            assert data["data"]["jev_input_tokens"] is None
            assert data["data"]["jev_output_tokens"] is None

    def test_404_unknown_run_id(self):
        """Unknown run_id returns 404."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/executions/nonexistent-run-id-12345")
            assert resp.status_code == 404
            data = resp.json()
            assert data["detail"]["error"]["code"] == "NOT_FOUND"
            assert data["detail"]["error"]["message"] == "Execution record not found"
