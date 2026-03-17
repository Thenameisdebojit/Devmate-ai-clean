"""
Tests for semantic cache module (Sprint 5 – TASK 2.3.2).
"""

from __future__ import annotations

import json
from typing import Any, Dict, List, Tuple
from unittest.mock import patch

from backend.shared import semantic_cache


class _FakeRedis:
    def __init__(self) -> None:
        self.store: Dict[str, bytes] = {}

    def get(self, key: str) -> bytes | None:
        return self.store.get(key)

    def setex(self, key: str, ttl: int, value: bytes) -> None:
        # Ignore ttl for test purposes
        self.store[key] = value


@patch("backend.shared.semantic_cache.SEMANTIC_CACHE_ENABLED", True)
@patch("backend.shared.semantic_cache.get_text_embedding")
@patch("backend.shared.semantic_cache._get_client")
def test_semantic_cache_round_trip(
    mock_get_client,
    mock_get_text_embedding,
) -> None:
    """
    get_semantic_cached_search + set_semantic_cached_search behave as expected.
    """
    fake_redis = _FakeRedis()
    mock_get_client.return_value = fake_redis

    # Deterministic embedding
    mock_get_text_embedding.return_value = ("test-model", [0.1, 0.2, 0.3])

    query = "What is PageRank?"
    # Initial lookup: miss
    hit = semantic_cache.get_semantic_cached_search(query)
    assert hit is None

    # Derive cache key by calling get_semantic_cached_search once more and
    # intercepting the key via a small wrapper.
    # Simpler: recompute embedding and key deterministically, matching module logic.
    from backend.shared.semantic_cache import _semantic_cache_key  # type: ignore[attr-defined]

    model, vec = mock_get_text_embedding.return_value
    key = _semantic_cache_key(model, vec)  # type: ignore[arg-type]

    docs: List[Dict[str, Any]] = [
        {
            "id": "doc1",
            "url": "https://example.com/1",
            "title": "Doc 1",
            "snippet": "Content",
            "source": "bm25",
        }
    ]
    semantic_cache.set_semantic_cached_search(key, docs)

    # Now lookup should hit
    hit2 = semantic_cache.get_semantic_cached_search(query)
    assert hit2 is not None
    cached_docs, returned_key = hit2
    assert returned_key == key
    assert cached_docs == docs

