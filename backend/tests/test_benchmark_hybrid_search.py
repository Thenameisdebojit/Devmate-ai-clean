"""
Tests for hybrid benchmark harness (Sprint 5 – TASK 2.1.3-B).
"""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

from backend.scripts.benchmark_hybrid_search import (
    compute_recall_at_k,
    load_jsonl,
    run_benchmark,
)


def test_load_jsonl_parses_queries() -> None:
    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        f.write('{"query": "q1", "relevant_doc_ids": ["a"]}\n')
        f.write('{"query": "q2", "relevant_doc_ids": ["b", "c"]}\n')
        temp_path = Path(f.name)

    try:
        rows = load_jsonl(temp_path)
        assert len(rows) == 2
        assert rows[0]["query"] == "q1"
        assert rows[1]["relevant_doc_ids"] == ["b", "c"]
    finally:
        temp_path.unlink()


def test_compute_recall_at_k_basic() -> None:
    retrieved = ["d1", "d2", "d3"]
    relevant = ["d1", "d4"]
    recall = compute_recall_at_k(retrieved, relevant, k=3)
    assert abs(recall - 0.5) < 1e-6


@patch("backend.scripts.benchmark_hybrid_search.apply_authority_and_freshness")
@patch("backend.scripts.benchmark_hybrid_search.rrf_fusion")
@patch("backend.scripts.benchmark_hybrid_search.vector_search")
@patch("backend.scripts.benchmark_hybrid_search.bm25_search")
def test_run_benchmark_computes_stats(
    mock_bm25: MagicMock,
    mock_vector: MagicMock,
    mock_rrf: MagicMock,
    mock_apply: MagicMock,
) -> None:
    from backend.services.search_service.retrieval import RetrievedDocument

    # BM25 returns two docs, only one is relevant
    mock_bm25.return_value = [
        RetrievedDocument(
            id="doc1",
            url="https://example.com/1",
            title="Doc 1",
            snippet="Content 1",
            source="bm25",
            score_bm25=1.0,
        ),
        RetrievedDocument(
            id="docX",
            url="https://example.com/X",
            title="Doc X",
            snippet="Content X",
            source="bm25",
            score_bm25=0.5,
        ),
    ]

    # Vector returns two docs, only one is relevant
    mock_vector.return_value = [
        RetrievedDocument(
            id="doc2",
            url="https://example.com/2",
            title="Doc 2",
            snippet="Content 2",
            source="vector",
            score_vector=0.9,
        ),
        RetrievedDocument(
            id="docY",
            url="https://example.com/Y",
            title="Doc Y",
            snippet="Content Y",
            source="vector",
            score_vector=0.8,
        ),
    ]

    # RRF returns a combined list
    mock_rrf.return_value = [
        RetrievedDocument(
            id="doc1",
            url="https://example.com/1",
            title="Doc 1",
            snippet="Content 1",
            source="hybrid",
            fused_score=1.5,
        ),
        RetrievedDocument(
            id="doc2",
            url="https://example.com/2",
            title="Doc 2",
            snippet="Content 2",
            source="hybrid",
            fused_score=1.4,
        ),
    ]

    # apply_authority_and_freshness preserves order and scores
    mock_apply.side_effect = lambda docs, query_type=None: docs

    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        json.dump({"query": "test query", "relevant_doc_ids": ["doc1", "doc2"]}, f)
        f.write("\n")
        temp_path = Path(f.name)

    try:
        result = run_benchmark(temp_path, top_k=10)
        assert result["total_queries"] == 1
        assert "bm25" in result
        assert "vector" in result
        assert "hybrid" in result
        assert result["bm25"]["errors"] == 0
        assert result["vector"]["errors"] == 0
        assert result["hybrid"]["errors"] == 0

        # Hybrid recall should be at least as good as each individual strategy in this setup
        r_bm25 = result["bm25"]["recall"]["recall_at_10"]
        r_vec = result["vector"]["recall"]["recall_at_10"]
        r_hybrid = result["hybrid"]["recall"]["recall_at_10"]
        assert r_hybrid >= r_bm25
        assert r_hybrid >= r_vec
    finally:
        temp_path.unlink()


@patch("backend.scripts.benchmark_hybrid_search.bm25_search")
@patch("backend.scripts.benchmark_hybrid_search.vector_search")
def test_run_benchmark_handles_errors(
    mock_vector: MagicMock,
    mock_bm25: MagicMock,
) -> None:
    # bm25 raises, vector returns empty list
    mock_bm25.side_effect = Exception("ES down")
    mock_vector.return_value = []

    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        json.dump({"query": "test", "relevant_doc_ids": ["doc1"]}, f)
        f.write("\n")
        temp_path = Path(f.name)

    try:
        result = run_benchmark(temp_path, top_k=10)
        assert result["total_queries"] == 1
        assert result["bm25"]["errors"] == 1
        # hybrid may also error because bm25 failed; we only assert bm25 error here
    finally:
        temp_path.unlink()

