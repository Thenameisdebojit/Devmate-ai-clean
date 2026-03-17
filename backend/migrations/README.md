# General Domain RAG – Database Migrations

**Scope:** General domain PostgreSQL schema only. Do not modify other databases or domains.

## Applying migrations

### Option 1: Run SQL manually

```bash
# From repo root, with kre-general-postgres running (make dev-up)
psql -h localhost -p 5433 -U kre_dev -d kre_general_dev -f backend/migrations/sql/001_initial_schema.sql
```

### Option 2: Alembic (Phase 2+)

When the backend uses SQLAlchemy/Alembic:

```bash
cd backend
poetry run alembic upgrade head
```

Migration files are in `backend/migrations/sql/` as reference; Alembic versions can wrap these.

## Order

1. `001_initial_schema.sql` – users, query_logs, citations, documents

## Rollback

No automated down migration yet. To reset local data:

```bash
make db-reset   # Drops volumes and restarts compose; re-run 001 after
```
