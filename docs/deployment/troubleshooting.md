# Troubleshooting – General Domain RAG Development

**Scope:** Local development (Docker Compose, backend, Next.js). General domain only.

---

## Docker and Compose

### Docker is not running
- **Symptom:** `Cannot connect to the Docker daemon` or script exits with "Docker is not running."
- **Fix:** Start Docker Desktop (or your Docker daemon). On Windows, ensure WSL2 backend is running if applicable.

### Port already in use
- **Symptom:** `Bind for 0.0.0.0:5433 failed: port is already allocated` (or 6380, 9201, 8081, 9001, 9002).
- **Fix:** Stop the process using that port, or change the host port in `docker-compose.dev.yml` (e.g. `"5434:5432"`). Default ports are chosen to avoid conflict with existing PostgreSQL/Redis; ensure no other stack uses 5433, 6380, 9201, 8081, 9001, 9002.

### Compose command not found
- **Symptom:** `docker-compose: command not found` or similar.
- **Fix:** Use Docker Compose v2: `docker compose` (space, not hyphen). The setup scripts try both; if neither works, install Docker Compose / Docker Desktop.

### Services never become healthy
- **Symptom:** Setup script times out on PostgreSQL, Redis, Elasticsearch, Weaviate, or MinIO.
- **Fix:**
  1. Run `make dev-logs` (or `docker compose -f docker-compose.dev.yml logs -f`) and check the failing service for errors.
  2. Elasticsearch and Weaviate can take 30–60s on first start; ensure enough memory (e.g. 4GB+ for Docker).
  3. On Windows, ensure WSL2 has enough memory in `.wslconfig` if using WSL2 backend.
  4. Restart: `make dev-reset` (warning: deletes volumes).

---

## Database (PostgreSQL)

### Cannot connect to PostgreSQL
- **Symptom:** App or backend reports "connection refused" to `localhost:5433`.
- **Fix:** Confirm Postgres is up: `docker exec kre-general-postgres pg_isready -U kre_dev`. If not, check logs: `docker compose -f docker-compose.dev.yml logs kre-general-postgres`. Run migrations if needed: see `backend/migrations/README.md` (e.g. `psql -h localhost -p 5433 -U kre_dev -d kre_general_dev -f backend/migrations/sql/001_initial_schema.sql`).

### Migrations not applied
- **Symptom:** Tables (users, query_logs, etc.) missing.
- **Fix:** Apply manually: from repo root,  
  `psql -h localhost -p 5433 -U kre_dev -d kre_general_dev -f backend/migrations/sql/001_initial_schema.sql`  
  (or use your DB client). See `docs/architecture/database-schema-general.md`.

---

## Backend (Python)

### Poetry not found
- **Symptom:** `poetry: command not found`.
- **Fix:** Install Poetry: https://python-poetry.org/docs/#installation. Or use `pip install poetry` in a dedicated env.

### Pytest / imports fail in backend
- **Symptom:** `ModuleNotFoundError` when running `pytest` or `uvicorn poc_app:app`.
- **Fix:** Run from repo root with backend as cwd: `cd backend && poetry install && poetry run pytest tests/`. Ensure you are in `backend/` when running uvicorn so `poc_app` is found.

### Black or Ruff fail in CI
- **Symptom:** Backend CI fails on format or lint.
- **Fix:** Locally run `cd backend && poetry run black . && poetry run isort . && poetry run ruff check .` and fix reported issues.

---

## Next.js and KRE

### KRE / search returns "AI model not configured"
- **Symptom:** User sees error about LLM not configured (OPENAI_API_KEY, etc.).
- **Fix:** Set at least one LLM provider in `.env.local` (e.g. `OPENAI_API_KEY=sk-...`). See `docs/general-domain-llm-setup.md` or project env docs. Do not commit keys.

### ELASTICSEARCH_URL / WEAVIATE_URL not set
- **Symptom:** KRE fails with connection errors to ES or Weaviate.
- **Fix:** In `.env.local` set `ELASTICSEARCH_URL=http://localhost:9201` and `WEAVIATE_URL=http://localhost:8081` (or your compose URLs). Restart Next.js after changing env.

---

## CI/CD

### Backend CI fails on dependency install
- **Symptom:** Poetry install or pytest fails in GitHub Actions.
- **Fix:** Ensure `backend/pyproject.toml` and `poetry.lock` (if committed) are valid. Run `cd backend && poetry lock --no-update` and commit if lock is intended. Check workflow uses Python 3.11.

### KRE CI fails on unrelated changes
- **Symptom:** KRE CI runs when only docs or backend changed.
- **Fix:** KRE CI is path-filtered (`lib/kre/**`, `app/api/kre/**`, etc.). Ensure changes under those paths don’t break tests; other paths shouldn’t trigger KRE CI.

---

## General

### "Other domain" or wrong API
- **Symptom:** Accidentally calling wrong domain or legacy RAG.
- **Fix:** General domain uses `/api/kre/*` and `kre-general-*` services. See `docs/architecture/adr/ADR-004-domain-isolation-strategy.md`. Don’t point general-domain env at other domains’ ports or APIs.

### Need a clean slate
- **Fix:** `make dev-reset` (removes volumes; re-run migrations and seed if needed). For code: `make clean` removes `.next` and node cache; re-run `npm install` if needed.
