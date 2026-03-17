"""
Tests for retrieval load/latency harness (Sprint 5 – TASK 2.3.3).
"""

from __future__ import annotations

from pathlib import Path
from typing import List
from unittest.mock import AsyncMock, patch

from scripts.load.benchmark_search_service import load_queries, run_load_test


def test_load_queries_from_list() -> None:
    queries = load_queries(["  q1  ", "q2", ""], None)
    assert queries == ["q1", "q2"]


def test_load_queries_from_file(tmp_path) -> None:
    qfile = tmp_path / "queries.txt"
    qfile.write_text("q1\n\nq2\n", encoding="utf-8")
    queries = load_queries(None, str(qfile))
    assert queries == ["q1", "q2"]


@patch("scripts.load.benchmark_search_service.httpx.AsyncClient")
def test_run_load_test_aggregates_metrics(mock_client_cls, monkeypatch) -> None:
    """
    run_load_test should call the endpoint and aggregate latency stats without error.
    """
    # Mock client.post to always return status 200 quickly
    async def _fake_post(url, json=None):
        class Resp:
            status_code = 200

        return Resp()

    mock_client = AsyncMock()
    mock_client.post.side_effect = _fake_post
    context_manager = AsyncMock()
    context_manager.__aenter__.return_value = mock_client
    mock_client_cls.return_value = context_manager

    queries: List[str] = ["q1", "q2", "q3"]
    result = monkeypatch.context.run(
        lambda: __import__("asyncio").run(
            run_load_test(
                base_url="http://localhost:8001",
                endpoint="/api/v1/search",
                queries=queries,
                concurrency=2,
                total_requests=4,
                top_k=5,
            )
        )
    )

    assert result["successes"] == 4
    assert result["errors"] == 0
    assert result["latency_ms"]["mean"] >= 0.0

