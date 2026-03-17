from fastapi.testclient import TestClient

from backend.services.hallucination_scoring.app import app
from backend.services.hallucination_scoring.core import (
    compute_hallucination_score,
    summarize_claims,
)


client = TestClient(app)


def test_compute_hallucination_score_edges():
    # No claims -> 0.0
    assert compute_hallucination_score([]) == 0.0

    # All verified -> 0.0
    claims_verified = [{"status": "verified", "confidence": 0.9}]
    assert compute_hallucination_score(claims_verified) == 0.0

    # All unverified -> 1.0
    claims_unverified = [{"status": "unverified", "confidence": 0.0}]
    assert compute_hallucination_score(claims_unverified) == 1.0


def test_summarize_claims_mixed():
    claims = [
        {"status": "verified", "confidence": 0.9},
        {"status": "unverified", "confidence": 0.1},
        {"status": "no_citation", "confidence": 0.0},
    ]
    summary = summarize_claims(claims)
    assert summary["total_claims"] == 3
    assert summary["verified"] == 1
    assert summary["unverified"] == 1
    assert summary["no_citation"] == 1
    assert 0.0 <= summary["hallucination_score"] <= 1.0
    assert summary["confidence_level"] in ("low", "medium", "high")


def test_hallucination_score_endpoint_roundtrip():
    payload = {
        "claims": [
            {
                "text": "Python is very popular",
                "citation_ids": [1],
                "status": "verified",
                "confidence": 0.9,
            },
            {
                "text": "It was invented in 1995",
                "citation_ids": [1],
                "status": "unverified",
                "confidence": 0.0,
            },
        ]
    }
    resp = client.post("/api/v1/hallucination-score", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_claims"] == 2
    assert data["verified"] == 1
    assert data["unverified"] == 1
    assert 0.0 <= data["hallucination_score"] <= 1.0
    assert data["confidence_level"] in ("low", "medium", "high")

