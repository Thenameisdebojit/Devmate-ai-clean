from __future__ import annotations

"""
Hybrid retrieval for General Domain (Elasticsearch BM25 + Weaviate vector search).

Phase 2 – Sprint 5, Week 11:
- Implement BM25 search against kre-general-documents
- Implement vector search against Weaviate GeneralDocument
- Implement Reciprocal Rank Fusion (RRF) to combine results
"""

import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from elasticsearch import Elasticsearch


ELASTICSEARCH_URL = os.environ.get("ELASTICSEARCH_URL", "http://localhost:9201")
ELASTICSEARCH_INDEX = os.environ.get("ELASTICSEARCH_INDEX", "kre-general-documents")

WEAVIATE_URL = os.environ.get("WEAVIATE_URL", "http://localhost:8081")
WEAVIATE_CLASS = os.environ.get("WEAVIATE_CLASS", "GeneralDocument")


@dataclass
class RetrievedDocument:
    """Unified representation of a retrieved document from any backend."""

    id: str
    url: str
    title: str
    snippet: str
    source: str  # "bm25" | "vector" | "hybrid"
    score_bm25: float | None = None
    score_vector: float | None = None
    fused_score: float | None = None
    consensus_score: float | None = None  # Fraction of docs agreeing on strongest claim (for explainability)


def _get_es_client() -> Elasticsearch:
    return Elasticsearch(ELASTICSEARCH_URL)


def bm25_search(
    query: str,
    limit: int = 20,
    date_range_days: Optional[int] = None,
) -> List[RetrievedDocument]:
    """
    BM25 search against Elasticsearch for general-domain documents.

    Args:
        query: Search query string
        limit: Maximum number of results
        date_range_days: Optional number of days to look back from now for published_date filter.
                        If None, uses ES_DATE_RANGE_DAYS env var if ES_ENABLE_DATE_FILTER=1.
                        If ES_ENABLE_DATE_FILTER=0, no date filter is applied.
    """
    client = _get_es_client()

    # Build query with optional date filter (2.1.1-A)
    must_clauses = [
        {
            "multi_match": {
                "query": query,
                "fields": ["title^2", "content"],
                "type": "best_fields",
                "fuzziness": "AUTO",
            }
        },
        {"term": {"domain": "general"}},
    ]

    filter_clauses = []
    # Read env vars at function call time for testability
    es_enable_date_filter = os.environ.get("ES_ENABLE_DATE_FILTER", "0").strip().lower() in ("1", "true", "yes")
    if es_enable_date_filter:
        es_date_range_days = int(os.environ.get("ES_DATE_RANGE_DAYS", "365"))
        days = date_range_days if date_range_days is not None else es_date_range_days
        cutoff_date = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        filter_clauses.append({"range": {"published_date": {"gte": cutoff_date}}})

    query_dict: Dict[str, Any] = {"bool": {"must": must_clauses}}
    if filter_clauses:
        query_dict["bool"]["filter"] = filter_clauses

    response = client.search(
        index=ELASTICSEARCH_INDEX,
        query=query_dict,
        size=limit,
    )

    hits = (response or {}).get("hits", {}).get("hits", [])
    results: List[RetrievedDocument] = []

    for hit in hits:
        src = hit.get("_source", {})
        results.append(
            RetrievedDocument(
                id=str(hit.get("_id")),
                url=str(src.get("url") or ""),
                title=str(src.get("title") or ""),
                snippet=str(src.get("content") or "")[:500],
                source="bm25",
                score_bm25=float(hit.get("_score") or 0.0),
            )
        )

    return results


