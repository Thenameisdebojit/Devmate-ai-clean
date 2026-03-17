from __future__ import annotations

"""
Authority (PageRank) batch job for General Domain (Phase 2 – Sprint 5, Week 12).

This job computes a simple PageRank-like authority score over the general-domain
link graph and writes normalised scores into `documents.authority_score`.

It is intentionally lightweight and designed for small to medium graphs
(\<= hundreds of thousands of edges) using a pure-Python power iteration
implementation (no external graph library dependency).
"""

from __future__ import annotations

import os
from collections import defaultdict
from typing import Dict, Iterable, Tuple

import psycopg2


PG_DSN = os.environ.get(
    "DATABASE_URL",
    "postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev",
)
AUTHORITY_DOMAIN = os.environ.get("AUTHORITY_DOMAIN", "general")
PAGERANK_ITERATIONS = int(os.environ.get("AUTHORITY_PAGERANK_ITERATIONS", "20"))
PAGERANK_DAMPING = float(os.environ.get("AUTHORITY_PAGERANK_DAMPING", "0.85"))


def _get_pg_conn():
    return psycopg2.connect(PG_DSN)


def _load_links(conn) -> Iterable[Tuple[str, str]]:
    """
    Load (source_url, target_url) edges for the configured domain from `links` table.

    The schema is documented in `docs/architecture/general-link-graph-schema.md`.
    """
    sql = """
        SELECT source_url, target_url
        FROM links
        WHERE domain = %s
    """
    with conn.cursor() as cur:
        cur.execute(sql, (AUTHORITY_DOMAIN,))
        for source_url, target_url in cur.fetchall():
            if not source_url or not target_url:
                continue
            yield str(source_url), str(target_url)


def _compute_pagerank(
    edges: Iterable[Tuple[str, str]],
    damping: float = PAGERANK_DAMPING,
    iterations: int = PAGERANK_ITERATIONS,
) -> Dict[str, float]:
    """
    Compute a simple PageRank over the given directed edges using power iteration.
    """
    outlinks: Dict[str, set[str]] = defaultdict(set)
    nodes: set[str] = set()

    for src, dst in edges:
        outlinks[src].add(dst)
        nodes.add(src)
        nodes.add(dst)

    if not nodes:
        return {}

    n = len(nodes)
    nodes_list = list(nodes)

    rank: Dict[str, float] = {u: 1.0 / n for u in nodes_list}

    for _ in range(iterations):
        new_rank: Dict[str, float] = {}
        for u in nodes_list:
            new_rank[u] = (1.0 - damping) / n

        for src, targets in outlinks.items():
            if not targets:
                continue
            share = damping * rank.get(src, 0.0) / len(targets)
            for dst in targets:
                new_rank[dst] = new_rank.get(dst, (1.0 - damping) / n) + share

        rank = new_rank

    return rank


def _normalise_scores(scores: Dict[str, float]) -> Dict[str, float]:
    """
    Normalise PageRank scores to [0,1] for use as authority_score.
    """
    if not scores:
        return {}
    values = list(scores.values())
    min_v = min(values)
    max_v = max(values)
    if max_v <= min_v:
        return {u: 0.5 for u in scores}  # all equal; neutral mid-score
    span = max_v - min_v
    return {u: (v - min_v) / span for u, v in scores.items()}


def _write_authority_scores(conn, scores: Dict[str, float]) -> int:
    """
    Persist authority scores into documents.authority_score.

    Returns the number of rows updated.
    """
    if not scores:
        return 0

    sql = """
        UPDATE documents
        SET authority_score = %s
        WHERE url = %s
    """
    updated = 0
    with conn.cursor() as cur:
        for url, score in scores.items():
            cur.execute(sql, (float(score), url))
            if cur.rowcount:
                updated += cur.rowcount
    conn.commit()
    return updated


def run_pagerank_job() -> int:
    """
    Entry point for PageRank computation.

    Returns the number of documents whose authority_score was updated.
    """
    try:
        conn = _get_pg_conn()
    except Exception:
        return 0

    try:
        edges = list(_load_links(conn))
        scores_raw = _compute_pagerank(edges)
        scores = _normalise_scores(scores_raw)
        updated = _write_authority_scores(conn, scores)
    finally:
        conn.close()

    return updated


if __name__ == "__main__":
    updated_count = run_pagerank_job()
    print(f"Updated authority_score for {updated_count} document(s).")


