## General Domain Semantic Cache – Retrieval (Sprint 5 – 2.3.2)

This guide explains the optional **semantic cache** for the general-domain
search service. It allows semantically similar queries to reuse cached hybrid
search results instead of always hitting Elasticsearch and Weaviate.

---

### 1. Components

- `backend/shared/embeddings.py`
  - Synchronous client for an OpenAI-compatible `/v1/embeddings` endpoint.
  - Uses the same `LLM_API_BASE` / `LLM_API_KEY` env vars as the LLM client.
  - Env:
    - `EMBEDDING_MODEL` (default: `text-embedding-3-small`)
    - `EMBEDDING_TIMEOUT_SECONDS` (default: `10`)

- `backend/shared/semantic_cache.py`
  - Redis-backed cache for search results keyed by a hash of
    `(embedding_model, embedding_vector)`.
  - Env:
    - `SEMANTIC_CACHE_ENABLED` – `"1"`, `"true"`, `"yes"` to enable (default: disabled).
    - `SEMANTIC_CACHE_TTL_SECONDS` – TTL for entries (default: `1800` = 30 minutes).

- `backend/services/search_service/app.py`
  - `POST /api/v1/search`:
    - Checks **exact query cache** first.
    - Then optionally checks **semantic cache**.
    - On miss, runs BM25 + vector + hybrid ranking, then writes to both caches.

---

### 2. Behaviour

Request flow for `POST /api/v1/search`:

1. **Exact cache lookup** (`backend/shared/cache.py`):
   - Key: SHA-256 of the normalised query string.
   - If hit: return cached hits immediately.

2. **Semantic cache lookup** (if enabled):
   - `get_semantic_cached_search(query)`:
     - Calls `get_text_embedding(query)` to obtain `(model, embedding_vector)`.
     - Computes a semantic key:
       - `kre-general:search:cache:semantic:{sha256(model+embedding)}`
     - Looks up hits in Redis.
   - If hit: rebuild `SearchHit` models from cached dicts and return.

3. **On miss**:
   - Execute BM25 + vector + RRF fusion.
   - Apply authority & freshness & consensus.
   - Build hits list and:
     - Store in **exact cache** keyed by query string.
     - If a semantic cache key was computed, store in **semantic cache** as well.

The semantic cache is intentionally **best-effort**:

- If embeddings are misconfigured or the embedding call fails:
  - The cache silently disables itself for that request.
  - Retrieval falls back to normal ES/Weaviate behaviour.

---

### 3. Configuration

Minimal configuration to enable semantic cache:

```bash
export REDIS_URL=redis://localhost:6380/0
export LLM_API_BASE=http://localhost:8000          # Must expose /v1/embeddings
export LLM_API_KEY=sk-...                          # If required by your backend
export EMBEDDING_MODEL=text-embedding-3-small
export SEMANTIC_CACHE_ENABLED=1
export SEMANTIC_CACHE_TTL_SECONDS=1800
```

You can tune:

- `SEMANTIC_CACHE_TTL_SECONDS` based on how often your corpus changes.
- `EMBEDDING_MODEL` for quality/speed trade-offs.

---

### 4. Data format

Semantic cache values are JSON-encoded lists of dicts corresponding to the
`SearchHit` fields:

```json
[
  {
    "id": "doc1",
    "url": "https://example.com/1",
    "title": "Doc 1",
    "snippet": "Content...",
    "source": "hybrid",
    "score_bm25": 1.23,
    "score_vector": 0.98,
    "fused_score": 2.11,
    "consensus_score": 0.8
  }
]
```

Both exact and semantic cache share the same payload shape, so cached hits can
be reconstructed into `SearchHit` models uniformly.

---

### 5. Testing

Unit tests:

- `backend/tests/test_semantic_cache.py`:
  - Uses a fake Redis client and patched embeddings to assert:
    - Miss → set → hit round-trip works.
    - Cache keys are deterministic for a given embedding.

Run:

```bash
pytest backend/tests/test_semantic_cache.py -v
```

---

### 6. Production considerations

1. **Safety** – Semantic cache is opt-in and falls back gracefully:
   - With `SEMANTIC_CACHE_ENABLED=0` or misconfigured embeddings, retrieval
     behaves exactly as before.

2. **Performance** – Each miss incurs an embedding call:
   - For popular queries, semantic cache reduces ES/Weaviate load.
   - For long-tail queries, you can monitor embedding QPS and adjust TTL.

3. **Evolution** – Future phases can:
   - Add a semantic cache **hit-rate metric** to monitoring.
   - Introduce per-user or per-tenant segmentation keys if needed.
   - Swap the embedding model without changing cache code.

