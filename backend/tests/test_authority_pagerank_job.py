"""
Tests for authority PageRank batch job (Sprint 5 – TASK 2.2.1).
"""

from __future__ import annotations

from typing import Dict, List, Tuple
from unittest.mock import patch

from backend.services.authority_pagerank.job import (
    _compute_pagerank,
    _normalise_scores,
    _write_authority_scores,
    run_pagerank_job,
)


def test_compute_pagerank_simple_chain() -> None:
    """
    For a simple chain A -> B -> C, PageRank should give higher scores
    to nodes with more incoming links (B and C vs A).
    """
    edges: List[Tuple[str, str]] = [
        ("https://a", "https://b"),
        ("https://b", "https://c"),
        ("https://a", "https://c"),
    ]
    scores = _compute_pagerank(edges, damping=0.85, iterations=20)
    assert set(scores.keys()) == {"https://a", "https://b", "https://c"}
    # C should have highest authority, A lowest.
    assert scores["https://c"] > scores["https://b"] > scores["https://a"]


def test_normalise_scores_maps_to_unit_interval() -> None:
    scores = {"a": 2.0, "b": 4.0, "c": 6.0}
    norm = _normalise_scores(scores)
    assert set(norm.keys()) == set(scores.keys())
    assert norm["a"] == 0.0
    assert norm["c"] == 1.0
    assert 0.0 <= norm["b"] <= 1.0


def test_normalise_scores_handles_constant_values() -> None:
    scores = {"a": 1.0, "b": 1.0}
    norm = _normalise_scores(scores)
    assert norm["a"] == 0.5
    assert norm["b"] == 0.5


class _FakeCursor:
    def __init__(self) -> None:
        self.executed: List[Tuple[str, Tuple[float, str]]] = []
        self.rowcount = 0

    def __enter__(self) -> "_FakeCursor":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:  # type: ignore[override]
        return None

    def execute(self, sql: str, params) -> None:
        self.executed.append((sql.strip(), params))
        # Pretend every UPDATE touches one row if url ends with "1"
        self.rowcount = 1 if params[1].endswith("1") else 0

    def fetchall(self):
        # For _load_links tests we patch at a higher level, so this is unused here.
        return []


class _FakeConn:
    def __init__(self) -> None:
        self.cursors: List[_FakeCursor] = []
        self.commits = 0

    def cursor(self) -> _FakeCursor:
        cur = _FakeCursor()
        self.cursors.append(cur)
        return cur

    def commit(self) -> None:
        self.commits += 1

    def close(self) -> None:
        return None


def test_write_authority_scores_updates_rows_and_commits() -> None:
    fake_conn = _FakeConn()
    scores: Dict[str, float] = {
        "https://a1": 0.1,
        "https://b2": 0.9,
    }
    updated = _write_authority_scores(fake_conn, scores)

    # Only URL ending with "1" is counted as updated in our fake cursor.
    assert updated == 1
    assert fake_conn.commits == 1
    assert len(fake_conn.cursors) == 1


@patch("backend.services.authority_pagerank.job._get_pg_conn")
@patch("backend.services.authority_pagerank.job._load_links")
@patch("backend.services.authority_pagerank.job._write_authority_scores")
def test_run_pagerank_job_happy_path(
    mock_write: "_FakeConn",
    mock_load_links,
    mock_get_conn,
) -> None:
    """
    run_pagerank_job wires together load_links -> compute -> normalise -> write.
    """
    # Use a fake connection object; we only care that it's passed through.
    conn = _FakeConn()
    mock_get_conn.return_value = conn

    # Two simple edges
    mock_load_links.return_value = [
        ("https://a", "https://b"),
        ("https://b", "https://c"),
    ]

    # Pretend _write_authority_scores updated 3 rows
    mock_write.return_value = 3

    updated = run_pagerank_job()
    assert updated == 3
    mock_get_conn.assert_called_once()
    mock_load_links.assert_called_once_with(conn)
    mock_write.assert_called_once()

