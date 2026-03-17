from __future__ import annotations

"""
Text embedding client for semantic caching and retrieval (Phase 2 – Sprint 5, Week 13).

This uses the same OpenAI-compatible base URL as the LLM client (`LLM_API_BASE`),
but calls the `/v1/embeddings` endpoint instead of `/v1/chat/completions`.
"""

import os
from dataclasses import dataclass
from typing import Any, List, Optional, Tuple

import httpx


@dataclass
class EmbeddingConfig:
    api_base: str
    api_key: Optional[str]
    model: str
    timeout_seconds: float = 10.0


def load_embedding_config() -> EmbeddingConfig:
    return EmbeddingConfig(
        api_base=os.environ.get("LLM_API_BASE", "http://localhost:8000"),
        api_key=os.environ.get("LLM_API_KEY"),
        model=os.environ.get("EMBEDDING_MODEL", "text-embedding-3-small"),
        timeout_seconds=float(os.environ.get("EMBEDDING_TIMEOUT_SECONDS", "10")),
    )


def get_text_embedding(query: str) -> Optional[Tuple[str, List[float]]]:
    """
    Compute a single text embedding for semantic caching.

    Returns (model, embedding_vector) or None if the call fails.
    """
    q = (query or "").strip()
    if not q:
        return None

    cfg = load_embedding_config()
    url = f"{cfg.api_base.rstrip('/')}/v1/embeddings"

    headers: dict[str, str] = {"Content-Type": "application/json"}
    if cfg.api_key:
        headers["Authorization"] = f"Bearer {cfg.api_key}"

    payload: dict[str, Any] = {
        "model": cfg.model,
        "input": q,
    }

    try:
        with httpx.Client(timeout=cfg.timeout_seconds) as client:
            resp = client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()
    except Exception:
        return None

    items = data.get("data") or []
    if not items:
        return None

    emb = items[0].get("embedding")
    if not isinstance(emb, list):
        return None

    try:
        vec = [float(x) for x in emb]
    except Exception:
        return None

    return cfg.model, vec

