"""
General Domain RAG Gateway API (Phase 2 – Sprint 8).

POST /api/v1/search: full RAG pipeline (retrieve → generate → verify → score).
Response shape matches OpenAPI SearchResponse.
"""

from __future__ import annotations

import json
import os
import time
import uuid
from collections import deque
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import PlainTextResponse, StreamingResponse
from pydantic import BaseModel, Field

from .clients import (
    call_self_consistency,
    generate_answer,
    generate_stream_events,
    hallucination_score,
    search_retrieve,
    verify_citations,
)

REQUIRE_AUTH = os.environ.get("RAG_GATEWAY_REQUIRE_AUTH", "0").lower() in ("1", "true", "yes")

# E1: Ring buffer for rolling metrics (last N searches)
_METRICS_MAX_LEN = 100
_metrics_ring: deque = deque(maxlen=_METRICS_MAX_LEN)
# E2: Feedback storage path (file append)
_FEEDBACK_PATH = Path(os.environ.get("RAG_FEEDBACK_PATH", "backend/data/feedback.jsonl"))

app = FastAPI(title="General Domain RAG Gateway", version="0.1.0")


# D2: Default top_k when not overridden (Sprint 7 Phase D)
RAG_TOP_K_DEFAULT = int(os.environ.get("RAG_TOP_K_DEFAULT", "20"))
RAG_QUERY_EXPANSION_ENABLED = os.environ.get("RAG_QUERY_EXPANSION_ENABLED", "0").strip().lower() in ("1", "true", "yes")
# D4: When 1, return sources_only (snippets) instead of generated answer when confidence is low
RAG_FALLBACK_TO_SOURCES_WHEN_LOW_CONFIDENCE = os.environ.get("RAG_FALLBACK_TO_SOURCES_WHEN_LOW_CONFIDENCE", "0").strip().lower() in ("1", "true", "yes")


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4096)
    top_k: Optional[int] = Field(default=None, ge=1, le=100, description="Override default; uses RAG_TOP_K_DEFAULT when unset")
    user_tier: str = Field("free", description="free | pro | enterprise")
    expand_retrieval: bool = Field(
        False,
        description="When True, use query expansion (2–4 variants) and larger top_k for retrieval (Sprint 1b).",
    )


class CitationOut(BaseModel):
    id: int
    title: Optional[str] = None
    url: Optional[str] = None
    snippet: Optional[str] = None
    confidence: Optional[float] = None


class SearchResponse(BaseModel):
    query_id: str
    response: str
    citations: List[CitationOut]
    hallucination_score: Optional[float] = None
    latency_ms: int
    model_used: str
    cache_hit: bool
    response_type: Optional[str] = None  # D4: "full" | "sources_only" when fallback triggered


def optional_bearer(request: Request) -> Optional[str]:
    """If RAG_GATEWAY_REQUIRE_AUTH=1, require Authorization: Bearer <token>; else optional."""
    auth = request.headers.get("Authorization")
    if not auth or not auth.startswith("Bearer "):
        if REQUIRE_AUTH:
            raise HTTPException(status_code=401, detail="Authorization required")
        return None
    return auth[7:].strip() or None


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


# ---- GDPR stubs (OpenAPI contract; implementation in later sprint) ----
@app.delete("/api/v1/user/data")
async def delete_user_data(_token: Optional[str] = Depends(optional_bearer)) -> Any:
    """GDPR Art. 17 – delete user data. Stub: not implemented."""
    from fastapi.responses import JSONResponse
    return JSONResponse(status_code=501, content={"detail": "Not implemented; use Next.js auth layer."})


@app.get("/api/v1/user/export")
async def export_user_data(_token: Optional[str] = Depends(optional_bearer)) -> Any:
    """GDPR Art. 20 – export user data. Stub: not implemented."""
    from fastapi.responses import JSONResponse
    return JSONResponse(status_code=501, content={"detail": "Not implemented; use Next.js auth layer."})


@app.get("/api/v1/search/stream")
async def search_stream(
    q: str,
    _token: Optional[str] = Depends(optional_bearer),
) -> Any:
    """
    SSE stream: retrieve → stream generate. No citation verify/hallucination on stream (Phase 2).
    Query param: q (required).
    """
    query = (q or "").strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query parameter 'q' required")

    try:
        hits, _ = await search_retrieve(query, top_k=20)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Retrieval failed: {e}") from e

    async def event_stream():
        async for chunk in generate_stream_events(query, hits, user_tier="free"):
            yield chunk

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/api/v1/history")
async def history(
    limit: int = 20,
    offset: int = 0,
    _token: Optional[str] = Depends(optional_bearer),
) -> Any:
    """Paginated query history. Stub: returns empty list until query_log storage is wired."""
    return {"items": [], "total": 0, "limit": limit, "offset": offset}


