"""
Redis-backed upload status for general domain (Phase 2 Sprint 7, Week 20).

Keys: kre-general:upload:status:{doc_id}, JSON value, TTL 7 days.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from typing import Any

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")
STATUS_KEY_PREFIX = os.environ.get("UPLOAD_STATUS_KEY_PREFIX", "kre-general:upload:status:")
STATUS_TTL_SECONDS = int(os.environ.get("UPLOAD_STATUS_TTL_SECONDS", "604800"))  # 7 days


def _get_redis():
    import redis
    return redis.from_url(REDIS_URL)


def _status_key(doc_id: str) -> str:
    return f"{STATUS_KEY_PREFIX}{doc_id}"


def set_upload_status(doc_id: str, status: str, **extra: Any) -> None:
    """
    Set status for doc_id. status should be 'processing' | 'completed' | 'failed'.
    extra can include: created_at, completed_at, chunk_count, error.
    """
    r = _get_redis()
    payload: dict[str, Any] = {"status": status, **extra}
    if "created_at" not in payload and status == "processing":
        payload["created_at"] = datetime.now(tz=timezone.utc).isoformat()
    if "completed_at" not in payload and status in ("completed", "failed"):
        payload["completed_at"] = datetime.now(tz=timezone.utc).isoformat()
    r.setex(
        _status_key(doc_id),
        STATUS_TTL_SECONDS,
        json.dumps(payload, ensure_ascii=False),
    )


def get_upload_status(doc_id: str) -> dict[str, Any] | None:
    """Return status payload for doc_id, or None if not found."""
    r = _get_redis()
    raw = r.get(_status_key(doc_id))
    if raw is None:
        return None
    s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
    try:
        return json.loads(s)
    except Exception:
        return None
