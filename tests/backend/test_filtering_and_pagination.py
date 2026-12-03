"""Combined filter and pagination tests."""

from fastapi.testclient import TestClient
from app.api.main import app


class TestCombinedFilters:
    """Tests for combined filter parameters."""

    def test_mode_and_execution_type(self):
        """mode=A & execution_type=mocked returns records matching both."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?mode=A&execution_type=mocked&limit=1000")
            data = resp.json()
            for r in data["data"]:
                assert r["mode"] == "A"
                assert r["execution_type"] == "mocked"

    def test_mode_and_outcome(self):
        """mode=A & verification_outcome=verified."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?mode=A&verification_outcome=verified&limit=1000")
            data = resp.json()
            for r in data["data"]:
                assert r["mode"] == "A"
                assert r["outcome"] == "verified"

    def test_dataset_and_mode(self):
        """dataset=historical_mocked & mode=A."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?dataset=historical_mocked&mode=A&limit=1000")
            data = resp.json()
            for r in data["data"]:
                assert r["dataset"] == "historical_mocked"
                assert r["mode"] == "A"

    def test_dataset_historical_and_execution_live(self):
        """dataset=historical_mocked & execution_type=live returns 30 live records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?dataset=historical_mocked&execution_type=live&limit=1000")
            data = resp.json()
            assert len(data["data"]) == 30
            for r in data["data"]:
                assert r["dataset"] == "historical_mocked"
                assert r["execution_type"] == "live"


class TestPagination:
    """Tests for limit/offset pagination."""

    def test_offset_0_limit_10(self):
        """First 10 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?limit=10&offset=0")
            data = resp.json()
            assert len(data["data"]) == 10

    def test_offset_10_limit_10(self):
        """Next 10 records."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?limit=10&offset=10")
            data = resp.json()
            assert len(data["data"]) == 10

    def test_offset_beyond_total(self):
        """Offset beyond total returns empty list."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?limit=10&offset=200")
            data = resp.json()
            assert len(data["data"]) == 0
            assert data["count"] == 150

    def test_limit_none_returns_all(self):
        """limit not specified or high returns all (bounded by MAX_LIMIT)."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?limit=1000")
            data = resp.json()
            assert len(data["data"]) == 150


class TestInvalidQueryParams:
    """Tests for invalid query parameter handling."""

    def test_invalid_mode(self):
        """Invalid mode returns 200 with 0 results (not 422)."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?mode=Z")
            assert resp.status_code == 200
            data = resp.json()
            assert data["count"] == 0

    def test_invalid_execution_type(self):
        """Invalid execution_type returns 200 with 0 results."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?execution_type=invalid")
            assert resp.status_code == 200
            data = resp.json()
            assert data["count"] == 0

    def test_invalid_verification_outcome(self):
        """Invalid verification_outcome returns 200 with 0 results."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?verification_outcome=invalid")
            assert resp.status_code == 200
            data = resp.json()
            assert data["count"] == 0

    def test_invalid_dataset(self):
        """Invalid dataset returns 200 with 0 results."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/benchmarks?dataset=invalid_dataset")
            assert resp.status_code == 200
            data = resp.json()
            assert data["count"] == 0