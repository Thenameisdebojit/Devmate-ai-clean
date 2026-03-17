# Redis consumer + chunker + PG store - General Domain RAG (Phase 1)
import json
import os
import uuid
from typing import Any

from .chunker import chunk_text


REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")
CRAWL_QUEUE_KEY = os.environ.get("CRAWL_QUEUE_KEY", "kre-general:crawler:raw_pages")
CHUNKS_QUEUE_KEY = os.environ.get("CHUNKS_QUEUE_KEY", "kre-general:crawler:chunks")
PG_DSN = os.environ.get(
    "DATABASE_URL",
    "postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev",
)


def get_redis():
    import redis
    return redis.from_url(REDIS_URL)


def get_pg():
    import psycopg2
    return psycopg2.connect(PG_DSN)


def process_one(raw_json: str) -> list[dict[str, Any]]:
    """Parse one raw page JSON, chunk, return chunk dicts for indexing."""
    data = json.loads(raw_json)
    url = data.get("url") or ""
    title = data.get("title") or ""
    content = data.get("content") or ""
    domain = data.get("domain") or ""
    content_hash = data.get("content_hash") or ""
    doc_type = data.get("doc_type", "web")

    chunks = chunk_text(content, chunk_size=800, overlap=200)
    doc_id = str(uuid.uuid4())
    out = []
    for i, c in enumerate(chunks):
        out.append({
            "doc_id": doc_id,
            "chunk_index": i,
            "total_chunks": len(chunks),
            "url": url,
            "title": title,
            "content": c,
            "domain": domain,
            "content_hash": content_hash,
            "doc_type": doc_type,
        })
    return out


def store_doc_metadata(cursor, doc_id: str, url: str, title: str, domain: str, content_hash: str, doc_type: str):
    cursor.execute(
        """
        INSERT INTO documents (doc_id, url, title, content_hash, last_crawled, domain, doc_type)
        VALUES (%s, %s, %s, %s, NOW(), %s, %s)
        ON CONFLICT (url) DO UPDATE SET title = EXCLUDED.title, content_hash = EXCLUDED.content_hash, last_crawled = NOW()
        """,
        (doc_id, url, title, content_hash, domain, doc_type),
    )


def run_consumer(limit: int = 100) -> int:
    """Pop from Redis raw_pages, chunk, store metadata in PG, push chunks to CHUNKS_QUEUE_KEY."""
    r = get_redis()
    try:
        conn = get_pg()
    except Exception:
        conn = None
    processed = 0
    for _ in range(limit):
        raw = r.lpop(CRAWL_QUEUE_KEY)
        if raw is None:
            break
        s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        try:
            chunks = process_one(s)
        except Exception:
            continue
        if not chunks:
            continue
        first = chunks[0]
        doc_id = first["doc_id"]
        if conn:
            try:
                with conn.cursor() as cur:
                    store_doc_metadata(
                        cur,
                        doc_id,
                        first["url"],
                        first["title"],
                        first["domain"],
                        first.get("content_hash", ""),
                        first.get("doc_type", "web"),
                    )
                conn.commit()
            except Exception:
                conn.rollback()
        for ch in chunks:
            r.rpush(CHUNKS_QUEUE_KEY, json.dumps(ch, ensure_ascii=False))
        processed += 1
    if conn:
        conn.close()
    return processed


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=100)
    args = ap.parse_args()
    n = run_consumer(limit=args.limit)
    print(f"Processed {n} documents")
