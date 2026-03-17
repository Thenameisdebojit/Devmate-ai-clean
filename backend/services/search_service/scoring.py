from __future__ import annotations

"""
Authority & freshness scoring for General Domain retrieval.

Phase 2 – Sprint 5, Week 12:
- Domain authority lookup (from PostgreSQL documents.authority_score)
- Freshness decay based on last_crawled timestamp
"""

import math
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Dict, Iterable, Optional

import psycopg2

from .retrieval import RetrievedDocument
from .consensus import compute_consensus


PG_DSN = os.environ.get(
    "DATABASE_URL",
    "postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev",
)


@dataclass
class AuthorityInfo:
    url: str
    authority_score: float
    last_crawled: Optional[datetime]


def classify_query_type_for_freshness(query: str) -> str:
    """
    Classify query into a coarse type for freshness decay:
    - "news": recent/time-sensitive queries
    - "academic": academic/evergreen content
    - "tech": default for technical/how-to/general

    This is intentionally lightweight and keyword-based; callers can refine later.
    """
    q = (query or "").lower()

    # News / time-sensitive: explicit recency or year references
    news_keywords = ["latest", "recent", "breaking", "today", "this week", "this month"]
    year_keywords = [" 2022", " 2023", " 2024", " 2025", " 2026", " 2027"]
    if any(k in q for k in news_keywords) or any(k in q for k in year_keywords):
        return "news"

    # Academic / evergreen: research/papers/journals
    academic_keywords = [
        "paper",
        "papers",
        "study",
        "studies",
        "journal",
        "conference",
        "doi",
        "arxiv",
        "peer-reviewed",
    ]
    if any(k in q for k in academic_keywords):
        return "academic"

    # How-to / tutorial content is long-lived but still generally "tech" here.
    # If needed we could introduce a separate "evergreen" type.

    return "tech"


def _get_pg_conn():
    return psycopg2.connect(PG_DSN)


def load_authority_info(urls: Iterable[str]) -> Dict[str, AuthorityInfo]:
    """
    Load authority_score and last_crawled from documents table for given URLs.
    """
    url_list = list({u for u in urls if u})
    if not url_list:
        return {}

    placeholders = ", ".join(["%s"] * len(url_list))
    query = f"""
        SELECT url, authority_score, last_crawled
        FROM documents
        WHERE url IN ({placeholders})
    """

    out: Dict[str, AuthorityInfo] = {}
    try:
        conn = _get_pg_conn()
    except Exception:
        return {}

    try:
        with conn.cursor() as cur:
            cur.execute(query, url_list)
            for url, authority_score, last_crawled in cur.fetchall():
                out[str(url)] = AuthorityInfo(
                    url=str(url),
                    authority_score=float(authority_score) if authority_score is not None else 0.5,
                    last_crawled=last_crawled.replace(tzinfo=timezone.utc) if last_crawled else None,
                )
    finally:
        conn.close()
    return out


def freshness_multiplier(
    last_crawled: Optional[datetime],
    query_type: str = "tech",
) -> float:
    """
    Compute freshness multiplier using exponential decay.

    F(t) = exp(-lambda * t_days)
    where lambda = ln(2) / half_life_days
    """
    if last_crawled is None:
        # Neutral score if we don't know recency
        return 0.5

    now = datetime.now(timezone.utc)
    age_days = max((now - last_crawled).days, 0)

    if query_type == "news":
        half_life = 7.0
    elif query_type == "academic":
        half_life = 365.0
    else:  # "tech" / default
        half_life = 180.0

    lam = math.log(2.0) / half_life
    return float(math.exp(-lam * age_days))


def authority_boost(authority_score: Optional[float]) -> float:
    """
    Map authority_score (0..1) to a multiplicative boost in [0.5, 1.5].
    """
    if authority_score is None:
        return 1.0

    # Clamp authority_score to [0,1]
    a = max(0.0, min(1.0, float(authority_score)))
    return 0.5 + a  # 0 -> 0.5, 1 -> 1.5


def apply_authority_and_freshness(
    docs: Iterable[RetrievedDocument],
    query_type: str = "tech",
) -> list[RetrievedDocument]:
    """
    Given fused documents with fused_score, apply authority & freshness multipliers.
    """
    docs_list = list(docs)
    urls = [d.url for d in docs_list]
    info_by_url = load_authority_info(urls)

    # Optional cross-source consensus multipliers and scores (TASK 2.2.3)
    consensus_by_url = compute_consensus(docs_list)

    scored: list[RetrievedDocument] = []
    for d in docs_list:
        info = info_by_url.get(d.url)
        a_score = info.authority_score if info else None
        last_crawled = info.last_crawled if info else None

        a_mult = authority_boost(a_score)
        f_mult = freshness_multiplier(last_crawled, query_type=query_type)
        mult_cons, frac_cons = consensus_by_url.get(d.url, (1.0, 0.0))

        base = d.fused_score if d.fused_score is not None else d.score_bm25 or 0.0
        final_score = base * a_mult * f_mult * mult_cons

        scored.append(
            RetrievedDocument(
                id=d.id,
                url=d.url,
                title=d.title,
                snippet=d.snippet,
                source=d.source,
                score_bm25=d.score_bm25,
                score_vector=d.score_vector,
                fused_score=final_score,
                consensus_score=frac_cons,
            )
        )

    scored.sort(key=lambda x: x.fused_score or 0.0, reverse=True)
    return scored

