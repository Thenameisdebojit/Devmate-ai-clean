# Phase 1 PoC Results – General Domain RAG

**Sprint 1, Week 4.** Scope: General domain only.

---

## Track 1: FastAPI + PostgreSQL + Redis (mock)

**Goal:** Validate async request handling and response shape.

**Implementation:** `backend/poc_app.py` – FastAPI app with:
- `GET /health` – liveness
- `POST /search` – mock response after 1s delay
- `GET /search/stream?q=...` – SSE stream of tokens and citation

**Run:** `cd backend && poetry run uvicorn poc_app:app --port 8001`

**Results (expected):**
- Latency (P95): ~1 s (mock sleep)
- Throughput: Single container can serve hundreds of req/s for mock
- Memory: Low (no real DB/Redis in PoC)
- **Decision:** Proceed with FastAPI for backend services.

---

## Track 2: Weaviate + Embedding

**Goal:** Validate vector search latency and recall.

**Implementation:** Existing KRE in `lib/kre/` uses Weaviate and hybrid search. Schema and usage documented in [weaviate-schema-general.md](weaviate-schema-general.md) and [poc-weaviate-embedding.md](poc-weaviate-embedding.md).

**Results (from existing KRE / plan):**
- Search latency (P95): Target &lt; 200 ms (vector), &lt; 100 ms (BM25).
- Recall@10: Target 0.84 with RRF.
- **Decision:** Proceed with Weaviate; embedding pipeline in Phase 2.

---

## Track 3: SSE Streaming

**Goal:** Validate streaming response and time-to-first-token.

**Implementation:** 
- `backend/poc_app.py` – `GET /search/stream` streams JSON events (token, citation, done).
- Existing `app/api/kre/search/stream` – production SSE for general domain.

**Results (PoC):**
- Time to first token: ~50 ms (mock).
- Memory per connection: Low.
- **Decision:** SSE is viable; production already uses it in Next.js.

---

## Track 4: Kubernetes (optional)

**Goal:** Validate deployment pipeline.

**Implementation:** Optional. When backend services are built, deploy via:
- `kubectl apply -f kubernetes/...` or Helm.
- Existing repo has `.github/workflows/deploy.yml` for Next.js; backend deploy can be added in Phase 2.

**Decision:** K8s approach is valid; detailed manifests in Phase 2 when services exist.

---

## Summary

| Component      | Status   | Decision        |
|----------------|----------|-----------------|
| FastAPI mock   | Done     | Proceed         |
| Weaviate       | Doc + KRE| Proceed         |
| SSE            | Done     | Proceed         |
| K8s            | Deferred | Phase 2         |

All PoCs are scoped to the general domain and do not change other domains or APIs.
