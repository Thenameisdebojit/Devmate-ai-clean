# Development Environment Setup – General Domain RAG

**Phase 1 – Foundation.** This guide is for the **general domain** RAG search engine only. Other domains and APIs are unchanged.

**First time here?** Use the **[First-Time Developer Guide](first-time-developer-guide.md)** for a step-by-step checklist. **Problems?** See **[Troubleshooting](troubleshooting.md)** and **[Service URLs](urls.md)**.

## One-command setup

- **Unix/macOS:** From repo root run:
  ```bash
  bash setup.sh
  ```
  This calls `scripts/dev-setup.sh`, which:
  - Starts Docker Compose and waits for all services to be healthy
  - Optionally runs general-domain PostgreSQL migrations if `psql` is available (see [troubleshooting](troubleshooting.md))

- **Windows (PowerShell):**
  ```powershell
  .\scripts\dev-setup.ps1
  ```

## What gets started

Docker Compose file: `docker-compose.dev.yml`. All services use the `kre-general-*` prefix so they do not conflict with existing local services.

| Service        | Port(s)     | Purpose                    |
|----------------|------------|----------------------------|
| PostgreSQL 16  | 5433       | Metadata (general domain)  |
| Redis 7.2      | 6380       | Cache, queues              |
| MongoDB 7      | 27018      | Existing DB consistency    |
| Elasticsearch 8| 9201       | BM25 search index          |
| Weaviate       | 8081       | Vector search              |
| Text2Vec       | 8082       | Embeddings for Weaviate    |
| MinIO          | 9001, 9002 | S3-compatible storage      |

## Makefile (from repo root)

Run `make help` for the full list. Key targets:

- **Dev:** `dev-up`, `dev-down`, `dev-reset`, `dev-logs`
- **DB:** `db-migrate` (run PostgreSQL migrations), `db-reset`, `db-seed`
- **Backend:** `backend-test`, `backend-lint`, `backend-format`, `backend-run` (PoC on port 8001)
- **App:** `test`, `lint`, `docker-build`

## Environment variables

Copy `.env.example` to `.env.local` and set at least:

- `KRE_ENABLED=true`
- `ELASTICSEARCH_URL=http://localhost:9201`
- `WEAVIATE_URL=http://localhost:8081`

See repo root and `docs/` for full list. Do not commit `.env.local`.

## Backend (Python)

For the `backend/` directory (Phase 1 skeleton):

```bash
cd backend
poetry install
poetry run pytest tests/
poetry run black --check .
```

CI runs these when `backend/` changes (see `.github/workflows/backend-ci.yml`).

## Troubleshooting

- **Ports in use:** Ensure nothing else uses 5433, 6380, 9201, 8081, 9001, 9002.
- **Docker not running:** Start Docker Desktop and run `bash setup.sh` again.
- **Weaviate/ES slow to start:** Scripts wait up to 60s; if it still fails, run `make dev-logs` and check for errors.
- **Other domains:** Do not point existing app config at these ports unless you intend to use the general-domain stack only for that run.

## URLs after setup

- MinIO Console: http://localhost:9002 (user: `kre_dev`, password: `kre_dev_password`)
- Elasticsearch: http://localhost:9201
- Weaviate: http://localhost:8081
- Next.js app: `npm run dev` (see package.json; default port 5000)
