# Phase 1 – PoC app tests (FastAPI)
"""Test health and mock search endpoints."""
import pytest
from fastapi.testclient import TestClient

from poc_app import app

client = TestClient(app)


def test_health() -> None:
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_search_mock() -> None:
    r = client.post("/search")
    assert r.status_code == 200
    data = r.json()
    assert "query_id" in data
    assert "response" in data
    assert "citations" in data
    assert "hallucination_score" in data
    assert len(data["citations"]) >= 1


def test_search_stream_mock() -> None:
    r = client.get("/search/stream?q=test")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/event-stream")
    # Read a few lines
    lines = r.text.strip().split("\n")
    assert any("token" in line for line in lines)
    assert any("done" in line for line in lines)
