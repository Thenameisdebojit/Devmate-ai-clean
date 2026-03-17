from datetime import datetime, timedelta, timezone

from backend.services.search_service.retrieval import RetrievedDocument
from backend.services.search_service.scoring import (
    authority_boost,
    classify_query_type_for_freshness,
    freshness_multiplier,
    apply_authority_and_freshness,
)


def test_authority_boost_bounds() -> None:
    assert authority_boost(None) == 1.0
    assert authority_boost(0.0) == 0.5
    assert authority_boost(1.0) == 1.5
    # Values outside [0,1] are clamped
    assert authority_boost(-1.0) == 0.5
    assert authority_boost(2.0) == 1.5


def test_freshness_multiplier_ordering() -> None:
    now = datetime.now(timezone.utc)
    recent = now - timedelta(days=1)
    older = now - timedelta(days=180)

    m_recent = freshness_multiplier(recent, query_type="tech")
    m_older = freshness_multiplier(older, query_type="tech")

    assert m_recent > m_older
    assert 0.0 < m_recent <= 1.0
    assert 0.0 < m_older <= 1.0


def test_classify_query_type_for_freshness_news() -> None:
    assert classify_query_type_for_freshness("latest AI news 2026") == "news"
    assert classify_query_type_for_freshness("recent developments in quantum computing") == "news"


def test_classify_query_type_for_freshness_academic() -> None:
    assert classify_query_type_for_freshness("arxiv paper on transformers") == "academic"
    assert classify_query_type_for_freshness("peer-reviewed journal study") == "academic"


def test_classify_query_type_for_freshness_default_tech() -> None:
    assert classify_query_type_for_freshness("how to build a REST API") == "tech"
    assert classify_query_type_for_freshness("python tutorial for beginners") == "tech"


def test_apply_authority_and_freshness_keeps_order_with_no_pg(monkeypatch) -> None:
    # If PG lookup fails or returns nothing, boosts should be neutral-ish and keep relative order.
    from backend.services.search_service import scoring

    def fake_load_authority_info(urls):
        return {}

    monkeypatch.setattr(scoring, "load_authority_info", fake_load_authority_info)

    docs = [
        RetrievedDocument(
            id="1",
            url="https://example.com/a",
            title="A",
            snippet="",
            source="hybrid",
            fused_score=2.0,
        ),
        RetrievedDocument(
            id="2",
            url="https://example.com/b",
            title="B",
            snippet="",
            source="hybrid",
            fused_score=1.0,
        ),
    ]

    ranked = apply_authority_and_freshness(docs, query_type="tech")
    ids = [d.id for d in ranked]
    assert ids == ["1", "2"]


def test_apply_authority_and_freshness_consensus_boost(monkeypatch) -> None:
    """
    When consensus is enabled and two docs share a sentence, they should
    receive a small boost relative to a doc with no shared sentences.
    """
    from backend.services.search_service import scoring

    # Disable authority and freshness variation by returning neutral values
    def fake_load_authority_info(urls):
        return {}

    monkeypatch.setattr(scoring, "load_authority_info", fake_load_authority_info)

    # Simulate consensus: docs[0] and docs[1] have some consensus score and multiplier
    def fake_compute_consensus(docs):
        return {
            docs[0].url: (1.2, 0.6),
            docs[1].url: (1.2, 0.6),
        }

    monkeypatch.setattr(scoring, "compute_consensus", fake_compute_consensus)

    base_docs = [
        RetrievedDocument(
            id="1",
            url="https://example.com/a",
            title="A",
            snippet="shared sentence about python. extra text.",
            source="hybrid",
            fused_score=1.0,
        ),
        RetrievedDocument(
            id="2",
            url="https://example.com/b",
            title="B",
            snippet="shared sentence about python. more content.",
            source="hybrid",
            fused_score=0.9,
        ),
        RetrievedDocument(
            id="3",
            url="https://example.com/c",
            title="C",
            snippet="completely different content.",
            source="hybrid",
            fused_score=0.95,
        ),
    ]

    ranked = apply_authority_and_freshness(base_docs, query_type="tech")
    ids = [d.id for d in ranked]
    # Doc 1 should remain highest because of higher base and consensus boost
    assert ids[0] == "1"

