"""Health endpoint tests."""

import pytest
from fastapi.testclient import TestClient

from app.api.main import app


class TestHealthEndpoint:
    """Tests for GET /api/v1/health."""

    def test_health_returns_ok(self):
        """Health check returns 200 with status ok."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/health")
            assert resp.status_code == 200
            data = resp.json()
            assert data["status"] == "ok"
            assert "timestamp" in data
            assert data["version"] == "v1"

    def test_health_response_shape(self):
        """Health response matches documented schema."""
        with TestClient(app) as client:
            resp = client.get("/api/v1/health")
            data = resp.json()
            assert isinstance(data["timestamp"], str)
            assert isinstance(data["version"], str)
