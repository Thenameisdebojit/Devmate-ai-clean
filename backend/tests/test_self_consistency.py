"""
Tests for self-consistency service (Sprint 7 Phase B).
"""

from fastapi.testclient import TestClient

from backend.services.self_consistency.app import app
from backend.services.self_consistency.core import consensus_from_responses

client = TestClient(app)


def test_consensus_from_responses_empty():
    claims, rate = consensus_from_responses([], n=0)
    assert claims == []
    assert rate == 0.0


def test_consensus_from_responses_single_response():
    # One response with one claim
    claims, rate = consensus_from_responses(["Python is popular[1]."], n=1)
    assert len(claims) >= 1
    assert all("agreement_rate" in c and "support_count" in c for c in claims)
    assert rate >= 0.0 and rate <= 1.0


def test_consensus_from_responses_agreement():
    # Two responses with same claim (normalized) -> agreement 1.0 for that claim
    r1 = "Python is very popular[1]."
    r2 = "Python is very popular[1]. It is used widely[2]."
    claims, rate = consensus_from_responses([r1, r2], n=2)
    assert len(claims) >= 1
    # The claim "Python is very popular" should appear in both
    popular_claims = [c for c in claims if "popular" in c["text"].lower()]
    assert len(popular_claims) >= 1
    assert popular_claims[0]["agreement_rate"] == 1.0
    assert popular_claims[0]["support_count"] == 2


def test_consensus_from_responses_partial_agreement():
    r1 = "Python is popular[1]."
    r2 = "JavaScript is popular[1]."
    claims, rate = consensus_from_responses([r1, r2], n=2)
    # Different claims -> each has agreement 0.5 (in 1 of 2)
    assert len(claims) >= 1
    assert all(0 <= c["agreement_rate"] <= 1 for c in claims)


def test_self_consistency_endpoint_contract():
    # Without model_router running we expect 502 or success; test request shape
    payload = {
        "query": "What is Python?",
        "sources": [{"id": 1, "title": "Python", "url": "https://example.com", "snippet": "Python is a language."}],
        "n_samples": 2,
        "user_tier": "free",
    }
    # May get 502 if model_router not up; we only check that endpoint accepts body
    resp = client.post("/api/v1/self-consistency", json=payload)
    assert resp.status_code in (200, 502)
    if resp.status_code == 200:
        data = resp.json()
        assert "consensus_claims" in data
        assert "agreement_rate" in data
        assert "model_used" in data
        assert "n_samples" in data


def test_health():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
