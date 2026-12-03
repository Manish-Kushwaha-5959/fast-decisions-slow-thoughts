"""Experiment metadata endpoint tests."""

from fastapi.testclient import TestClient
from app.api.main import app


class TestExperimentsEndpoint:
    """Tests for GET /api/v1/experiments."""

    def test_returns_200(self):
        """Experiments returns 200."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/experiments")
            assert resp.status_code == 200
            data = resp.json()
            assert "data" in data
            assert "datasets" in data["data"]
            assert "task_definitions" in data["data"]
            assert "mode_definitions" in data["data"]
            assert "verification_outcomes" in data["data"]

    def test_datasets_list(self):
        """Datasets list has expected 3 entries."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/experiments")
            data = resp.json()["data"]
            datasets = data["datasets"]
            assert len(datasets) == 3
            names = {d["name"] for d in datasets}
            assert names == {"historical_mocked", "post_phase11_mocked", "live"}

    def test_dataset_row_counts(self):
        """Dataset row counts match expectations."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/experiments")
            data = resp.json()["data"]
            for d in data["datasets"]:
                if d["name"] == "historical_mocked":
                    assert d["rows"] == 90
                    assert d["cost_fields"] is False
                    assert d["execution_type"] == "mocked"
                elif d["name"] == "post_phase11_mocked":
                    assert d["rows"] == 30
                    assert d["cost_fields"] is True
                    assert d["execution_type"] == "mocked"
                elif d["name"] == "live":
                    assert d["rows"] == 30
                    assert d["cost_fields"] is True
                    assert d["execution_type"] == "live"

    def test_task_definitions_10_tasks(self):
        """10 task definitions present."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/experiments")
            data = resp.json()["data"]
            assert len(data["task_definitions"]) == 10
            for t in data["task_definitions"]:
                assert all(k in t for k in ["id", "description", "category", "difficulty"])

    def test_mode_definitions(self):
        """Mode definitions match A/B/C."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/experiments")
            data = resp.json()["data"]
            assert data["mode_definitions"] == {
                "A": "LLM-only",
                "B": "LLM + Jev hybrid",
                "C": "Hybrid with escalation",
            }

    def test_verification_outcomes(self):
        """Verification outcomes definitions present."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/experiments")
            data = resp.json()["data"]
            assert set(data["verification_outcomes"].keys()) == {"verified", "failed", "unverifiable"}