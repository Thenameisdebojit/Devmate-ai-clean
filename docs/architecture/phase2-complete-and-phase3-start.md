# Phase 2 Complete – When to Start Phase 3

**Status:** Phase 2 (general-domain backend) technical deliverables are **complete**. This doc summarizes what was completed and when to start Phase 3.

---

## 1. Phase 2 Completion Summary

### 1.1 All Sprints Delivered

| Sprint | Scope | Status |
|--------|--------|--------|
| **Sprint 5** (Weeks 11–13) | Hybrid search (ES + Weaviate, RRF), authority/freshness, Redis cache | ✅ `search_service` |
| **Sprint 6** (Weeks 14–15) | LLM client, model router, non-streaming + streaming generate | ✅ `model_router`, `llm_inference` |
| **Sprint 7** (Weeks 17–21) | Citation verifier, hallucination scoring, upload + status + real PDF | ✅ `citation_verifier`, `hallucination_scoring`, `upload_service` |
| **Sprint 8** | RAG gateway, Docker Compose, auth/GDPR/history stubs, **search/stream**, **history**, **search/{id}** | ✅ `rag_gateway`, `docker-compose.rag.yml` |

### 1.2 OpenAPI Contract – Backend Coverage (Complete)

| Endpoint | Backend | Notes |
|----------|---------|------|
| POST /api/v1/search | ✅ rag_gateway | Full pipeline: retrieve → generate → verify → score |
| GET /api/v1/search/stream | ✅ rag_gateway | Retrieve → stream generate (SSE) |
| GET /api/v1/search/{query_id} | ✅ rag_gateway | Stub: 404 until query_log storage |
| GET /api/v1/history | ✅ rag_gateway | Stub: empty list until query_log storage |
| POST /api/v1/upload/file | ✅ upload_service | 202 + doc_id |
| GET /api/v1/upload/status/{doc_id} | ✅ upload_service | processing / completed / failed |
| DELETE /api/v1/user/data | ✅ rag_gateway | Stub: 501 |
| GET /api/v1/user/export | ✅ rag_gateway | Stub: 501 |
| GET /health | ✅ All services | |

### 1.3 Auth (Phase 2)

- **Optional Bearer:** Gateway accepts `Authorization: Bearer <token>`; no JWT validation (Phase 3 or Kong).
- **Require auth:** Set `RAG_GATEWAY_REQUIRE_AUTH=1` to return 401 when Bearer is missing on protected routes.

### 1.4 Production Run

- **Infra:** `docker-compose.dev.yml` (Postgres, Redis, ES, Weaviate, MinIO, etc.).
- **Backend:** `docker-compose.rag.yml` (rag-search, rag-model-router, rag-citation-verifier, rag-hallucination-scoring, rag-upload, rag-gateway).
- **Single entrypoint:** `http://localhost:8010` (rag-gateway) for POST /search, GET /search/stream, GET /history, GET /search/{id}, user stubs.

---

## 2. Phase 2 Declared Complete

**Date:** When this doc was added.  
**Criteria met:**

- All Phase 2 backend services implemented and wired (retrieval, LLM, citation, hallucination, upload, gateway).
- OpenAPI General Domain RAG API v1 fully covered by backend (implemented or stubbed).
- Single RAG entrypoint (gateway) with non-streaming and streaming search.
- Docker Compose to run full stack.
- Auth-aware gateway (optional Bearer; optional 401 when required).
- GDPR and history stubbed for contract compliance.

**Out of scope for Phase 2 (by design):**

- Kong, Kafka, K8s manifests, monitoring (Phase 2+ or Phase 3).
- Full JWT validation and full GDPR implementation (Phase 3 or product layer).
- Next.js switching to backend RAG (integration/product decision; can be Phase 3).

---

## 3. When to Start Phase 3

**Phase 3 should start when:**

1. **Product/backlog says so** – Backlog prioritizes Phase 3 themes (e.g. production hardening, auth, GDPR, Next.js integration).
2. **Stakeholders accept Phase 2** – Sign-off that the general-domain backend meets the agreed scope and is ready for the next phase.
3. **You are ready to work on Phase 3 themes** – Team capacity and focus allow for the next set of deliverables.

**Suggested Phase 3 themes (from Phase 1 retrospective and docs):**

- **Production hardening:** Kong (rate limit, JWT), K8s manifests, monitoring, SLAs (e.g. retrieval &lt; 100 ms, search P95 &lt; 3 s).
- **Auth & GDPR:** Real JWT validation in backend or at Kong; implement delete/export (e.g. against Postgres/Redis or delegate to Next.js).
- **Next.js integration:** Proxy `/api/kre/search` (and stream) to rag-gateway; optionally migrate general-domain traffic from in-process KRE to backend.
- **History & query storage:** Persist query_id and results (e.g. Postgres/Redis), implement GET /history and GET /search/{query_id} with real data.
- **Advanced RAG (optional):** Multi-hop, graph RAG, self-consistency (from Phase 1 retrospective).

**Phase 3 does not start automatically.** It starts when the product/team decides to begin the above (or other) work and treats Phase 2 as complete.

---

## 4. Checklist – Phase 2 Complete

- [x] Retrieval service (search_service)
- [x] LLM inference + model router
- [x] Citation verifier + hallucination scoring
- [x] Upload service + status + real PDF extraction
- [x] RAG gateway (POST /search, GET /search/stream, GET /history, GET /search/{id}, user stubs)
- [x] Optional Bearer auth (401 when REQUIRE_AUTH=1)
- [x] Docker Compose for backend + infra
- [x] OpenAPI contract fully covered (implemented or stubbed)
- [x] Documentation (architecture, Sprint 8, completion analysis, this doc)

**Phase 2 is complete. Start Phase 3 when the product/team prioritizes it and accepts Phase 2.**