@app.get("/api/v1/search/{query_id}")
async def get_search_by_id(
    query_id: str,
    _token: Optional[str] = Depends(optional_bearer),
) -> Any:
    """Get historical search result by query_id. Stub: 404 until storage is available."""
    raise HTTPException(status_code=404, detail="Query not found")


@app.post("/api/v1/search", response_model=SearchResponse)
async def search(
    request: Request,
    payload: SearchRequest,
    _token: Optional[str] = Depends(optional_bearer),
) -> Any:
    """
    Full RAG search: retrieve → generate → verify citations → hallucination score.
    Returns OpenAPI SearchResponse shape.
    """
    query = payload.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query must not be empty")

    start_ms = int(time.time() * 1000)
    query_id = str(uuid.uuid4())

    # 1. Retrieval (D2: use RAG_TOP_K_DEFAULT when top_k not provided; Sprint 1b: expand_retrieval)
    top_k = payload.top_k if payload.top_k is not None else RAG_TOP_K_DEFAULT
    use_expansion = RAG_QUERY_EXPANSION_ENABLED or getattr(payload, "expand_retrieval", False)
    try:
        hits, cache_hit = await search_retrieve(query, top_k=top_k, expand_query=use_expansion)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=502, detail=f"Search service error: {e.response.text}") from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Retrieval failed: {e}") from e

    # 2. Generation (or self-consistency when requested for pro/enterprise)
    use_self_consistency = (
        payload.user_tier in ("pro", "enterprise")
        and (request.headers.get("X-Use-Self-Consistency") or "").strip().lower() in ("1", "true", "yes")
    )
    response_text = ""
    model_used = "unknown"
    try:
        if use_self_consistency:
            sc = await call_self_consistency(query, hits, n_samples=3, user_tier=payload.user_tier)
            responses = sc.get("responses") or []
            response_text = responses[0] if responses else ""
            model_used = sc.get("model_used") or "unknown"
        else:
            response_text, model_used = await generate_answer(query, hits, user_tier=payload.user_tier)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=502, detail=f"Model router error: {e.response.text}") from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Generation failed: {e}") from e

    # 3. Citation verification
    claims: List[Dict[str, Any]] = []
    try:
        claims = await verify_citations(response_text, hits)
    except Exception:
        pass  # Non-fatal: continue with empty claims

    # 4. Hallucination score
    hallucination_score_value: Optional[float] = None
    try:
        score_resp = await hallucination_score(claims)
        hallucination_score_value = score_resp.get("hallucination_score")
    except Exception:
        pass

    # D4: Fallback to sources-only when confidence is low
    response_type_out: Optional[str] = None
    if RAG_FALLBACK_TO_SOURCES_WHEN_LOW_CONFIDENCE:
        unverified_count = sum(1 for c in claims if str(c.get("status")) in ("unverified", "no_citation"))
        fraction_unverified = unverified_count / len(claims) if claims else 0.0
        low_conf = (
            (hallucination_score_value is not None and hallucination_score_value > 0.5)
            or fraction_unverified > 0.3
            or len(hits) < 5
        )
        if low_conf:
            response_type_out = "sources_only"
            parts = [f"Source [{i}]: {(h.get('snippet') or '').strip()[:500]}" for i, h in enumerate(hits[:15], start=1)]
            response_text = "\n\n".join(parts) if parts else "No sources available."

    # 5. Build citations list (from hits, 1-based id)
    citations_out = [
        CitationOut(
            id=i,
            title=(h.get("title") or "").strip() or None,
            url=(h.get("url") or "").strip() or None,
            snippet=(h.get("snippet") or "").strip()[:500] or None,
        )
        for i, h in enumerate(hits[:15], start=1)
    ]

    latency_ms = int(time.time() * 1000) - start_ms

    # E1: Record for rolling metrics
    total_claims = len(claims)
    verified_count = sum(1 for c in claims if str(c.get("status")) == "verified")
    _metrics_ring.append({
        "hallucination_score": hallucination_score_value,
        "total_claims": total_claims,
        "verified_count": verified_count,
    })

    return SearchResponse(
        query_id=query_id,
        response=response_text,
        citations=citations_out,
        hallucination_score=hallucination_score_value,
        latency_ms=latency_ms,
        model_used=model_used,
        cache_hit=cache_hit,
        response_type=response_type_out,
    )


