"""
Tests for LLM inference benchmark script (Sprint 6 – TASK 2.5.3).
"""

from __future__ import annotations

from typing import List
from unittest.mock import AsyncMock, patch

from backend.scripts.benchmark_model_router import load_queries, run_benchmark


def test_load_queries_from_list() -> None:
    queries = load_queries(["  q1  ", "q2", ""], None)
    assert queries == ["q1", "q2"]


def test_load_queries_from_file(tmp_path) -> None:
    qfile = tmp_path / "queries.txt"
    qfile.write_text("q1\n\nq2\n", encoding="utf-8")
    queries = load_queries(None, str(qfile))
    assert queries == ["q1", "q2"]


@patch("backend.scripts.benchmark_model_router.httpx.AsyncClient")
def test_run_benchmark_aggregates_metrics(mock_client_cls) -> None:
    """
    run_benchmark should call the endpoint and aggregate latency stats without error.
    """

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

    import asyncio

    result = asyncio.run(
        run_benchmark(
            base_url="http://localhost:8002",
            endpoint="/api/v1/generate",
            queries=queries,
            concurrency=2,
            total_requests=4,
            user_tier="pro",
        )
    )

    assert result["successes"] == 4
    assert result["errors"] == 0
    assert result["latency_ms"]["mean"] >= 0.0

