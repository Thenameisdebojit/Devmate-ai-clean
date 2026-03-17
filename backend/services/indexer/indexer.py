# Indexer: Redis chunks -> Elasticsearch + Weaviate (General Domain RAG Phase 1)
import json
import os
from typing import Any

ES_INDEX = os.environ.get("ELASTICSEARCH_INDEX", "kre-general-documents")
WEAVIATE_URL = os.environ.get("WEAVIATE_URL", "http://localhost:8081")
CHUNKS_QUEUE_KEY = os.environ.get("CHUNKS_QUEUE_KEY", "kre-general:crawler:chunks")
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")


def get_redis():
    import redis
    return redis.from_url(REDIS_URL)


def get_es_client():
    from elasticsearch import Elasticsearch
    url = os.environ.get("ELASTICSEARCH_URL", "http://localhost:9201")
    return Elasticsearch(url)


def ensure_es_index(es):
    """Create index with minimal mapping if it does not exist (general domain)."""
    if not es.indices.exists(index=ES_INDEX):
        es.indices.create(
            index=ES_INDEX,
            body={
                "settings": {"number_of_shards": 1, "number_of_replicas": 0},
                "mappings": {
                    "properties": {
                        "chunkId": {"type": "keyword"},
                        "title": {"type": "text"},
                        "content": {"type": "text"},
                        "url": {"type": "keyword"},
                        "domain": {"type": "keyword"},
                        "authorityScore": {"type": "float"},
                    }
                },
            },
        )


def chunk_to_es_doc(ch: dict[str, Any]) -> dict[str, Any]:
    """Map chunk dict to ES document (match KRE schema)."""
    chunk_id = f"{ch.get('doc_id', '')}_{ch.get('chunk_index', 0)}"
    return {
        "chunkId": chunk_id,
        "title": ch.get("title") or "",
        "content": ch.get("content") or "",
        "url": ch.get("url") or "",
        "domain": "general",
        "authorityScore": 0.5,
    }


def index_to_es(es, docs: list[dict]) -> tuple[int, int]:
    from elasticsearch import helpers
    actions = [
        {"_index": ES_INDEX, "_id": d["chunkId"], "_source": d}
        for d in docs
    ]
    ok, err = 0, 0
    for resp in helpers.streaming_bulk(es, actions, raise_on_error=False):
        if resp[1]:
            err += 1
        else:
            ok += 1
    return ok, err


def index_to_weaviate(chunks: list[dict]) -> int:
    """Index chunks to Weaviate GeneralDocument via REST (no vectorizer; class must exist)."""
    import urllib.request
    n = 0
    for ch in chunks:
        chunk_id = f"{ch.get('doc_id', '')}_{ch.get('chunk_index', 0)}"
        obj = {
            "class": "GeneralDocument",
            "properties": {
                "title": ch.get("title") or "",
                "content": ch.get("content") or "",
                "url": ch.get("url") or "",
                "domain": "general",
            },
        }
        try:
            req = urllib.request.Request(
                f"{WEAVIATE_URL}/v1/objects",
                data=json.dumps(obj).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            urllib.request.urlopen(req, timeout=10)
            n += 1
        except Exception:
            pass
    return n


def run_indexer(limit: int = 200) -> dict[str, int]:
    r = get_redis()
    es = get_es_client()
    ensure_es_index(es)
    indexed_es, indexed_w, failed = 0, 0, 0
    batch = []
    batch_size = 50
    for _ in range(limit):
        raw = r.lpop(CHUNKS_QUEUE_KEY)
        if raw is None and not batch:
            break
        if raw is not None:
            s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            try:
                ch = json.loads(s)
                batch.append(ch)
            except Exception:
                failed += 1
                continue
        if len(batch) >= batch_size or (raw is None and batch):
            es_docs = [chunk_to_es_doc(c) for c in batch]
            ok, err = index_to_es(es, es_docs)
            indexed_es += ok
            failed += err
            try:
                indexed_w += index_to_weaviate(batch)
            except Exception:
                pass
            batch = []
    return {"elasticsearch": indexed_es, "weaviate": indexed_w, "failed": failed}


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=200)
    args = ap.parse_args()
    out = run_indexer(limit=args.limit)
    print("Indexed:", out)
