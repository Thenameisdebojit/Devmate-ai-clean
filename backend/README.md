# General Domain RAG – Backend

**Phase 1 – Foundation.** This directory holds backend services for the **general domain** RAG search engine only. Other domains (web-dev, ml-ai, etc.) are served by the Next.js app and `lib/kre`; do not change those.

## Structure (Phase 1 skeleton)

```
backend/
├── services/           # Microservices (to be implemented in Phase 2+)
│   ├── api-gateway/
│   ├── search-service/
│   ├── retrieval-service/
│   ├── llm-inference/
│   └── citation-verifier/
├── shared/             # Shared schemas, exceptions, utils
├── tests/
├── pyproject.toml
└── README.md
```

## Local development

- **Stack:** Use the repo root Docker Compose for Postgres, Redis, Weaviate, Elasticsearch, MinIO (see root `docker-compose.dev.yml`).
- **Python:** `poetry install` in `backend/` to create venv and install deps.
- **CI:** See `.github/workflows/backend-ci.yml` (runs lint and tests when `backend/` changes).

## Boundaries

- All services here are for **general domain** only.
- Do not call or modify `app/api/*` or `lib/kre/*` from this backend; the Next.js app remains the frontend and may proxy to these services later.
