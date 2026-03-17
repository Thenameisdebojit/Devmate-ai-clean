from __future__ import annotations

"""
Simple Redis-backed cache helpers for General Domain backend.

Phase 2 – Sprint 5, Week 13:
- Used by the search_service to cache exact query results.
"""

import hashlib
import json
import os
from typing import Any, Optional

import redis


REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")


def _get_client() -> redis.Redis:
    return redis.from_url(REDIS_URL)


def _query_cache_key(query: str) -> str:
    normalized = query.strip().lower()
    h = hashlib.sha256(normalized.encode("utf-8")).hexdigest()
    return f"kre-general:search:cache:text:{h}"


def get_cached_search(query: str) -> Optional[list[dict[str, Any]]]:
    """
    Return cached hits list (list of dicts) for an exact query, or None on miss.
    """
    client = _get_client()
    key = _query_cache_key(query)
    data = client.get(key)
    if not data:
        return None
    try:
        return json.loads(data.decode("utf-8"))
    except Exception:
        return None


def set_cached_search(query: str, hits: list[dict[str, Any]], ttl_seconds: int = 3600) -> None:
    """
    Cache hits list (list of dicts) for an exact query.
    """
    client = _get_client()
    key = _query_cache_key(query)
    payload = json.dumps(hits, ensure_ascii=False)
    client.setex(key, ttl_seconds, payload.encode("utf-8"))

