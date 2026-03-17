# Architecture Decision Records (ADR) – Index

**Scope:** General domain RAG and shared infrastructure. Other domains (web-dev, ml-ai, etc.) are out of scope unless noted.

| ADR | Title | Status |
|-----|--------|--------|
| [ADR-001](ADR-001-docker-compose-local-dev.md) | Docker Compose for Local Development Services | Accepted |
| [ADR-002](ADR-002-dual-index-search.md) | Dual-Index Search (Elasticsearch + Weaviate) | Accepted |
| [ADR-003](ADR-003-web-crawler-general-domain.md) | Web Crawler (General Domain) | Accepted |
| [ADR-004](ADR-004-domain-isolation-strategy.md) | Domain Isolation Strategy (General vs Others) | Accepted |
| [ADR-005](ADR-005-hybrid-search-implementation.md) | Hybrid Search Implementation | Accepted |
| [ADR-006](ADR-006-fastapi-for-backend-services.md) | FastAPI for General Domain Backend Services | Accepted |
| [ADR-007](ADR-007-monorepo-structure.md) | Monorepo Structure | Accepted |
| [ADR-008](ADR-008-kong-api-gateway.md) | Kong as API Gateway | Accepted |
| [ADR-009](ADR-009-message-queue-event-streaming.md) | Apache Kafka for Event Streaming | Accepted |
| [ADR-010](ADR-010-postgresql-metadata-store.md) | PostgreSQL as Metadata Store | Accepted |
| [ADR-011](ADR-011-redis-cache-and-rate-limiting.md) | Redis for Cache and Rate Limiting | Accepted |
| [ADR-012](ADR-012-s3-compatible-object-storage.md) | S3-Compatible Object Storage (MinIO/S3) | Accepted |

## Summary

- **Local dev:** Docker Compose (ADR-001), MinIO/S3 (ADR-012).
- **Search:** Dual-index ES + Weaviate (ADR-002, ADR-005), hybrid RRF.
- **Isolation:** General domain only for KRE/backend (ADR-004).
- **Backend:** FastAPI (ADR-006), monorepo (ADR-007), Kong gateway (ADR-008), Kafka for events (ADR-009).
- **Data:** PostgreSQL metadata (ADR-010), Redis cache/rate limit (ADR-011), S3/MinIO objects (ADR-012).

New ADRs: create `ADR-NNN-short-title.md` and add a row to this index.
