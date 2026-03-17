# Phase 2 Sprint 7 – Completion Analysis & What’s Next

**Scope:** General domain backend only. This doc summarizes Sprint 7 deliverables, confirms completion, and recommends the next focus.

---

## 1. Sprint 7 Intended Scope (General Domain Backend)

| Week | Deliverable | Status | Evidence |
|------|-------------|--------|----------|
| **17** | Citation verifier | ✅ Done | `backend/services/citation_verifier/` – claim extraction, snippet verification, `POST /api/v1/verify-citations` |
| **18** | Hallucination scoring | ✅ Done | `backend/services/hallucination_scoring/` – score from claims, `POST /api/v1/hallucination-score` |
| **19** | File upload & PDF pipeline stub | ✅ Done | `backend/services/upload_service/` – `POST /api/v1/upload/file` (202), MinIO store, Redis queue, PDF processor stub |
| **20** | Upload status API | ✅ Done | `GET /api/v1/upload/status/{doc_id}`, Redis-backed status (processing/completed/failed) |
| **21** | Real PDF extraction | ✅ Done | PyMuPDF in `pdf_processor.extract_text()`, replaces stub; uploaded PDFs contribute searchable text |

**Conclusion: Sprint 7 is complete.** All five weeks are implemented, tested, and documented.

---

## 2. What Exists Today (Backend General Domain)

- **Sprint 5 (Weeks 11–13):** Hybrid search (ES + Weaviate, RRF), authority/freshness, Redis cache → `search_service`
- **Sprint 6 (Weeks 14–15):** LLM client, model router, streaming → `model_router` + `llm_inference`
- **Sprint 7 (Weeks 17–21):** Citation verifier, hallucination scoring, upload + status + real PDF → `citation_verifier`, `hallucination_scoring`, `upload_service`

These are **standalone FastAPI services**. They are **not** yet:

- Wired into a single “RAG pipeline” (search → retrieve → generate → verify → score)
- Called by the Next.js app (KRE still does retrieval + LLM + citations in-process)
- Deployed together (e.g. one docker-compose or K8s set with all backend services)

The OpenAPI contract (`docs/api/general-domain-rag-api-v1.openapi.yaml`) describes the target API; the backend implements the pieces but not yet a unified gateway/orchestrator that matches that contract end-to-end.

---

## 3. What’s Next – Recommended Options

Based on Phase 1 spec, retrospective, and C4 target state, the next work can go in three directions (can be done in order or in parallel by team).

### Option A: Integration & Orchestration (Sprint 8 – Recommended First)

**Goal:** One backend entrypoint that implements the general-domain RAG flow using existing services.

- Add an **orchestrator** (e.g. `backend/services/rag_gateway/` or extend `search_service`) that:
  - Exposes `POST /api/v1/search` (and optionally `GET /api/v1/search/stream`) per OpenAPI
  - Calls **search_service** for retrieval (or in-process retrieval if same process)
  - Calls **model_router** for generation (and streaming)
  - Calls **citation_verifier** then **hallucination_scoring** on the response
  - Returns unified response (answer + sources + citation/hallucination metadata)
- Optionally: Next.js proxy from `/api/kre/*` or a new route to this backend base URL so the app can switch from in-process KRE to backend RAG.
- **Outcome:** Backend can serve full RAG queries without going through Next.js.

**Docs to create/update:** Orchestration flow, env vars for service URLs, optional ADR for “backend RAG gateway”.

---

### Option B: Production Readiness & Deployment

**Goal:** Run and operate all general-domain backend services together.

- **Docker / Compose:** Add (or extend) `docker-compose` so all backend services start with one command: search_service, model_router, citation_verifier, hallucination_scoring, upload_service, plus Redis, MinIO, ES, Weaviate, Postgres as already used.
- **Health & dependencies:** Ensure each service has `/health` and, if needed, a simple startup order or retries for dependencies (Redis, ES, Weaviate, MinIO).
- **Kong (Phase 2+):** When ready, add Kong in front of backend with rate limit and JWT (per ADR-008).
- **K8s:** Add or refine manifests for the backend services (reference: `docs/deployment/k8s-poc-example.yaml`, Phase 2 target in C4).
- **Monitoring:** Basic metrics/logging (e.g. request counts, latency) so you can track SLAs (e.g. retrieval &lt; 100 ms, search P95 &lt; 3 s, hallucination &lt; 20%).

**Outcome:** Clear path to run the full backend stack locally and in a hosted environment.

---

### Option C: Auth, GDPR & Upload Integration with Next.js

**Goal:** Align backend with contract and product behavior.

- **Auth:** Implement JWT validation in backend (or at Kong). OpenAPI already assumes `bearerAuth`; ensure tokens issued by the app are accepted by the backend.
- **GDPR:** Implement delete user data (Art. 17) and export (Art. 20) as per API contract (Phase 1 spec §10).
- **Upload:** Decide how the app should use the backend upload pipeline:
  - Either: Next.js `POST /api/rag/upload` (or similar) **proxies** to backend `POST /api/v1/upload/file` and uses `GET /api/v1/upload/status/{doc_id}` for status.
  - Or: Keep current app upload (e.g. `.devmate/rag/assets`) and add a separate “general-domain backend upload” path in the UI that talks to the FastAPI upload service.
- **History:** Implement `GET /api/v1/history` (and optionally `GET /api/v1/search/{query_id}`) from PostgreSQL/Redis if not already implemented in backend.

**Outcome:** Backend matches API contract and fits into the product’s auth and privacy story; upload flow is clear for general domain.

---

### Option D: Extend Upload Pipeline (Image / Audio)

**Goal:** Process image and audio uploads, not only PDF.

- **Week 19** already accepts `doc_type` image/audio and enqueues them; there is no consumer yet.
- Add consumers that: read from the same `kre-general:upload:queue`, detect `doc_type` image or audio, fetch from MinIO, extract text (or generate embeddings/captions), chunk or index, push to `kre-general:crawler:chunks` (or a dedicated path), and set upload status.
- **Outcome:** Upload API becomes a single entrypoint for PDF, image, and audio for the general domain.

---

## 4. Recommended Order

1. **Sprint 8 – Integration & Orchestration (Option A)**  
   Unblocks end-to-end backend RAG and makes it easy to switch the app to the backend later. Use existing services as-is.

2. **Production Readiness (Option B)**  
   Once the pipeline is wired, run it in one stack (Compose, then K8s/Kong as needed).

3. **Auth, GDPR, Upload/History (Option C)**  
   Align with the API contract and product (auth, GDPR, how upload and history are exposed).

4. **Image/Audio (Option D)**  
   When product needs non-PDF uploads, extend the upload pipeline as above.

---

## 5. Summary

- **Sprint 7 is complete:** Citation verifier, hallucination scoring, file upload (API + MinIO + queue), upload status API, and real PDF extraction are implemented and documented for the general domain.
- **Next:** Focus on **Sprint 8 – Integration & Orchestration** so the backend can serve full RAG (search → retrieve → generate → verify → score) behind one API, then production deployment, then auth/GDPR and upload/history alignment, then image/audio if needed.
