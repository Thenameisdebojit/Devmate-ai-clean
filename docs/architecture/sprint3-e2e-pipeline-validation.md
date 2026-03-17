# Sprint 3 – E2E Pipeline Validation (General Domain RAG)

**Scope:** Crawl → Process → Index pipeline. General domain only.

---

## Pipeline overview

1. **Crawler** (Scrapy) – Fetches URLs, extracts content with Trafilatura, pushes raw page JSON to Redis `kre-general:crawler:raw_pages`.
2. **Document processor** – Pops from `raw_pages`, chunks text, stores document metadata in PostgreSQL `documents`, pushes chunk JSON to Redis `kre-general:crawler:chunks`.
3. **Indexer** – Pops from `chunks`, indexes to Elasticsearch (`kre-general-documents`) and Weaviate (`GeneralDocument`).

---

## Prerequisites

- Docker Compose up: `make dev-up`
- PostgreSQL migrations: `make db-migrate`
- Redis, ES, Weaviate, MinIO healthy (see `docs/deployment/urls.md`)

---

## Manual E2E run (validation)

### Step 1: Run crawler (small batch)

```bash
cd backend
poetry install
cd services/crawler
poetry run scrapy crawl news -s CLOSESPIDER_PAGELIMIT=15 -s REDIS_URL=redis://localhost:6380/0
```

Check Redis: raw pages should be in `kre-general:crawler:raw_pages` (if RedisQueuePipeline is enabled and Redis is reachable).

Alternative (distributed runner with one seed):

```bash
cd backend/services/crawler
poetry run python run_distributed.py --seeds "https://news.ycombinator.com" --limit 15
```

### Step 2: Run document processor

```bash
cd backend
export PYTHONPATH="${PYTHONPATH}:$(pwd)/services"
export DATABASE_URL="postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev"
poetry run python run_document_processor.py --limit 50
```

Check: PostgreSQL `documents` table has new rows; Redis `kre-general:crawler:chunks` has chunk payloads.

### Step 3: Run indexer

```bash
cd backend
export PYTHONPATH="${PYTHONPATH}:$(pwd)/services"
export ELASTICSEARCH_URL="http://localhost:9201"
export WEAVIATE_URL="http://localhost:8081"
poetry run python -m services.indexer.indexer --limit 200
```

Check: Elasticsearch index `kre-general-documents` has documents; Weaviate class `GeneralDocument` has objects (if class exists).

### Step 4: Validate search (optional)

- Use existing KRE search UI (General domain) or call `GET /api/kre/search` with a query; results should include content from crawled pages if the indices are used.
- Or query ES directly: `curl -s "http://localhost:9201/kre-general-documents/_search?pretty" -H "Content-Type: application/json" -d '{"query":{"match_all":{}}}'`

---

## Success criteria

- [ ] Crawler runs without error and pushes at least one page to Redis (or exports to JSON).
- [ ] Document processor runs and inserts rows into `documents` and pushes chunks to Redis.
- [ ] Indexer runs and writes to ES (and Weaviate if class exists).
- [ ] No impact on other domains or existing KRE TypeScript crawler/API.

---

## Troubleshooting

- **Redis connection refused:** Ensure `make dev-up` and Redis is on port 6380; set `REDIS_URL=redis://localhost:6380/0`.
- **PostgreSQL error:** Run `make db-migrate`; ensure `DATABASE_URL` points to kre_general_dev on port 5433.
- **ES/Weaviate connection:** Ensure docker-compose services are healthy; see `docs/deployment/troubleshooting.md`.
- **Weaviate class missing:** Create `GeneralDocument` via Weaviate REST or use existing KRE setup; see `docs/architecture/weaviate-schema-general.md`.
