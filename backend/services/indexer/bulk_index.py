from __future__ import annotations

"""
Bulk indexer: Postgres/CSV -> Elasticsearch + Weaviate (Phase 2 – Sprint 5, Week 13).

This complements the Redis-based indexer by providing a one-shot bulk
ingestion job suitable for large backfills (hundreds of thousands to millions
of documents), while reusing the existing ES/Weaviate indexing helpers.

Usage (from repo root):

  PYTHONPATH=<repo_root> python backend/services/indexer/bulk_index.py --source csv --path data/docs.csv
  PYTHONPATH=<repo_root> python backend/services/indexer/bulk_index.py --source postgres --max-docs 100000
"""

import argparse
import csv
import os
from typing import Any, Dict, Iterable, List, Optional

import psycopg2

from .indexer import (
    chunk_to_es_doc,
    ensure_es_index,
    get_es_client,
    index_to_es,
    index_to_weaviate,
)


PG_DSN = os.environ.get(
    "DATABASE_URL",
    "postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev",
)


def _load_from_csv(path: str, max_docs: Optional[int] = None) -> Iterable[Dict[str, Any]]:
    """
    Load documents from a CSV file.

    Expected columns (header row):
      - url
      - title
      - content
      - doc_id (optional)
      - chunk_index (optional, default 0)
    """
    count = 0
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            if max_docs is not None and count >= max_docs:
                break
            url = (row.get("url") or "").strip()
            content = (row.get("content") or "").strip()
            if not url or not content:
                continue
            ch: Dict[str, Any] = {
                "doc_id": row.get("doc_id") or url,
                "chunk_index": int(row.get("chunk_index") or 0),
                "title": row.get("title") or "",
                "content": content,
                "url": url,
            }
            count += 1
            yield ch


def _load_from_postgres(max_docs: Optional[int] = None) -> Iterable[Dict[str, Any]]:
    """
    Load documents from Postgres `documents` table.

    Expected columns:
      - url
      - title
      - content
      - doc_id (optional; falls back to url)
    """
    try:
        conn = psycopg2.connect(PG_DSN)
    except Exception:
        return []

    sql = """
        SELECT url, title, content, COALESCE(doc_id::text, url) AS doc_id
        FROM documents
        WHERE content IS NOT NULL AND url IS NOT NULL
    """
    if max_docs is not None:
        sql += " LIMIT %s"
    try:
        with conn, conn.cursor() as cur:
            if max_docs is not None:
                cur.execute(sql, (max_docs,))
            else:
                cur.execute(sql)
            for url, title, content, doc_id in cur.fetchall():
                yield {
                    "doc_id": doc_id,
                    "chunk_index": 0,
                    "title": title or "",
                    "content": content or "",
                    "url": url or "",
                }
    finally:
        conn.close()


def run_bulk_index(
    source: str,
    path: Optional[str] = None,
    batch_size: int = 500,
    max_docs: Optional[int] = None,
) -> Dict[str, int]:
    """
    Run bulk index job from the given source into ES + Weaviate.

    Returns counters: {"elasticsearch": N, "weaviate": M, "failed": F}.
    """
    source = source.lower()
    if source not in {"csv", "postgres"}:
        raise ValueError("source must be 'csv' or 'postgres'")

    if source == "csv" and not path:
        raise ValueError("CSV source requires --path")

    if source == "csv":
        loader = _load_from_csv(path, max_docs=max_docs)
    else:
        loader = _load_from_postgres(max_docs=max_docs)

    es = get_es_client()
    ensure_es_index(es)

    indexed_es = 0
    indexed_w = 0
    failed = 0
    batch: List[Dict[str, Any]] = []

    for ch in loader:
        batch.append(ch)
        if len(batch) >= batch_size:
            es_docs = [chunk_to_es_doc(c) for c in batch]
            ok, err = index_to_es(es, es_docs)
            indexed_es += ok
            failed += err
            try:
                indexed_w += index_to_weaviate(batch)
            except Exception:
                # Weaviate is optional; log/monitor in real deployments.
                pass
            batch = []

    # Flush remainder
    if batch:
        es_docs = [chunk_to_es_doc(c) for c in batch]
        ok, err = index_to_es(es, es_docs)
        indexed_es += ok
        failed += err
        try:
            indexed_w += index_to_weaviate(batch)
        except Exception:
            pass

    return {"elasticsearch": indexed_es, "weaviate": indexed_w, "failed": failed}


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Bulk index documents into Elasticsearch + Weaviate.",
    )
    parser.add_argument(
        "--source",
        choices=["csv", "postgres"],
        required=True,
        help="Input source: csv file or Postgres documents table.",
    )
    parser.add_argument(
        "--path",
        help="Path to CSV file when --source=csv.",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=500,
        help="Batch size for ES/Weaviate writes (default: 500).",
    )
    parser.add_argument(
        "--max-docs",
        type=int,
        default=None,
        help="Optional maximum number of documents to index.",
    )
    args = parser.parse_args()

    try:
        stats = run_bulk_index(
            source=args.source,
            path=args.path,
            batch_size=args.batch_size,
            max_docs=args.max_docs,
        )
    except Exception as exc:
        print(f"Bulk index job failed: {exc}")
        return 1

    print("Bulk index stats:", stats)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

