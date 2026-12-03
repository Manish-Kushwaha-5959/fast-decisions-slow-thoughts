"""Shared pytest fixtures for backend API tests."""

import sys
from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from app.api.main import app  # noqa: E402

# Fixture: app with startup event triggered (TestClient triggers startup on context manager)
client = TestClient(app)


@pytest.fixture
def api_client():
    """Provide a TestClient with lifespan startup executed."""
    with TestClient(app) as client:
        yield client
