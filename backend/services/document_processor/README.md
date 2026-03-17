# General Domain RAG – Document Processor (Phase 1)

Consumes raw crawled pages from Redis (`kre-general:crawler:raw_pages`), chunks text, stores document metadata in PostgreSQL, and pushes chunks to Redis (`kre-general:crawler:chunks`) for the indexer.

## Run (from repo root)

Ensure Docker services are up (`make dev-up`) and migrations applied (`make db-migrate`). Crawler must have pushed items to `kre-general:crawler:raw_pages` (e.g. run Scrapy with RedisQueuePipeline).

```bash
cd backend
poetry install
export PYTHONPATH="${PYTHONPATH}:$(pwd)/services"
poetry run python -m services.document_processor.consumer --limit 100
```

Or from `backend/services/document_processor`:

```bash
cd backend/services/document_processor
poetry run python consumer.py --limit 100
```

(Poetry run from backend root so `services` is on path: run from backend with `PYTHONPATH=backend:backend/services` when in repo root.)

## Environment

- `REDIS_URL` – default `redis://localhost:6380/0`
- `CRAWL_QUEUE_KEY` – default `kre-general:crawler:raw_pages`
- `CHUNKS_QUEUE_KEY` – default `kre-general:crawler:chunks`
- `DATABASE_URL` – PostgreSQL connection string (default local kre_general_dev)

## Chunker

- Target chunk size ~800 chars, overlap ~200; splits at `\n\n`, `\n`, `. `, space.
