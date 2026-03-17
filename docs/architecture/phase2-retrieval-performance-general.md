## General Domain Retrieval Performance & Caching – Phase 2, Sprint 5 (Week 13)

**Scope:** General domain only. This document summarizes bulk indexing usage and the initial caching strategy for the hybrid search service.

### Bulk Indexing (Existing Pipeline)

- Indexer: `backend/services/indexer/indexer.py`
  - Reads chunks from Redis list `kre-general:crawler:chunks`.
  - Writes to:
    - Elasticsearch index `kre-general-documents` (BM25 side).
    - Weaviate class `GeneralDocument` (vector side).
- To perform a bulk indexing run in local dev:
  1. Ensure services are running via `docker-compose.dev.yml` (`kre-general-elasticsearch`, `kre-general-weaviate`, `kre-general-redis`, etc.).
  2. Run the crawler + document processor to populate `kre-general:crawler:chunks`.
  3. Run the indexer from `backend/`:
     - `poetry run python services/indexer/indexer.py --limit 1000`
     - Repeat or increase `--limit` for larger batches.

In production, this pattern scales to multi-million document ingestion with larger batch sizes and external orchestration.

### Caching Strategy (Week 13)

- **Cache backend:** Redis (same general-domain instance; see `REDIS_URL`, default `redis://localhost:6380/0`).
- **Module:** `backend/shared/cache.py`
  - Functions:
    - `get_cached_search(query: str) -> Optional[list[dict]]`
      - Returns cached hits (as list of dicts) for an exact query or `None` on miss.
    - `set_cached_search(query: str, hits: list[dict], ttl_seconds: int = 3600)`
      - Stores hits for an exact query with a TTL (default 1 hour).
  - Keying:
    - Normalises query (strip + lowercase) and uses SHA-256:
      - Key format: `kre-general:search:cache:text:{sha256(normalized_query)}`.

### Integration into `/api/v1/search`

- In `backend/services/search_service/app.py`:
  1. Normalise and validate the input query.
  2. Attempt cache lookup:
     - `cached_hits = get_cached_search(query)`
     - On hit: rebuild `SearchHit` models from cached dicts and return immediately with a new `query_id`.
  3. On miss:
     - Execute BM25 + vector search.
     - Fuse via RRF, then apply authority & freshness scoring.
     - Build `hits` list.
     - Store hits in cache via `set_cached_search`.

This provides an exact-query result cache layer suitable for repeated questions (e.g., from multiple users).

### Future Work

- Semantic cache:
  - Use query embeddings (from LLM/embedding service) and key by embedding similarity, not just exact text.
- Benchmarking:
  - Add a lightweight benchmarking script that issues synthetic queries and records P50/P95/P99 latencies for:
    - Cold cache vs. warm cache.
    - Different `top_k` values.

