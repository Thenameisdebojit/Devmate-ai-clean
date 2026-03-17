"""
Tests for bulk index job (Sprint 5 – TASK 2.3.1).
"""

from __future__ import annotations

from typing import Any, Dict, Iterable, List
from unittest.mock import MagicMock, patch

from backend.services.indexer.bulk_index import _load_from_csv, run_bulk_index


def test_load_from_csv_respects_max_docs(tmp_path) -> None:
    csv_path = tmp_path / "docs.csv"
    csv_path.write_text(
        "url,title,content,doc_id,chunk_index\n"
        "https://a,Title A,Content A,ida,0\n"
        "https://b,Title B,Content B,idb,1\n",
        encoding="utf-8",
    )

    rows = list(_load_from_csv(str(csv_path), max_docs=1))
    assert len(rows) == 1
    row = rows[0]
    assert row["url"] == "https://a"
    assert row["title"] == "Title A"
    assert row["content"] == "Content A"
    assert row["doc_id"] == "ida"
    assert row["chunk_index"] == 0


@patch("backend.services.indexer.bulk_index.index_to_weaviate")
@patch("backend.services.indexer.bulk_index.index_to_es")
@patch("backend.services.indexer.bulk_index.ensure_es_index")
@patch("backend.services.indexer.bulk_index.get_es_client")
def test_run_bulk_index_csv_happy_path(
    mock_get_es_client: MagicMock,
    mock_ensure_es_index: MagicMock,
    mock_index_to_es: MagicMock,
    mock_index_to_weaviate: MagicMock,
    tmp_path,
) -> None:
    es_client = object()
    mock_get_es_client.return_value = es_client
    mock_index_to_es.return_value = (2, 0)  # 2 ok, 0 failed per batch
    mock_index_to_weaviate.return_value = 2

    csv_path = tmp_path / "docs.csv"
    csv_path.write_text(
        "url,title,content\n"
        "https://a,Title A,Content A\n"
        "https://b,Title B,Content B\n",
        encoding="utf-8",
    )

    stats = run_bulk_index(
        source="csv",
        path=str(csv_path),
        batch_size=1,
        max_docs=None,
    )

    # We expect two batches of size 1.
    assert stats["elasticsearch"] == 4  # 2 ok per batch * 2 batches
    assert stats["weaviate"] == 4
    assert stats["failed"] == 0
    mock_get_es_client.assert_called_once()
    mock_ensure_es_index.assert_called_once_with(es_client)

