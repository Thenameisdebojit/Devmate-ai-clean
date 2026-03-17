from fastapi.testclient import TestClient

from backend.services.citation_verifier.app import app
from backend.services.citation_verifier.core import (
    Claim,
    extract_claims,
    extract_claims_enhanced,
    verify_claims,
)


client = TestClient(app)


def test_extract_claims_finds_cited_sentences():
    text = "Python is very popular[1]. It is used for data science[1][2]! This sentence has no citation."
    claims = extract_claims(text)
    assert len(claims) == 2
    assert claims[0].citation_ids == [1]
    assert "Python is very popular" in claims[0].text
    assert claims[1].citation_ids == [1, 2]


def test_verify_claims_marks_verified_and_unverified():
    claims = [
        Claim(text="Python is very popular", citation_ids=[1]),
        Claim(text="It was invented in 1995", citation_ids=[1]),
    ]
    sources = {
        1: "Python is a very popular programming language used worldwide.",
    }
    result = verify_claims(claims, sources_by_id=sources, min_confidence=0.5)
    assert result[0]["status"] == "verified"
    assert result[0]["confidence"] > 0.0
    assert result[1]["status"] == "unverified"
    assert result[1]["confidence"] == 0.0


def test_extract_claims_enhanced_fallback_matches_extract_claims():
    """When spaCy is disabled or unavailable, enhanced extraction matches regex extraction."""
    text = "Python is very popular[1]. It is used for data science[1][2]!"
    regex_claims = extract_claims(text)
    enhanced_claims = extract_claims_enhanced(text)
    assert len(enhanced_claims) == len(regex_claims)
    for a, b in zip(enhanced_claims, regex_claims):
        assert a.text == b.text
        assert a.citation_ids == b.citation_ids


def test_verify_citations_endpoint_roundtrip():
    payload = {
        "response_text": "Python is very popular[1]. It was invented in 1995[1].",
        "sources": [
            {
                "id": 1,
                "title": "Python",
                "url": "https://example.com/python",
                "snippet": "Python is a very popular programming language.",
            }
        ],
        "min_confidence": 0.5,
    }
    resp = client.post("/api/v1/verify-citations", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert "claims" in data
    assert len(data["claims"]) == 2
    statuses = [c["status"] for c in data["claims"]]
    assert "verified" in statuses
    assert "unverified" in statuses


def test_verify_citations_endpoint_enhanced_path():
    """When CITATION_VERIFIER_MODE=enhanced, endpoint uses verify_claims_enhanced (same response contract)."""
    import backend.services.citation_verifier.app as app_mod
    original = app_mod.VERIFY_MODE_ENHANCED
    try:
        app_mod.VERIFY_MODE_ENHANCED = True
        payload = {
            "response_text": "Python is very popular[1]. It was invented in 1995[1].",
            "sources": [
                {
                    "id": 1,
                    "title": "Python",
                    "url": "https://example.com/python",
                    "snippet": "Python is a very popular programming language.",
                }
            ],
            "min_confidence": 0.5,
        }
        resp = client.post("/api/v1/verify-citations", json=payload)
        assert resp.status_code == 200
        data = resp.json()
        assert "claims" in data
        assert len(data["claims"]) == 2
        for c in data["claims"]:
            assert c["status"] in ("verified", "unverified")
            assert "confidence" in c
            assert isinstance(c["confidence"], (int, float))
    finally:
        app_mod.VERIFY_MODE_ENHANCED = original

