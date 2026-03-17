## General Domain Hybrid Search – Phase 2, Sprint 5 (Week 11)

**Scope:** General domain only. This document describes the initial hybrid retrieval implementation (BM25 + vector + RRF) for the General Domain RAG backend.

### Overview

- **Objective:** Move from a mock search API to a real retrieval engine that:
  - Queries the existing `kre-general-documents` Elasticsearch index (BM25)
  - Queries the `GeneralDocument` class in Weaviate (vector search)
  - Fuses results using Reciprocal Rank Fusion (RRF)
- **Service:** `backend/services/search_service`
  - `app.py` – FastAPI app exposing `POST /api/v1/search` (retrieval-only MVP)
  - `retrieval.py` – Elasticsearch + Weaviate clients and RRF fusion logic

### Data Sources

- **Elasticsearch**
  - URL: `ELASTICSEARCH_URL` (default `http://localhost:9201`)
  - Index: `ELASTICSEARCH_INDEX` (default `kre-general-documents`)
  - Documents are written by the Phase 1 indexer (`backend/services/indexer/indexer.py`)
  - Domain isolation enforced by `domain: "general"` term filter

- **Weaviate**
  - URL: `WEAVIATE_URL` (default `http://localhost:8081`)
  - Class: `WEAVIATE_CLASS` (default `GeneralDocument`)
  - Objects created by the Phase 1 indexer using REST

### Retrieval Flow (Week 11 MVP)

1. **Client → FastAPI**
   - Endpoint: `POST /api/v1/search`
   - Request body:
     - `query` (string, required)
     - `top_k` (int, default 20)
     - `focus_mode` (string, optional, currently ignored)

2. **BM25 search (Elasticsearch)**
   - `bm25_search(query, limit=top_k)`
   - Uses a `multi_match` query on `title^2` and `content` with fuzziness `AUTO`
   - Filters on `domain: "general"`

3. **Vector search (Weaviate)**
   - `vector_search(query, limit=top_k)`
   - Uses Weaviate GraphQL `nearText` against the `GeneralDocument` class

4. **Reciprocal Rank Fusion (RRF)**
   - `rrf_fusion(bm25_results, vector_results, k_rrf=60, top_k=top_k)`
   - RRF score per document:
     \[
       \text{RRF}(d) = \sum_i \frac{1}{k_\text{rrf} + \text{rank}_i}
     \]
   - Higher scores indicate documents that rank well across both BM25 and vector search.

5. **Response**
   - Returns a retrieval-only payload:
     - `query_id` (UUID)
     - `query` (original query string)
     - `hits` – array of:
       - `id`, `url`, `title`, `snippet`
       - `source` ("bm25", "vector", or "hybrid")
       - `score_bm25`, `score_vector`, `fused_score`

### Next Steps (Future Weeks)

- Week 12:
  - Add authority scores (PageRank/domain authority) and freshness decay into final ranking.
- Week 13:
  - Add query/result caching and performance benchmarks.
- Sprint 6:
  - Connect this retrieval service to the LLM generation stack and SSE streaming pipeline.

