## Bulk Indexing Runbook – General Domain (Sprint 5 – 2.3.1)

This runbook explains how to run the **bulk indexer** to ingest documents into
Elasticsearch (`kre-general-documents`) and Weaviate (`GeneralDocument`) from
CSV or Postgres.

It complements the Redis-based indexer, which handles streaming ingestion from
the crawler pipeline.

---

### 1. Components

- `backend/services/indexer/indexer.py`
  - Existing Phase 1/2 indexer:
    - Reads chunk payloads from Redis.
    - Indexes to ES + Weaviate.

- `backend/services/indexer/bulk_index.py` (**new**)
  - One-shot bulk job:
    - **Sources**:
      - `csv` – read from a CSV file.
      - `postgres` – read from `documents` table in Postgres.
    - **Sinks**:
      - Elasticsearch: via `chunk_to_es_doc` + `index_to_es`.
      - Weaviate: via `index_to_weaviate`.

---

### 2. Configuration

Shared env:

- `ELASTICSEARCH_URL` – default `http://localhost:9201`.
- `ELASTICSEARCH_INDEX` – default `kre-general-documents`.
- `WEAVIATE_URL` – default `http://localhost:8081`.

Postgres (when `--source=postgres`):

- `DATABASE_URL` – DSN for general-domain DB  
  Default:
  `postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev`

CSV:

- Path is provided via `--path`, no extra env vars required.

---

### 3. CSV Source

Expected columns (header row):

- `url` (required)
- `title` (optional)
- `content` (required)
- `doc_id` (optional; falls back to `url` if missing)
- `chunk_index` (optional; default `0`)

Example:

```csv
url,title,content,doc_id,chunk_index
https://example.com/a,Title A,"Content A",docA,0
https://example.com/b,Title B,"Content B",docB,1
```

Run:

```bash
PYTHONPATH=<repo_root> python backend/services/indexer/bulk_index.py \
  --source csv \
  --path data/general_docs.csv \
  --batch-size 500 \
  --max-docs 500000
```

---

### 4. Postgres Source

Assumed schema for `documents` table:

- `url TEXT NOT NULL`
- `title TEXT`
- `content TEXT NOT NULL`
- `doc_id` (optional; castable to text)

The job queries:

```sql
SELECT url, title, content, COALESCE(doc_id::text, url) AS doc_id
FROM documents
WHERE content IS NOT NULL AND url IS NOT NULL
LIMIT :max_docs
```

Run:

```bash
export DATABASE_URL=postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev

PYTHONPATH=<repo_root> python backend/services/indexer/bulk_index.py \
  --source postgres \
  --max-docs 1000000 \
  --batch-size 1000
```

---

### 5. What the job does

For each batch:

1. Loads documents from the chosen source.
2. Maps each row into a “chunk-like” dict:
   - `doc_id`, `chunk_index`, `title`, `content`, `url`.
3. Converts chunks to ES documents via `chunk_to_es_doc`.
4. Writes to ES using `index_to_es` (bulk API).
5. Writes to Weaviate via `index_to_weaviate` (best-effort; failures do not
   stop ES indexing).
6. Repeats until `max_docs` or end of input.

At the end it prints stats:

```text
Bulk index stats: {'elasticsearch': N, 'weaviate': M, 'failed': F}
```

---

### 6. Monitoring & tuning

- **Batch size** (`--batch-size`):
  - Larger batches improve throughput but increase memory usage.
  - Start with `500–1000` and adjust based on ES/Weaviate capacity.

- **max_docs**:
  - Use `--max-docs` during initial experiments to avoid overloading clusters.

- **ES monitoring**:
  - Track:
    - Indexing throughput (docs/s),
    - Heap usage,
    - Index size.

- **Weaviate monitoring**:
  - Track:
    - `post /v1/objects` latency,
    - Memory usage & vector index size.

---

### 7. Testing

Unit tests:

- `backend/tests/test_bulk_index.py`:
  - Verifies CSV loader respects `max_docs`.
  - Mocks ES/Weaviate helpers to ensure `run_bulk_index` calls them with
    expected batches and aggregates stats correctly.

Run:

```bash
pytest backend/tests/test_bulk_index.py -v
```

