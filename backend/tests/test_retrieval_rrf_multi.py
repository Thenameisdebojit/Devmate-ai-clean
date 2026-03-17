"""
Tests for RRF fusion over multiple result lists (Sprint 1b).
"""

from backend.services.search_service.retrieval import RetrievedDocument, rrf_fusion_multi


def _doc(doc_id: str, url: str = "", title: str = "", snippet: str = "") -> RetrievedDocument:
    return RetrievedDocument(
        id=doc_id,
        url=url or f"https://example.com/{doc_id}",
        title=title or doc_id,
        snippet=snippet or "",
        source="hybrid",
        fused_score=0.0,
    )


def test_rrf_fusion_multi_dedups_by_id() -> None:
    list1 = [_doc("a"), _doc("b")]
    list2 = [_doc("b"), _doc("c")]
    merged = rrf_fusion_multi([list1, list2], k_rrf=60, top_k=10)
    ids = [d.id for d in merged]
    assert "a" in ids
    assert "b" in ids
    assert "c" in ids
    assert len(merged) == 3
    # Doc "b" appears in both lists so gets higher RRF score
    assert merged[0].id == "b"


def test_rrf_fusion_multi_respects_top_k() -> None:
    list1 = [_doc(f"d{i}") for i in range(5)]
    list2 = [_doc(f"e{i}") for i in range(5)]
    merged = rrf_fusion_multi([list1, list2], top_k=3)
    assert len(merged) == 3


def test_rrf_fusion_multi_empty_list_returns_empty() -> None:
    assert rrf_fusion_multi([], top_k=10) == []
    assert rrf_fusion_multi([[], []], top_k=10) == []
