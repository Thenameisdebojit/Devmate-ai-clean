# Retrieval Augmentation (General Domain) – Sprint 1b

This guide describes **query expansion** and **configurable top_k** for the General Domain search service and RAG gateway. Both are **production-grade, end-to-end** (Rule 1).

---

## 1. What was implemented (Rule 2)

- **Previously missing:** No query expansion or “complex query” top_k existed. We implemented both from scratch.
- **Scope:** Python `search_service` and `rag_gateway`; TS KRE does not call this service today but can pass flags when/if integrated.

---

## 2. Query expansion

### Behavior

- When `expand_query=True` (search_service) or `expand_retrieval=True` (RAG gateway):
  - The service generates **2–4 query variants** from the user query (rule-based: e.g. “overview of X”, “what is X”, key-term focus).
  - For **each variant** it runs hybrid search (BM25 + vector + RRF) with a per-query limit.
  - Results are **merged and deduplicated** with RRF over the multiple lists; then **authority + freshness** are applied.
  - **Effective top_k** is at least 30 (or the requested `top_k`, whichever is larger).

### Configuration

| Env (search_service) | Default | Description |
|----------------------|--------|-------------|
| `SEARCH_EXPANSION_MAX_VARIANTS` | 4 | Max number of query variants (including original). |
| `SEARCH_EXPANSION_MIN_WORDS` | 3 | Min query length (words) before adding a “tail” variant. |

### API (search_service)

- **POST /api/v1/search**
  - Body: `query`, `top_k` (1–100), **`expand_query`** (boolean, default `false`).
  - When `expand_query=true`: expansion is used and effective `top_k` ≥ 30.

### API (RAG gateway)

- **POST /api/v1/search**
  - Body: `query`, `top_k`, `user_tier`, **`expand_retrieval`** (boolean, default `false`).
  - When `expand_retrieval=true`: gateway calls search_service with `expand_query=true` and `top_k=max(top_k, 30)`.
  - **Env:** `RAG_QUERY_EXPANSION_ENABLED=1` forces expansion for all requests (overrides payload when true).

---

## 3. Configurable top_k

- **search_service:** `top_k` is accepted in the request (1–100). With `expand_query=true`, effective `top_k` is `max(requested top_k, 30)`.
- **RAG gateway:** `top_k` is passed through; when expansion is used, it sends `top_k=max(top_k, 30)` to search_service.

---

## 4. Cache behavior

- **Exact-query cache** and **semantic cache** are used only when `expand_query=false`. When expansion is enabled, the request bypasses cache and always runs the expanded pipeline.

---

## 5. Tests

- `backend/tests/test_query_expansion.py` – expansion output and limits.
- `backend/tests/test_retrieval_rrf_multi.py` – RRF over multiple lists and dedup.
- `backend/tests/test_search_service_unit.py` – search endpoint with `expand_query=true` (mocked retrieval).

---

## 6. Optional: TS KRE / frontend

- If the frontend or TS KRE later calls the Python search_service (or RAG gateway), it can send **`expand_retrieval: true`** for long or complex queries (e.g. query length &gt; 10 words or a “Deeper search” toggle).
- No frontend change was required for Sprint 1b; the backend is ready for such integration.
