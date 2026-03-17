# Phase 1 – Final Architecture Specification (General Domain RAG)

**Status:** Frozen at Sprint 1 completion. Changes require team review and ADR.  
**Scope:** General domain only. Other domains (web-dev, ml-ai, etc.) and their APIs are unchanged.

---

## 1. Strategic goals (Phase 1)

1. Establish organizational foundation (team, governance) – *excluded from technical deliverable*
2. Finalize technical architecture (technology selection, API contracts)
3. Set up development infrastructure (CI/CD, version control, monitoring baseline)
4. Create detailed specifications for Phase 2 (retrieval engine)
5. Achieve 90% technical readiness for core development

---

## 2. System components (target state)

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Frontend** | Next.js 14 (App Router), React 18 | Pages and `/api/kre/*` for general domain |
| **API Gateway** | Kong (Phase 2+) | Rate limit, JWT, routing for backend services |
| **Search Service** | FastAPI (Phase 2+) | Query handling, aggregation, orchestration |
| **Retrieval Service** | FastAPI (Phase 2+) | BM25 + vector search, RRF fusion |
| **LLM Inference** | FastAPI / vLLM (Phase 2+) | Model routing, streaming |
| **Citation Verifier** | FastAPI (Phase 2+) | Claim verification, confidence |
| **Metadata store** | PostgreSQL 16 | users, query_logs, citations, documents |
| **Cache / rate limit** | Redis 7.2 | Sessions, rate limit, query cache |
| **Vector store** | Weaviate | Document embeddings (general domain) |
| **Keyword index** | Elasticsearch 8 | BM25 (general domain) |
| **Object storage** | MinIO / S3 | Raw crawl, uploads |
| **Event streaming** | Kafka (Phase 2+) | documents.raw → processed → indexed |

---

## 3. Technology stack (locked)

- **Backend framework:** FastAPI (ADR-006)
- **Monorepo:** Single repo; path-based CI (ADR-007)
- **API Gateway:** Kong (ADR-008)
- **Message queue:** Apache Kafka for pipeline (ADR-009)
- **OLTP DB:** PostgreSQL (ADR-010)
- **Cache:** Redis (ADR-011)
- **Object storage:** S3-compatible, MinIO locally (ADR-012)
- **Vector DB:** Weaviate (ADR-002)
- **Search index:** Elasticsearch (ADR-002, ADR-005)
- **Local dev:** Docker Compose (`docker-compose.dev.yml`), Makefile, setup.sh (ADR-001)

---

## 4. Data model (frozen)

- **PostgreSQL:** users, query_logs, citations, documents – see [database-schema-general.md](database-schema-general.md) and `backend/migrations/sql/001_initial_schema.sql`.
- **Weaviate:** GeneralDocument (or Document) – see [weaviate-schema-general.md](weaviate-schema-general.md).
- **Redis:** Session (HASH), rate limit (SORTED SET), query cache (STRING) – see [redis-structures-general.md](redis-structures-general.md).

---

## 5. API contracts (frozen)

- **General Domain RAG API v1:** [docs/api/general-domain-rag-api-v1.openapi.yaml](../api/general-domain-rag-api-v1.openapi.yaml)  
  - Endpoints: POST /api/v1/search, GET /api/v1/search/stream, GET /api/v1/search/{query_id}, POST /api/v1/upload/file, GET /api/v1/history, auth (login, refresh), user (profile, delete data, export), GET /health.
- **Existing KRE API:** [docs/api/kre-search-api.openapi.yaml](../api/kre-search-api.openapi.yaml) – unchanged; remains the current implementation for general domain until backend services are deployed.

**Versioning:** v1 supported for 12 months after v2 release; no breaking changes without deprecation.

---

## 6. Architecture diagrams

- **C4 (Context, Container, Component), data flows, deployment:** [c4-general-domain-rag.md](c4-general-domain-rag.md)
- **KRE-focused (current):** [kre-general-domain.md](kre-general-domain.md)

---

## 7. Deployment strategy

- **Local:** Docker Compose; `make dev-up` / `bash setup.sh`.
- **Staging / Production:** EKS (or equivalent); Kong in front of backend services; Next.js continues to serve frontend and `/api/kre/*` until migration. See [aws-architecture.md](../deployment/aws-architecture.md) and deployment diagram in C4 doc.
- **CI/CD:** GitHub Actions – `kre-ci.yml` (KRE paths), `backend-ci.yml` (backend/), `deploy.yml` (existing). No change to other domains’ pipelines.

---

## 8. SLAs & performance targets (reference)

| Metric | Target |
|--------|--------|
| Search P95 latency | &lt; 3 s |
| Retrieval (BM25) P95 | &lt; 100 ms |
| Retrieval (vector) P95 | &lt; 200 ms |
| Hallucination rate | &lt; 20% |
| Uptime (production) | 99.9% |

---

## 9. Proof of concepts (completed)

- **FastAPI + mock search + SSE:** `backend/poc_app.py`; run with `uvicorn poc_app:app --port 8001`. See [poc-results-phase1.md](poc-results-phase1.md).
- **Weaviate + embedding:** Documented; existing KRE uses Weaviate. See [poc-weaviate-embedding.md](poc-weaviate-embedding.md).
- **SSE streaming:** Validated in PoC and in production `/api/kre/search/stream`.
- **K8s:** Example manifest in [k8s-poc-example.yaml](../deployment/k8s-poc-example.yaml); full deployment in Phase 2.

---

## 10. Security and compliance (baseline)

- **Authentication:** JWT (Bearer); Kong or service-level validation (Phase 2).
- **Rate limiting:** Per user/tier; Redis sliding window; Kong or application (ADR-011).
- **Secrets:** Env / Parameter Store / Secrets Manager; no keys in repo.
- **GDPR:** Delete user data (Art. 17) and export (Art. 20) in API contract; implementation in Phase 2.

---

## 11. Sign-off (template)

- [ ] Project Manager: Phase 1 complete
- [ ] Product Owner: Feature specs approved
- [ ] Tech Architect: Architecture locked
- [ ] All technical leads: Ready for Phase 2

---

*This document is the single source of truth for Phase 1 architecture. All ADRs and linked docs are part of this specification.*
