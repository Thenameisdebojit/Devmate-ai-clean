# Phase 2 Sprint 8 – Integration & Orchestration

**Scope:** General domain backend only. One RAG pipeline entrypoint, then production deployment and auth/upload alignment.

---

## 8.1 Goals

1. **RAG Gateway:** Single backend service that orchestrates retrieval → generation → citation verification → hallucination scoring and exposes `POST /api/v1/search` per OpenAPI.
2. **Production readiness:** Docker Compose (or equivalent) to run all backend services with one command.
3. **Auth / GDPR / upload alignment:** JWT validation placeholder, GDPR endpoints stubbed or implemented, and upload/history alignment with Next.js (documented or implemented).

---

## 8.2 RAG Gateway Design

### Service: `backend/services/rag_gateway/`

- **Entrypoint:** `POST /api/v1/search` (and optionally `GET /health`).
- **Flow:**
  1. **Retrieval:** HTTP POST to `SEARCH_SERVICE_URL/api/v1/search` with `{ "query": q, "top_k": 20 }` → get `hits[]` (id, url, title, snippet, ...).
  2. **Generation:** Build context string from hits (e.g. `[1] title: snippet\n[2] ...`). HTTP POST to `MODEL_ROUTER_URL/api/v1/generate` with `{ "query": "Context:\n" + context + "\n\nQuestion: " + query, "sources": hits }` (model_router may ignore sources; context is in query). Response: `output` (markdown with [1], [2] citations).
  3. **Verification:** HTTP POST to `CITATION_VERIFIER_URL/api/v1/verify-citations` with `{ "response_text": output, "sources": [ { "id": 1, "title": ..., "url": ..., "snippet": ... }, ... ] }` → get `claims[]`.
  4. **Scoring:** HTTP POST to `HALLUCINATION_SCORING_URL/api/v1/hallucination-score` with `{ "claims": claims }` → get `hallucination_score`, etc.
  5. **Response:** Return OpenAPI `SearchResponse`: `query_id`, `response`, `citations[]`, `hallucination_score`, `latency_ms`, `model_used`, `cache_hit`.

### Environment variables (RAG Gateway)

| Variable | Default | Description |
|----------|---------|-------------|
| `SEARCH_SERVICE_URL` | `http://localhost:8001` | Base URL of search_service |
| `MODEL_ROUTER_URL` | `http://localhost:8002` | Base URL of model_router |
| `CITATION_VERIFIER_URL` | `http://localhost:8003` | Base URL of citation_verifier |
| `HALLUCINATION_SCORING_URL` | `http://localhost:8004` | Base URL of hallucination_scoring |
| `RAG_GATEWAY_TIMEOUT_SEARCH` | 15 | Timeout (seconds) for retrieval |
| `RAG_GATEWAY_TIMEOUT_GENERATE` | 60 | Timeout (seconds) for LLM generation |
| `RAG_GATEWAY_TIMEOUT_VERIFY` | 10 | Timeout (seconds) for verify + score |

### Error handling

- If retrieval fails → 502 with detail.
- If generation fails → 502.
- If verification/scoring fails → optionally still return response with `hallucination_score: null` or 502.
- Timeouts: use sensible timeouts (e.g. 30s for generate, 10s for others).

---

## 8.3 Production Readiness (Docker Compose)

- **Files:** `docker-compose.dev.yml` (infra) + `docker-compose.rag.yml` (backend services).
- **Run full stack:** Start infra first, then backend:
  ```bash
  docker-compose -f docker-compose.dev.yml up -d
  docker-compose -f docker-compose.rag.yml up -d
  ```
  Or build and run in one go (merged compose):
  ```bash
  docker-compose -f docker-compose.dev.yml -f docker-compose.rag.yml up -d --build
  ```
- **Backend image:** Built from repo root: `docker build -f backend/Dockerfile .` (tag: devmate-rag-backend).
- **Services and ports:**
  - rag-search (8001), rag-model-router (8002), rag-citation-verifier (8003), rag-hallucination-scoring (8004), rag-upload (8005), **rag-gateway (8010)**.
- **Single entrypoint:** Use **rag-gateway** at `http://localhost:8010` for full RAG (POST /api/v1/search). Upload is at rag-upload (8005); Next.js can proxy to it for POST /api/v1/upload/file and GET /api/v1/upload/status/{doc_id}.
- **Health:** Each service exposes `/health`.

---

## 8.4 Auth / GDPR / Upload Alignment

- **Auth:** Sprint 8 does not validate JWT; gateway accepts requests without auth. Add `Authorization: Bearer <token>` support and validation (or Kong) in a later sprint.
- **GDPR:** Gateway exposes **stubs** for OpenAPI compliance:
  - `DELETE /api/v1/user/data` → 501 "Not implemented; use Next.js auth layer."
  - `GET /api/v1/user/export` → 501 same.
- **Upload:** Next.js can proxy general-domain uploads to the backend:
  - `POST {UPLOAD_SERVICE_URL}/api/v1/upload/file` (e.g. `http://localhost:8005` or `http://rag-upload:8005` in Docker).
  - `GET {UPLOAD_SERVICE_URL}/api/v1/upload/status/{doc_id}` for status polling.
- **History:** `GET /api/v1/history` and `GET /api/v1/search/{query_id}` are not implemented in the gateway yet; add when query_log storage is available in backend.

---

## 8.5 Implementation Order

1. RAG gateway (retrieve → generate → verify → score → response).
2. Add httpx to backend main dependencies (for gateway).
3. Docker Compose for all backend services.
4. Documentation (this doc + env vars + runbook).
5. Auth placeholder / GDPR stubs / upload proxy doc.
