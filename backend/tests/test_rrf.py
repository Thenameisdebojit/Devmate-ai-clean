from backend.services.search_service.retrieval import RetrievedDocument, rrf_fusion


def test_rrf_fusion_prefers_documents_appearing_in_both_lists() -> None:
    bm25_docs = [
        RetrievedDocument(id="A", url="uA", title="A", snippet="", source="bm25", score_bm25=5.0),
        RetrievedDocument(id="C", url="uC", title="C", snippet="", source="bm25", score_bm25=4.0),
        RetrievedDocument(id="B", url="uB", title="B", snippet="", source="bm25", score_bm25=3.5),
    ]

    vector_docs = [
        RetrievedDocument(id="B", url="uB", title="B", snippet="", source="vector", score_vector=0.9),
        RetrievedDocument(id="A", url="uA", title="A", snippet="", source="vector", score_vector=0.8),
        RetrievedDocument(id="D", url="uD", title="D", snippet="", source="vector", score_vector=0.7),
    ]

    fused = rrf_fusion(bm25_docs, vector_docs, k_rrf=60, top_k=4)

    ids = [d.id for d in fused]
    # B appears at rank 3 in BM25 and rank 1 in vector, should be very strong
    # A appears at rank 1 in BM25 and rank 2 in vector
    # C only appears in BM25, D only in vector
    assert ids[0] in {"A", "B"}
    assert set(ids) == {"A", "B", "C", "D"}


def test_rrf_fusion_handles_empty_lists() -> None:
    fused_from_bm25_only = rrf_fusion(
        [RetrievedDocument(id="A", url="uA", title="A", snippet="", source="bm25")],
        [],
    )
    assert len(fused_from_bm25_only) == 1
    assert fused_from_bm25_only[0].id == "A"

    fused_from_vector_only = rrf_fusion(
        [],
        [RetrievedDocument(id="B", url="uB", title="B", snippet="", source="vector")],
    )
    assert len(fused_from_vector_only) == 1
    assert fused_from_vector_only[0].id == "B"

