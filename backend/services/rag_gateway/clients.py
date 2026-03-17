"""
HTTP clients for RAG gateway – call search_service, model_router, citation_verifier, hallucination_scoring.
"""

from __future__ import annotations

import os
from typing import Any

import httpx

SEARCH_SERVICE_URL = os.environ.get("SEARCH_SERVICE_URL", "http://localhost:8001").rstrip("/")
MODEL_ROUTER_URL = os.environ.get("MODEL_ROUTER_URL", "http://localhost:8002").rstrip("/")
CITATION_VERIFIER_URL = os.environ.get("CITATION_VERIFIER_URL", "http://localhost:8003").rstrip("/")
HALLUCINATION_SCORING_URL = os.environ.get("HALLUCINATION_SCORING_URL", "http://localhost:8004").rstrip("/")
SELF_CONSISTENCY_URL = os.environ.get("SELF_CONSISTENCY_URL", "http://localhost:8005").rstrip("/")

TIMEOUT_SEARCH = float(os.environ.get("RAG_GATEWAY_TIMEOUT_SEARCH", "15"))
TIMEOUT_GENERATE = float(os.environ.get("RAG_GATEWAY_TIMEOUT_GENERATE", "60"))
TIMEOUT_VERIFY = float(os.environ.get("RAG_GATEWAY_TIMEOUT_VERIFY", "10"))


async def search_retrieve(
    query: str,
    top_k: int = 20,
    expand_query: bool = False,
) -> tuple[list[dict[str, Any]], bool]:
    """
    Call search_service POST /api/v1/search.
    Returns (hits, cache_hit). cache_hit is inferred from response if present, else False.

    When expand_query=True, search_service generates 2–4 query variants, retrieves for each,
    merges with RRF, and uses effective top_k at least 30 (Sprint 1b retrieval augmentation).
    """
    payload: dict[str, Any] = {"query": query, "top_k": top_k}
    if expand_query:
        payload["expand_query"] = True
        payload["top_k"] = max(top_k, 30)
    async with httpx.AsyncClient(timeout=TIMEOUT_SEARCH) as client:
        r = await client.post(
            f"{SEARCH_SERVICE_URL}/api/v1/search",
            json=payload,
        )
        r.raise_for_status()
        data = r.json()
    hits = data.get("hits") or []
    cache_hit = data.get("cache_hit", False)
    return hits, cache_hit


async def generate_answer(query: str, hits: list[dict[str, Any]], user_tier: str = "free") -> tuple[str, str]:
    """
    Build context from hits, call model_router POST /api/v1/generate.
    Returns (output_text, model_used).
    """
    prompt = build_rag_prompt(query, hits)
    async with httpx.AsyncClient(timeout=TIMEOUT_GENERATE) as client:
        r = await client.post(
            f"{MODEL_ROUTER_URL}/api/v1/generate",
            json={"query": prompt, "user_tier": user_tier},
        )
        r.raise_for_status()
        data = r.json()
    output = (data.get("output") or "").strip()
    model_used = data.get("model_used") or "unknown"
    return output, model_used


def _sources_for_verifier(hits: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Build source list with 1-based id, title, url, snippet for citation_verifier."""
    out = []
    for i, h in enumerate(hits[:15], start=1):
        out.append({
            "id": i,
            "title": (h.get("title") or "").strip(),
            "url": (h.get("url") or "").strip(),
            "snippet": (h.get("snippet") or "").strip()[:2000],
        })
    return out


async def verify_citations(response_text: str, hits: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Call citation_verifier POST /api/v1/verify-citations. Returns claims list."""
    sources = _sources_for_verifier(hits)
    async with httpx.AsyncClient(timeout=TIMEOUT_VERIFY) as client:
        r = await client.post(
            f"{CITATION_VERIFIER_URL}/api/v1/verify-citations",
            json={"response_text": response_text, "sources": sources, "min_confidence": 0.5},
        )
        r.raise_for_status()
        data = r.json()
    return data.get("claims") or []


async def hallucination_score(claims: list[dict[str, Any]]) -> dict[str, Any]:
    """Call hallucination_scoring POST /api/v1/hallucination-score."""
    async with httpx.AsyncClient(timeout=TIMEOUT_VERIFY) as client:
        r = await client.post(
            f"{HALLUCINATION_SCORING_URL}/api/v1/hallucination-score",
            json={"claims": claims},
        )
        r.raise_for_status()
        return r.json()


async def call_self_consistency(
    query: str,
    hits: list[dict[str, Any]],
    n_samples: int = 3,
    user_tier: str = "free",
) -> dict[str, Any]:
    """Call self_consistency POST /api/v1/self-consistency. Returns consensus_claims, agreement_rate, responses, model_used."""
    sources = [
        {"id": i, "title": (h.get("title") or "").strip(), "url": (h.get("url") or "").strip(), "snippet": (h.get("snippet") or "").strip()[:2000]}
        for i, h in enumerate(hits[:15], start=1)
    ]
    async with httpx.AsyncClient(timeout=TIMEOUT_GENERATE * 2) as client:
        r = await client.post(
            f"{SELF_CONSISTENCY_URL}/api/v1/self-consistency",
            json={"query": query, "sources": sources, "n_samples": n_samples, "user_tier": user_tier},
        )
        r.raise_for_status()
        return r.json()


# D1: Strict source adherence (Sprint 7 Phase D). When 1, add strict instruction to reduce hallucination.
RAG_STRICT_SOURCE_ADHERENCE = os.environ.get("RAG_STRICT_SOURCE_ADHERENCE", "0").strip().lower() in ("1", "true", "yes")


def build_rag_prompt(query: str, hits: list[dict[str, Any]]) -> str:
    """Build context + question prompt for RAG (used by both generate and stream)."""
    context_parts = []
    for i, h in enumerate(hits[:15], start=1):
        title = (h.get("title") or "").strip() or "Source"
        snippet = (h.get("snippet") or "").strip()[:500]
        context_parts.append(f"[{i}] {title}: {snippet}")
    context = "\n\n".join(context_parts)
    intro = (
        "You MUST ONLY state facts explicitly stated in the sources below. Do NOT infer or use background knowledge. "
        "If the sources do not support a point, say 'I don't have information about this.' Cite every claim with [1], [2], etc.\n\n"
        if RAG_STRICT_SOURCE_ADHERENCE
        else "Use the following sources to answer the question. Cite with [1], [2], etc.\n\n"
    )
    return f"{intro}{context}\n\nQuestion: {query}"


async def generate_stream_events(
    query: str, hits: list[dict[str, Any]], user_tier: str = "free"
):
    """
    Call model_router POST /api/v1/generate/stream; yield SSE event strings.
    """
    prompt = build_rag_prompt(query, hits)
    async with httpx.AsyncClient(timeout=TIMEOUT_GENERATE) as client:
        async with client.stream(
            "POST",
            f"{MODEL_ROUTER_URL}/api/v1/generate/stream",
            json={"query": prompt, "user_tier": user_tier},
        ) as r:
            r.raise_for_status()
            async for chunk in r.aiter_text():
                if chunk:
                    yield chunk