# ---- Sprint 2: Prometheus /metrics (scrapeable) ----
def _prometheus_metrics_text() -> str:
    """Build Prometheus exposition format from rolling metrics (no extra deps)."""
    if not _metrics_ring:
        h_rate = 0.0
        coverage = 0.0
        total_claims = 0
        sample_size = 0
    else:
        total_claims = sum(m["total_claims"] for m in _metrics_ring)
        verified_total = sum(m["verified_count"] for m in _metrics_ring)
        scores = [m["hallucination_score"] for m in _metrics_ring if m.get("hallucination_score") is not None]
        h_rate = sum(scores) / len(scores) if scores else 0.0
        coverage = verified_total / total_claims if total_claims else 0.0
        sample_size = len(_metrics_ring)

    lines = [
        "# HELP rag_hallucination_rate_rolling Rolling average hallucination score (0-1).",
        "# TYPE rag_hallucination_rate_rolling gauge",
        f"rag_hallucination_rate_rolling{{component=\"rag_gateway\",domain=\"general\"}} {h_rate:.4f}",
        "# HELP rag_verification_coverage Fraction of claims verified.",
        "# TYPE rag_verification_coverage gauge",
        f"rag_verification_coverage{{component=\"rag_gateway\",domain=\"general\"}} {coverage:.4f}",
        "# HELP rag_claim_count_total Total claims in rolling window.",
        "# TYPE rag_claim_count_total gauge",
        f"rag_claim_count_total{{component=\"rag_gateway\",domain=\"general\"}} {total_claims}",
        "# HELP rag_metrics_sample_size Number of searches in rolling window.",
        "# TYPE rag_metrics_sample_size gauge",
        f"rag_metrics_sample_size{{component=\"rag_gateway\",domain=\"general\"}} {sample_size}",
    ]
    return "\n".join(lines) + "\n"


@app.get("/metrics", response_class=PlainTextResponse)
async def prometheus_metrics() -> str:
    """
    Prometheus scrape endpoint. Exposes rolling RAG metrics in text format.
    No auth (for internal Prometheus scrapers). Sprint 2.
    """
    return _prometheus_metrics_text()


# ---- E1: Metrics (Sprint 7 Phase E) ----
@app.get("/api/v1/metrics")
async def get_metrics(_token: Optional[str] = Depends(optional_bearer)) -> Dict[str, Any]:
    """
    Return rolling metrics: hallucination_rate_rolling, verification_coverage, claim_count_total.
    Based on last N search responses (in-memory).
    """
    if not _metrics_ring:
        return {
            "hallucination_rate_rolling": 0.0,
            "verification_coverage": 0.0,
            "claim_count_total": 0,
            "sample_size": 0,
        }
    total_claims = sum(m["total_claims"] for m in _metrics_ring)
    verified_total = sum(m["verified_count"] for m in _metrics_ring)
    scores = [m["hallucination_score"] for m in _metrics_ring if m["hallucination_score"] is not None]
    avg_score = sum(scores) / len(scores) if scores else 0.0
    coverage = verified_total / total_claims if total_claims else 0.0
    return {
        "hallucination_rate_rolling": round(avg_score, 4),
        "verification_coverage": round(coverage, 4),
        "claim_count_total": total_claims,
        "sample_size": len(_metrics_ring),
    }


# ---- E2: User feedback (Sprint 7 Phase E) ----
class FeedbackRequest(BaseModel):
    query_id: str = Field(..., description="Query id from search response")
    response_accurate: bool = Field(..., description="Whether the user found the response accurate")
    comment: Optional[str] = Field(None, max_length=2000)


@app.post("/api/v1/feedback")
async def post_feedback(
    payload: FeedbackRequest,
    _token: Optional[str] = Depends(optional_bearer),
) -> Dict[str, str]:
    """Store user feedback (Was this accurate?) for later analysis. Appends to file or in-memory."""
    record = {
        "query_id": payload.query_id,
        "response_accurate": payload.response_accurate,
        "comment": (payload.comment or "").strip() or None,
    }
    try:
        _FEEDBACK_PATH.parent.mkdir(parents=True, exist_ok=True)
        with open(_FEEDBACK_PATH, "a", encoding="utf-8") as f:
            f.write(json.dumps(record) + "\n")
    except Exception:
        pass  # Non-fatal
    return {"status": "ok", "message": "Feedback recorded"}
