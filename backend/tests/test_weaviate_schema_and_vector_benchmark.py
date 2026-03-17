"""
Tests for Weaviate schema helper and vector benchmark (Sprint 5 – TASK 2.1.2-A/B).
"""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Any, Dict, Tuple
from unittest.mock import MagicMock, patch

from backend.scripts.weaviate_setup_general_schema import (
    SetupResult,
    build_general_document_class,
    ensure_general_document_schema,
)
from backend.scripts.benchmark_weaviate_vector import (
    compute_recall_at_k,
    load_jsonl,
    run_benchmark,
)


def _fake_schema_response(classes: list[Dict[str, Any]]) -> Tuple[int, Dict[str, Any]]:
    return 200, {"classes": classes}


@patch("backend.scripts.weaviate_setup_general_schema._http_request")
def test_ensure_general_document_schema_creates_when_missing(mock_http_request: MagicMock) -> None:
    """If class missing, ensure_general_document_schema should POST class definition."""

    def side_effect(method: str, path: str, body: Dict[str, Any] | None = None):
        if method == "GET" and path == "/v1/schema":
            return _fake_schema_response([])
        if method == "POST" and path == "/v1/schema/classes":
            # Verify body roughly matches expected class definition
            assert body is not None
            assert body.get("class") is not None
            return 201, {"result": "ok"}
        raise AssertionError(f"Unexpected call: {method} {path}")

    mock_http_request.side_effect = side_effect

    result: SetupResult = ensure_general_document_schema()
    assert result.created is True
    assert result.skipped is False
    assert result.error is None


@patch("backend.scripts.weaviate_setup_general_schema._http_request")
def test_ensure_general_document_schema_skips_when_exists(mock_http_request: MagicMock) -> None:
    """If class already exists, ensure_general_document_schema is a no-op."""

    mock_http_request.return_value = _fake_schema_response(
        [{"class": "GeneralDocument"}],
    )

    result: SetupResult = ensure_general_document_schema()
    assert result.created is False
    assert result.skipped is True
    assert result.error is None


def test_build_general_document_class_matches_expected_shape() -> None:
    """Sanity-check of the schema shape (does not talk to Weaviate)."""
    cls = build_general_document_class()
    assert cls["class"]
    props = {p["name"]: p["dataType"][0] for p in cls["properties"]}
    for field in ("content", "title", "url", "domain", "publishedDate"):
        assert field in props


def test_load_jsonl_and_compute_recall_at_k_round_trip() -> None:
    """load_jsonl + compute_recall_at_k basic behavior."""
    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        f.write('{"query": "test", "relevant_doc_ids": ["a", "b"]}\n')
        temp_path = Path(f.name)

    try:
        rows = load_jsonl(temp_path)
        assert len(rows) == 1
        assert rows[0]["query"] == "test"

        retrieved = ["a", "c", "d"]
        relevant = rows[0]["relevant_doc_ids"]
        recall = compute_recall_at_k(retrieved, relevant, k=3)
        assert abs(recall - (1 / 2)) < 1e-6
    finally:
        temp_path.unlink()


@patch("backend.scripts.benchmark_weaviate_vector.vector_search")
def test_run_benchmark_with_mocked_vector_search(mock_vector_search: MagicMock) -> None:
    """run_benchmark aggregates metrics over mocked vector_search results."""
    from backend.services.search_service.retrieval import RetrievedDocument

    mock_vector_search.return_value = [
        RetrievedDocument(
            id="doc1",
            url="https://example.com/1",
            title="Doc 1",
            snippet="Content 1",
            source="vector",
            score_vector=0.9,
        ),
        RetrievedDocument(
            id="doc2",
            url="https://example.com/2",
            title="Doc 2",
            snippet="Content 2",
            source="vector",
            score_vector=0.8,
        ),
    ]

    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        json.dump({"query": "test", "relevant_doc_ids": ["doc1", "doc3"]}, f)
        f.write("\n")
        temp_path = Path(f.name)

    try:
        result = run_benchmark(temp_path, top_k=10)
        assert result["total_queries"] == 1
        assert result["errors"] == 0
        assert "latency_ms" in result
        assert "recall" in result
        assert result["recall"]["recall_at_10"] > 0.0
    finally:
        temp_path.unlink()


@patch("backend.scripts.benchmark_weaviate_vector.vector_search")
def test_run_benchmark_handles_errors_gracefully(mock_vector_search: MagicMock) -> None:
    """run_benchmark keeps going when vector_search raises."""
    mock_vector_search.side_effect = Exception("Weaviate down")

    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        json.dump({"query": "test", "relevant_doc_ids": ["doc1"]}, f)
        f.write("\n")
        temp_path = Path(f.name)

    try:
        result = run_benchmark(temp_path, top_k=10)
        assert result["total_queries"] == 1
        assert result["errors"] == 1
    finally:
        temp_path.unlink()

