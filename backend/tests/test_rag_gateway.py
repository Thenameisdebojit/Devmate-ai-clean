"""Tests for RAG gateway (Phase 2 Sprint 8)."""

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from backend.services.rag_gateway.app import app

client = TestClient(app)


@pytest.fixture
def mock_all_services():
    """Mock search_retrieve, generate_answer, verify_citations, hallucination_score."""
    with patch("backend.services.rag_gateway.app.search_retrieve", new_callable=AsyncMock) as m_search:
        with patch("backend.services.rag_gateway.app.generate_answer", new_callable=AsyncMock) as m_gen:
            with patch("backend.services.rag_gateway.app.verify_citations", new_callable=AsyncMock) as m_verify:
                with patch("backend.services.rag_gateway.app.hallucination_score", new_callable=AsyncMock) as m_score:
                    m_search.return_value = (
                        [
                            {"id": "1", "url": "https://example.com/1", "title": "Doc 1", "snippet": "Snippet one."},
                            {"id": "2", "url": "https://example.com/2", "title": "Doc 2", "snippet": "Snippet two."},
                        ],
                        False,
                    )
                    m_gen.return_value = ("Answer with [1] and [2].", "llama-3.3-70b")
                    m_verify.return_value = [
                        {"text": "Answer with [1] and [2].", "citation_ids": [1, 2], "status": "verified", "confidence": 0.9},
                    ]
                    m_score.return_value = {
                        "hallucination_score": 0.0,
                        "total_claims": 1,
                        "verified": 1,
                        "unverified": 0,
                        "no_citation": 0,
                        "average_confidence": 0.9,
                    }
                    yield m_search, m_gen, m_verify, m_score


def test_rag_gateway_health():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_rag_gateway_search_returns_openapi_shape(mock_all_services):
    resp = client.post("/api/v1/search", json={"query": "What is Python?"})
    assert resp.status_code == 200
    data = resp.json()
    assert "query_id" in data
    assert data["response"] == "Answer with [1] and [2]."
    assert data["model_used"] == "llama-3.3-70b"
    assert data["hallucination_score"] == 0.0
    assert data["cache_hit"] is False
    assert "latency_ms" in data
    assert len(data["citations"]) == 2
    assert data["citations"][0]["id"] == 1
    assert data["citations"][0]["title"] == "Doc 1"
    assert data["citations"][0]["snippet"] == "Snippet one."


def test_rag_gateway_search_rejects_empty_query():
    resp = client.post("/api/v1/search", json={"query": ""})
    assert resp.status_code == 422  # validation error


def test_rag_gateway_search_rejects_whitespace_only():
    resp = client.post("/api/v1/search", json={"query": "   "})
    assert resp.status_code == 400
    assert "empty" in resp.json().get("detail", "").lower()


def test_rag_gateway_history_returns_stub():
    resp = client.get("/api/v1/history")
    assert resp.status_code == 200
    data = resp.json()
    assert data["items"] == []
    assert data["total"] == 0
    assert "limit" in data
    assert "offset" in data


def test_rag_gateway_search_by_id_returns_404():
    resp = client.get("/api/v1/search/some-uuid")
    assert resp.status_code == 404
    assert "not found" in resp.json().get("detail", "").lower()


def test_rag_gateway_stream_requires_q():
    resp = client.get("/api/v1/search/stream")
    assert resp.status_code == 422  # missing q


def test_rag_gateway_stream_returns_sse():
    async def fake_events():
        yield 'data: {"type": "token", "content": "Hi"}\n\n'
        yield 'data: {"type": "done"}\n\n'
    with patch("backend.services.rag_gateway.app.search_retrieve", new_callable=AsyncMock) as m_search:
        with patch("backend.services.rag_gateway.app.generate_stream_events", side_effect=lambda q, h, **kw: fake_events()):
            m_search.return_value = ([{"title": "T", "snippet": "S", "url": "U"}], False)
            resp = client.get("/api/v1/search/stream?q=hello")
    assert resp.status_code == 200
    assert "text/event-stream" in resp.headers.get("content-type", "")
    body = resp.text
    assert "token" in body or "done" in body


def test_rag_gateway_metrics_empty():
    """GET /api/v1/metrics returns structure even with no prior searches."""
    resp = client.get("/api/v1/metrics")
    assert resp.status_code == 200
    data = resp.json()
    assert "hallucination_rate_rolling" in data
    assert "verification_coverage" in data
    assert "claim_count_total" in data
    assert "sample_size" in data


def test_rag_gateway_prometheus_metrics():
    """GET /metrics returns Prometheus text format (Sprint 2)."""
    resp = client.get("/metrics")
    assert resp.status_code == 200
    assert "text/plain" in (resp.headers.get("content-type") or "")
    body = resp.text
    assert "rag_hallucination_rate_rolling" in body
    assert "rag_verification_coverage" in body
    assert "# TYPE" in body


def test_rag_gateway_feedback():
    """POST /api/v1/feedback accepts query_id, response_accurate, comment."""
    resp = client.post(
        "/api/v1/feedback",
        json={"query_id": "test-uuid", "response_accurate": True, "comment": "Good"},
    )
    assert resp.status_code == 200
    assert resp.json().get("status") == "ok"
