# ADR-010: PostgreSQL as Metadata Store (General Domain)

## Status
Accepted

## Context
The general-domain RAG system needs a relational store for:
- User accounts and subscription tier (when we add auth to backend)
- Query logs (query_id, user_id, query_text, response, model_used, latency, hallucination_score, citations)
- Citation tracking (citation_id, query_id, source_url, snippet, confidence, verification_status)
- Document metadata (doc_id, url, title, content_hash, last_crawled, domain, authority_score, doc_type)

Existing KRE and other domains may use MongoDB or other stores; this decision applies to the **new general-domain backend** and its schema (Phase 1 plan).

## Decision
We will use **PostgreSQL 16** as the primary metadata store for the general-domain RAG backend:
- **Tables**: users, query_logs, citations, documents (see Phase 1 schema)
- **Deployment**: Already in docker-compose as `kre-general-postgres` (port 5433); RDS in AWS for staging/prod
- **Migrations**: Alembic (or equivalent) in `backend/` for versioned schema changes
- **Isolation**: Database `kre_general_dev` / schema dedicated to general domain; no shared tables with other domains

## Consequences

### Positive
- **ACID and relational model**: Fits query_logs, citations, and document metadata
- **JSONB**: Can store flexible payloads where needed (e.g. response metadata)
- **Partitioning**: query_logs can be partitioned by month for scale
- **Ecosystem**: Alembic, SQLAlchemy, pgvector (if we add vector in PG later) well supported

### Negative
- **Two databases**: Next.js/KRE may still use MongoDB for some data; we avoid mixing general-domain backend metadata with that
- **Operational**: Another DB to backup, patch, and monitor

### Neutral
- **Read replicas**: Can add for analytics and reporting without impacting write path

## Alternatives Considered

1. **MongoDB for everything**: Rejected – query_logs and citations are relational; PostgreSQL is a better fit for analytics and reporting.
2. **DuckDB/ClickHouse only**: Rejected for primary metadata – we need OLTP and indexing; ClickHouse is for analytics (Phase 1 plan mentions it for query metrics).
3. **Reuse existing Postgres**: If the project already has a shared Postgres, we use a dedicated schema or database name (e.g. `kre_general`) to isolate general domain.

## Implementation Notes
- Schema and migrations will be added in Sprint 1 (TASK 1.4.1)
- Connection string from env (e.g. DATABASE_URL or KRE_GENERAL_POSTGRES_URL); not hardcoded
- See ADR-004: domain isolation applies to data; general domain tables must not be used for other domains
