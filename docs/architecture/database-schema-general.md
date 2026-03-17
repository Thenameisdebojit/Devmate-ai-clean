# Database Schema – General Domain RAG

**Scope:** General domain only. Used by the backend (FastAPI) when implemented. Existing KRE may use MongoDB; this schema is for PostgreSQL metadata (ADR-010).

**Database:** `kre_general_dev` (local), or dedicated schema/DB in staging/prod.

---

## PostgreSQL Tables

### users

| Column | Type | Constraints |
|--------|------|-------------|
| user_id | UUID | PRIMARY KEY DEFAULT gen_random_uuid() |
| email | VARCHAR(255) | UNIQUE NOT NULL |
| password_hash | VARCHAR(255) | NOT NULL |
| subscription_tier | VARCHAR(20) | DEFAULT 'free' (free, pro, enterprise) |
| created_at | TIMESTAMP | DEFAULT NOW() |
| last_login | TIMESTAMP | |

- **Index:** `idx_users_email ON users(email)`

### query_logs

| Column | Type | Constraints |
|--------|------|-------------|
| query_id | UUID | PRIMARY KEY DEFAULT gen_random_uuid() |
| user_id | UUID | REFERENCES users(user_id) |
| query_text | TEXT | NOT NULL |
| response_text | TEXT | |
| model_used | VARCHAR(50) | |
| latency_ms | INTEGER | |
| num_citations | INTEGER | |
| hallucination_score | FLOAT | 0.0–1.0 (lower is better) |
| created_at | TIMESTAMP | DEFAULT NOW() |

- **Index:** `idx_query_logs_user_created ON query_logs(user_id, created_at DESC)`
- **Partitioning (production):** Monthly partitions on `created_at` (Phase 2+)

### citations

| Column | Type | Constraints |
|--------|------|-------------|
| citation_id | UUID | PRIMARY KEY DEFAULT gen_random_uuid() |
| query_id | UUID | REFERENCES query_logs(query_id) |
| source_url | TEXT | NOT NULL |
| snippet_text | TEXT | |
| confidence_score | FLOAT | 0.0–1.0 |
| verification_status | VARCHAR(20) | verified, flagged, pending |
| position_in_response | INTEGER | |

### documents

| Column | Type | Constraints |
|--------|------|-------------|
| doc_id | UUID | PRIMARY KEY DEFAULT gen_random_uuid() |
| url | TEXT | UNIQUE |
| title | TEXT | |
| content_hash | VARCHAR(64) | SHA-256 of content |
| last_crawled | TIMESTAMP | |
| domain | VARCHAR(255) | |
| authority_score | FLOAT | PageRank-like |
| freshness_score | FLOAT | Recency weighting |
| doc_type | VARCHAR(50) | web, pdf, academic, news |

- **Indexes:** `idx_documents_domain`, `idx_documents_crawled ON documents(last_crawled DESC)`

---

## Migration Files

- **backend/migrations/sql/001_initial_schema.sql** – Creates above tables and indexes.
- **backend/migrations/README.md** – How to run (psql or Alembic when added).

Alembic can be added in Phase 2 when the first service uses PostgreSQL; until then, apply SQL manually or via a one-off script.
