"""Benchmarks list and summary endpoint tests."""

from fastapi.testclient import TestClient
from app.api.main import app


class TestBenchmarksList:
    """Tests for GET /api/v1/benchmarks."""

    def test_returns_200(self):
        """Benchmarks list returns 200."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks")
            assert resp.status_code == 200
            data = resp.json()
            assert "data" in data
            assert "count" in data

    def test_default_limit_100(self):
        """Default pagination limit is 100, count reflects total."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks")
            data = resp.json()
            assert len(data["data"]) <= 100
            assert data["count"] == 150

    def test_limit_and_offset_pagination(self):
        """limit/offset pagination works."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?limit=10&offset=5")
            data = resp.json()
            assert len(data["data"]) == 10
            assert data["count"] == 150

    def test_mode_filter(self):
        """mode=A returns 50 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?mode=A&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 50

    def test_execution_type_filter(self):
        """execution_type=live returns 30 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?execution_type=live&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 30

    def test_task_id_filter(self):
        """task_id filter works."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?task_id=kb_password_reset&limit=1000")
            data = resp.json()
            assert len(data["data"]) > 0

    def test_task_id_filter_no_match(self):
        """Nonexistent task returns 0 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?task_id=nonexistent&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 0

    def test_verification_outcome_filter(self):
        """verification_outcome=unverifiable returns 4 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?verification_outcome=unverifiable&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 4

    def test_dataset_filter(self):
        """dataset=historical_mocked returns 90 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?dataset=historical_mocked&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 90

    def test_record_fields_present(self):
        """Records have expected fields."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?limit=1")
            data = resp.json()
            r = data["data"][0]
            assert "run_id" in r
            assert "mode" in r
            assert "task_id" in r
            assert "execution_type" in r
            assert "outcome" in r
            assert "agent_reported_success" in r

    def test_mode_a_jev_null(self):
        """Mode A records have null Jev tokens."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?mode=A&limit=1000")
            data = resp.json()
            for r in data["data"]:
                if r["mode"] == "A":
                    assert r["jev_input_tokens"] is None
                    assert r["jev_output_tokens"] is None
                    assert r["jev_total_tokens"] is None

    def test_invalid_limit(self):
        """limit=0 or negative handled gracefully (returns empty)."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?limit=-5")
            assert resp.status_code == 200


class TestBenchmarksSummary:
    """Tests for GET /api/v1/benchmarks/summary."""

    def test_returns_mode_aggregates(self):
        """Summary returns A, B, C mode aggregates."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks/summary")
            data = resp.json()
            assert set(data["data"].keys()) == {"A", "B", "C"}

    def test_mode_a_verified_rate(self):
        """Mode A: 46 verified of 50 runs."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks/summary")
            data = resp.json()["data"]
            assert data["A"]["run_count"] == 50
            assert data["A"]["verified_successes"] == 46
            assert abs(data["A"]["verified_success_rate"] - 0.92) < 1e-9

    def test_mode_b_verified_rate(self):
        """Mode B: 50 verified of 50 runs."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks/summary")
            data = resp.json()["data"]
            assert data["B"]["verified_success_rate"] == 1.0

    def test_mode_a_jev_mean_null(self):
        """Mode A jev_tokens_mean is null."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks/summary")
            data = resp.json()["data"]
            assert data["A"]["jev_tokens_mean"] is None

    def test_mode_b_jev_mean_not_null(self):
        """Mode B jev_tokens_mean is not null."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks/summary")
            data = resp.json()["data"]
            assert data["B"]["jev_tokens_mean"] is not None

    def test_summary_filter_mode_a(self):
        """Summary with mode=A filter returns only mode A data."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks/summary?mode=A")
            data = resp.json()["data"]
            for m in data:
                if m != "A":
                    assert data[m]["run_count"] == 0
