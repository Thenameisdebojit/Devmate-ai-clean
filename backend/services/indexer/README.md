# General Domain RAG – Indexer (Phase 1)

Consumes chunk payloads from Redis (`kre-general:crawler:chunks`), indexes to **Elasticsearch** (`kre-general-documents`) and **Weaviate** (`GeneralDocument`). General domain only.

## Prerequisites

- Crawler has run and pushed to `kre-general:crawler:raw_pages`
- Document processor has run and pushed to `kre-general:crawler:chunks`
- ES and Weaviate are up (`make dev-up`). Weaviate class `GeneralDocument` must exist (create via Weaviate API or use existing KRE setup).

## Run (from backend root)

```bash
cd backend
poetry install
export PYTHONPATH="${PYTHONPATH}:$(pwd)/services"
poetry run python -m services.indexer.indexer --limit 200
```

## Environment

- `REDIS_URL` – default `redis://localhost:6380/0`
- `CHUNKS_QUEUE_KEY` – default `kre-general:crawler:chunks`
- `ELASTICSEARCH_URL` – default `http://localhost:9201`
- `ELASTICSEARCH_INDEX` – default `kre-general-documents`
- `WEAVIATE_URL` – default `http://localhost:8081`

## Schema

- **ES:** chunkId, title, content, url, domain, authorityScore. Index created with minimal mapping if missing.
- **Weaviate:** GeneralDocument with title, content, url, domain (class must exist; vectorizer can be added in Weaviate config).
