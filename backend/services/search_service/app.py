from __future__ import annotations

"""
General Domain Search Service API (Phase 2 – Sprint 5, Week 11).

Exposes:
- POST /api/v1/search  (retrieval-only MVP: BM25 + vector + RRF fusion)

Scope: General domain only. Does not handle other domains.
"""

import os
import uuid
from typing import Any, List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from backend.shared.cache import get_cached_search, set_cached_search
from backend.shared.semantic_cache import (
    get_semantic_cached_search,
    set_semantic_cached_search,
)
from .retrieval import (
    bm25_search,
    rrf_fusion,
    rrf_fusion_multi,
    vector_search,
    RetrievedDocument,
)
from .scoring import apply_authority_and_freshness, classify_query_type_for_freshness
from .query_expansion import expand_query_lightweight


app = FastAPI(title="General Domain Search Service", version="0.2.0")


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4096)
    top_k: int = Field(20, ge=1, le=100)
    focus_mode: Optional[str] = Field(
        default=None,
        description="Optional focus mode (e.g., 'web', 'academic', 'finance'). Currently unused.",
    )
    expand_query: bool = Field(
        False,
        description="When True, generate 2–4 query variants, retrieve for each, merge with RRF (Sprint 1b retrieval augmentation). Uses effective top_k at least 30.",
    )


class SearchHit(BaseModel):
    id: str
    url: str
    title: str
    snippet: str
    source: str
    score_bm25: Optional[float] = None
    score_vector: Optional[float] = None
    fused_score: Optional[float] = None
    consensus_score: Optional[float] = None


class SearchResponseSimple(BaseModel):
    query_id: str
    query: str
    hits: List[SearchHit]
    # In later phases this can expose more metadata (e.g., timing, scoring breakdown).


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


def _docs_to_hits(ranked: List[RetrievedDocument]) -> List[dict]:
    return [
        {
            "id": doc.id,
            "url": doc.url,
            "title": doc.title,
            "snippet": doc.snippet,
            "source": doc.source,
            "score_bm25": doc.score_bm25,
            "score_vector": doc.score_vector,
            "fused_score": doc.fused_score,
            "consensus_score": doc.consensus_score,
        }
        for doc in ranked
    ]


@app.post("/api/v1/search", response_model=SearchResponseSimple)
async def search_endpoint(payload: SearchRequest) -> Any:
    """
    Hybrid search endpoint for General domain.

    Phase 2 – Sprint 5, Week 11: BM25 + vector + RRF fusion.
    Sprint 1b: expand_query=True → 2–4 query variants, retrieve each, merge with RRF; effective top_k >= 30.
    """
    query = payload.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query must not be empty")

    expand_query = getattr(payload, "expand_query", False)
    effective_top_k = max(payload.top_k, 30) if expand_query else payload.top_k

    # Cache lookup: only for non-expanded path (exact query). Expanded path bypasses cache.
    if not expand_query:
        cached_hits = get_cached_search(query)
        if cached_hits is not None:
            hits = [SearchHit(**h) for h in cached_hits]
            return SearchResponseSimple(
                query_id=str(uuid.uuid4()),
                query=query,
                hits=hits,
            )

        semantic_cache_key: str | None = None
        semantic_hit = get_semantic_cached_search(query)
        if semantic_hit is not None:
            cached_hits_sem, semantic_cache_key = semantic_hit
            hits = [SearchHit(**h) for h in cached_hits_sem]
            return SearchResponseSimple(
                query_id=str(uuid.uuid4()),
                query=query,
                hits=hits,
            )

    query_type = classify_query_type_for_freshness(query)

    if expand_query:
        # Sprint 1b: retrieval augmentation – multiple query variants, merge with RRF
        variants = expand_query_lightweight(query, max_variants=4)
        if not variants:
            variants = [query]
        per_query_limit = max(15, (effective_top_k + len(variants) - 1) // len(variants))
        list_of_results: List[List[RetrievedDocument]] = []
        for v in variants:
            try:
                bm25_results = bm25_search(v, limit=per_query_limit)
            except Exception as exc:
                raise HTTPException(status_code=502, detail=f"Elasticsearch search failed: {exc}") from exc
            try:
                vector_results = vector_search(v, limit=per_query_limit)
            except Exception:
                vector_results = []
            fused_one = rrf_fusion(bm25_results, vector_results, top_k=per_query_limit)
            list_of_results.append(fused_one)
        fused = rrf_fusion_multi(list_of_results, top_k=effective_top_k)
    else:
        # Single-query path (unchanged)
        try:
            bm25_results = bm25_search(query, limit=payload.top_k)
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Elasticsearch search failed: {exc}") from exc
        try:
            vector_results = vector_search(query, limit=payload.top_k)
        except Exception:
            vector_results = []
        fused = rrf_fusion(bm25_results, vector_results, top_k=payload.top_k)

    ranked = apply_authority_and_freshness(fused, query_type=query_type)
    hits_payload = _docs_to_hits(ranked)
    hits = [SearchHit(**h) for h in hits_payload]

    if not expand_query:
        set_cached_search(query, hits_payload)

    return SearchResponseSimple(
        query_id=str(uuid.uuid4()),
        query=query,
        hits=hits,
    )