def vector_search(query: str, limit: int = 20) -> List[RetrievedDocument]:
    """
    Vector (semantic) search against Weaviate GeneralDocument using GraphQL.
    """
    import json
    import urllib.request

    graphql_query = {
        "query": """
        {
          Get {
            %s(
              limit: %d
              nearText: { concepts: [%s] }
            ) {
              title
              content
              url
              _additional {
                id
                distance
              }
            }
          }
        }
        """
        % (
            WEAVIATE_CLASS,
            limit,
            json.dumps(query),
        )
    }

    req = urllib.request.Request(
        f"{WEAVIATE_URL}/v1/graphql",
        data=json.dumps(graphql_query).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return []

    docs: List[RetrievedDocument] = []
    get_block: Dict[str, Any] = (data or {}).get("data", {}).get("Get", {})
    objects: List[Dict[str, Any]] = get_block.get(WEAVIATE_CLASS, []) if isinstance(get_block, dict) else []

    for obj in objects:
        additional = obj.get("_additional", {}) or {}
        distance = additional.get("distance")
        score_vector = None
        if distance is not None:
            try:
                # Convert distance to a similarity-style score (smaller distance = higher score)
                score_vector = 1.0 / (1.0 + float(distance))
            except Exception:
                score_vector = None

        docs.append(
            RetrievedDocument(
                id=str(additional.get("id") or obj.get("url") or ""),
                url=str(obj.get("url") or ""),
                title=str(obj.get("title") or ""),
                snippet=str(obj.get("content") or "")[:500],
                source="vector",
                score_vector=score_vector,
            )
        )

    return docs


def rrf_fusion(
    bm25_results: List[RetrievedDocument],
    vector_results: List[RetrievedDocument],
    k_rrf: int = 60,
    top_k: int = 20,
) -> List[RetrievedDocument]:
    """
    Reciprocal Rank Fusion (RRF) to combine BM25 + vector results.
    RRF(d) = sum_i 1 / (k_rrf + rank_i)
    """
    scores: Dict[str, float] = {}
    docs_by_id: Dict[str, RetrievedDocument] = {}

    def _update_scores(results: List[RetrievedDocument], source: str) -> None:
        for rank, doc in enumerate(results, start=1):
            if not doc.id:
                # Fallback key if id is missing
                doc_id = f"{source}:{doc.url}"
            else:
                doc_id = doc.id

            docs_by_id.setdefault(doc_id, doc)
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k_rrf + rank)

    _update_scores(bm25_results, "bm25")
    _update_scores(vector_results, "vector")

    # Attach fused scores back onto documents
    fused_docs: List[RetrievedDocument] = []
    for doc_id, score in scores.items():
        base = docs_by_id[doc_id]
        fused_docs.append(
            RetrievedDocument(
                id=base.id,
                url=base.url,
                title=base.title,
                snippet=base.snippet,
                source="hybrid",
                score_bm25=base.score_bm25,
                score_vector=base.score_vector,
                fused_score=score,
            )
        )

    fused_docs.sort(key=lambda d: d.fused_score or 0.0, reverse=True)
    return fused_docs[:top_k]


def rrf_fusion_multi(
    list_of_results: List[List[RetrievedDocument]],
    k_rrf: int = 60,
    top_k: int = 20,
) -> List[RetrievedDocument]:
    """
    RRF over multiple result lists (e.g. one list per expanded query).
    Score(doc) = sum over each list: 1 / (k_rrf + rank_in_list).
    Used for query expansion: merge results from 2–4 variants, dedup by id/url.
    """
    scores: Dict[str, float] = {}
    docs_by_id: Dict[str, RetrievedDocument] = {}

    for result_list in list_of_results:
        for rank, doc in enumerate(result_list, start=1):
            doc_id = doc.id if doc.id else f"url:{doc.url}"
            docs_by_id.setdefault(doc_id, doc)
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k_rrf + rank)

    fused: List[RetrievedDocument] = []
    for doc_id, score in scores.items():
        base = docs_by_id[doc_id]
        fused.append(
            RetrievedDocument(
                id=base.id,
                url=base.url,
                title=base.title,
                snippet=base.snippet,
                source="hybrid",
                score_bm25=base.score_bm25,
                score_vector=base.score_vector,
                fused_score=score,
            )
        )
    fused.sort(key=lambda d: d.fused_score or 0.0, reverse=True)
    return fused[:top_k]


def hybrid_search_one_query(query: str, limit: int = 20) -> List[RetrievedDocument]:
    """
    Single-query hybrid search: BM25 + vector + RRF for one query.
    Used by app.py for non-expanded path and for each variant in expanded path.
    Does not apply authority/freshness (caller does that).
    """
    bm25_results = bm25_search(query, limit=limit)
    try:
        vector_results = vector_search(query, limit=limit)
    except Exception:
        vector_results = []
    return rrf_fusion(bm25_results, vector_results, top_k=limit)

