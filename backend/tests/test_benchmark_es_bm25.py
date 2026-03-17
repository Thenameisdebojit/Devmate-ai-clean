"""
Tests for ES BM25 benchmark script (Sprint 5 Week 11 – TASK 2.1.1-B).
"""

import json
import tempfile
from pathlib import Path
from unittest.mock import patch

import pytest

from backend.scripts.benchmark_es_bm25 import (
    compute_recall_at_k,
    load_jsonl,
    run_benchmark,
)


def test_load_jsonl_loads_valid_file():
    """load_jsonl correctly parses a valid JSONL file."""
    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        f.write('{"query": "test", "relevant_doc_ids": ["a", "b"]}\n')
        f.write('{"query": "another", "relevant_doc_ids": ["c"]}\n')
        temp_path = Path(f.name)

    try:
        rows = load_jsonl(temp_path)
        assert len(rows) == 2
        assert rows[0]["query"] == "test"
        assert rows[1]["query"] == "another"
    finally:
        temp_path.unlink()


def test_compute_recall_at_k():
    """compute_recall_at_k correctly computes recall metrics."""
    retrieved = ["doc1", "doc2", "doc3", "doc4", "doc5"]
    relevant = ["doc1", "doc3", "doc6"]

    # Recall@3: found doc1, doc3 out of 3 relevant = 2/3 = 0.6667
    assert abs(compute_recall_at_k(retrieved, relevant, k=3) - 0.6667) < 0.001

    # Recall@5: found doc1, doc3 out of 3 relevant = 2/3 = 0.6667
    assert abs(compute_recall_at_k(retrieved, relevant, k=5) - 0.6667) < 0.001

    # Recall@10: same as k=5 since only 5 retrieved
    assert abs(compute_recall_at_k(retrieved, relevant, k=10) - 0.6667) < 0.001

    # Perfect recall: all relevant found
    assert compute_recall_at_k(["doc1", "doc3", "doc6"], relevant, k=10) == 1.0

    # Zero recall: no relevant found
    assert compute_recall_at_k(["doc7", "doc8"], relevant, k=10) == 0.0

    # Empty relevant set
    assert compute_recall_at_k(retrieved, [], k=10) == 0.0


@patch("backend.scripts.benchmark_es_bm25.bm25_search")
def test_run_benchmark_returns_metrics(mock_bm25_search):
    """run_benchmark computes recall and latency metrics."""
    from backend.services.search_service.retrieval import RetrievedDocument

    # Mock bm25_search to return predictable results
    mock_bm25_search.return_value = [
        RetrievedDocument(
            id="doc1",
            url="https://example.com/1",
            title="Doc 1",
            snippet="Content 1",
            source="bm25",
            score_bm25=1.0,
        ),
        RetrievedDocument(
            id="doc2",
            url="https://example.com/2",
            title="Doc 2",
            snippet="Content 2",
            source="bm25",
            score_bm25=0.9,
        ),
    ]

    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        json.dump({"query": "test", "relevant_doc_ids": ["doc1", "doc2", "doc3"]}, f)
        f.write("\n")
        json.dump({"query": "another", "relevant_doc_ids": ["doc1"]}, f)
        f.write("\n")
        temp_path = Path(f.name)

    try:
        result = run_benchmark(temp_path, date_range_days=None)

        assert result["total_queries"] == 2
        assert result["errors"] == 0
        assert "latency_ms" in result
        assert "recall" in result
        assert "recall_at_10" in result["recall"]
        assert "recall_at_50" in result["recall"]
        assert result["recall"]["recall_at_10"] > 0.0
    finally:
        temp_path.unlink()


@patch("backend.scripts.benchmark_es_bm25.bm25_search")
def test_run_benchmark_handles_errors_gracefully(mock_bm25_search):
    """run_benchmark continues on errors and reports error count."""
    mock_bm25_search.side_effect = Exception("ES connection failed")

    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        json.dump({"query": "test", "relevant_doc_ids": ["doc1"]}, f)
        f.write("\n")
        temp_path = Path(f.name)

    try:
        result = run_benchmark(temp_path, date_range_days=None)

        assert result["total_queries"] == 1
        assert result["errors"] == 1
    finally:
        temp_path.unlink()
