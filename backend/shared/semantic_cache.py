from __future__ import annotations

"""
Semantic cache helpers for General Domain retrieval (Phase 2 – Sprint 5, Week 13).

This module provides a Redis-backed cache keyed by a hash of
(embedding_model, embedding_vector), so semantically similar queries can
re-use cached search results.
"""

import hashlib
import json
import os
from typing import Any, Optional, Tuple

from .cache import _get_client  # type: ignore[attr-defined]
from .embeddings import get_text_embedding


SEMANTIC_CACHE_ENABLED = os.environ.get("SEMANTIC_CACHE_ENABLED", "0").strip().lower() in (
    "1",
    "true",
    "yes",
)
SEMANTIC_CACHE_TTL_SECONDS = int(os.environ.get("SEMANTIC_CACHE_TTL_SECONDS", "1800"))


def _semantic_cache_key(model: str, embedding: list[float]) -> str:
    payload = json.dumps({"model": model, "embedding": embedding}, separators=(",", ":"))
    h = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    return f"kre-general:search:cache:semantic:{h}"


def get_semantic_cached_search(query: str) -> Optional[Tuple[list[dict[str, Any]], str]]:
    """
    Return cached hits (list of dicts) and the cache key for a given query,
    or None if semantic cache is disabled, embedding fails, or cache misses.
    """
    if not SEMANTIC_CACHE_ENABLED:
        return None

    emb = get_text_embedding(query)
    if emb is None:
        return None

    model, vec = emb
    key = _semantic_cache_key(model, vec)
    client = _get_client()
    data = client.get(key)
    if not data:
        return None

    try:
        hits = json.loads(data.decode("utf-8"))
        if isinstance(hits, list):
            return hits, key
    except Exception:
        return None
    return None


def set_semantic_cached_search(cache_key: str, hits: list[dict[str, Any]]) -> None:
    """
    Store hits into semantic cache under the given cache_key.

    The cache_key should be the one returned alongside a miss from
    get_semantic_cached_search.
    """
    if not SEMANTIC_CACHE_ENABLED:
        return

    client = _get_client()
    payload = json.dumps(hits, ensure_ascii=False)
    client.setex(cache_key, SEMANTIC_CACHE_TTL_SECONDS, payload.encode("utf-8"))

