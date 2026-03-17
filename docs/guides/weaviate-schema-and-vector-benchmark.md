# Weaviate GeneralDocument Schema & Vector Benchmark (Sprint 5 – 2.1.2-A/B)

## Overview

This guide explains:

- How to **(re)create/verify** the `GeneralDocument` schema in Weaviate for the general-domain RAG pipeline.
- How to run the **vector search benchmark** to measure Recall@K and latency.

Both are designed to be:

- **End-to-end**: safe to run in real environments.
- **Repeatable**: idempotent, environment-aware.
- **Optional**: they do not change default runtime behavior unless you run them.

---

## 1. GeneralDocument Schema Helper (2.1.2-A)

### Script

`backend/scripts/weaviate_setup_general_schema.py`

Responsibilities:

- Connect to Weaviate (`WEAVIATE_URL`, default `http://localhost:8081`).
- Fetch current schema (`GET /v1/schema`).
- If `GeneralDocument` (or `WEAVIATE_CLASS`) does **not** exist:
  - Create it via `POST /v1/schema/classes` using the schema from
    `docs/architecture/weaviate-schema-general.md`.
- If it already exists:
  - No-op (safe to run many times).

### Configuration

- `WEAVIATE_URL` – base URL of Weaviate (default: `http://localhost:8081`).
- `WEAVIATE_CLASS` – class name (default: `GeneralDocument`).

### Schema Shape (summary)

Key properties (see full JSON in the architecture doc):

- `content` (`text`)
- `title` (`string`)
- `url` (`string`)
- `domain` (`string`)
- `publishedDate` (`date`)
- `authorityScore` (`number`)
- `documentType` (`string`)
- `chunk_index` (`int`)

Vectorizer:

- `text2vec-transformers` with `vectorizeClassName: false`.

### Usage

```bash
PYTHONPATH=<repo_root> python backend/scripts/weaviate_setup_general_schema.py

# With custom URL/class
WEAVIATE_URL=http://localhost:8081 \
WEAVIATE_CLASS=GeneralDocument \
PYTHONPATH=<repo_root> python backend/scripts/weaviate_setup_general_schema.py
```

Expected output:

- First run: `Weaviate schema CREATED for class=GeneralDocument url=http://localhost:8081`
- Subsequent runs: `Weaviate schema already exists for class=GeneralDocument url=http://localhost:8081 (no-op)`

---

## 2. Vector Search Benchmark (2.1.2-B)

### Script

`backend/scripts/benchmark_weaviate_vector.py`

Measures:

- **Recall@10** and **Recall@50** – fraction of relevant docs found in top-K vector results.
- **Latency percentiles** – P50, P95, P99, plus mean/min/max (milliseconds).

### Input Format

JSONL file with one query per line:

```json
{"query": "machine learning applications", "relevant_doc_ids": ["doc1", "doc2", "doc3"]}
{"query": "python programming tutorial", "relevant_doc_ids": ["doc4", "doc5"]}
```

Fields:

- `query` – search query string (required).
- `relevant_doc_ids` – list of document IDs that should be considered relevant (required).

You can reuse the same fixtures used for the BM25 benchmark (e.g.
`backend/tests/fixtures/es_benchmark_sample.jsonl`) as long as the IDs match
your Weaviate objects.

### Usage

```bash
# Basic usage (top_k=50)
PYTHONPATH=<repo_root> python backend/scripts/benchmark_weaviate_vector.py \
  --input backend/tests/fixtures/es_benchmark_sample.jsonl

# Custom top_k and output json
PYTHONPATH=<repo_root> python backend/scripts/benchmark_weaviate_vector.py \
  --input path/to/queries.jsonl \
  --top-k 100 \
  --output results_vector.json
```

### Output

Console:

```text
Queries: 10, Errors: 0
Latency (ms): P50=40.2, P95=110.5, P99=160.3
Recall@10: 0.7000, Recall@50: 0.8800
```

JSON (if `--output` is specified):

```json
{
  "total_queries": 10,
  "errors": 0,
  "latency_ms": {
    "p50": 40.2,
    "p95": 110.5,
    "p99": 160.3,
    "mean": 45.1,
    "min": 30.5,
    "max": 180.0
  },
  "recall": {
    "recall_at_10": 0.7,
    "recall_at_50": 0.88
  },
  "top_k": 50
}
```

### Metrics

- **Recall@K** – fraction of relevant documents retrieved in the top-K results.
- **Latency P50/P95/P99** – 50th/95th/99th percentile response times (ms).

Use these side-by-side with the BM25 benchmark results to decide:

- Whether vector search alone is sufficient.
- How much hybrid fusion (BM25 + vector) improves recall vs latency.

---

## 3. Testing

Unit tests:

- `backend/tests/test_weaviate_schema_and_vector_benchmark.py`
  - Verifies schema helper behavior (create vs skip).
  - Sanity checks schema shape.
  - Tests benchmark loading, recall computation, and error handling with mocked `vector_search`.

Run:

```bash
pytest backend/tests/test_weaviate_schema_and_vector_benchmark.py -v
```

---

## 4. Production Considerations

1. **Schema Governance** – Keep `docs/architecture/weaviate-schema-general.md` as the single source of truth and keep the helper script in sync when schema evolves.
2. **Safety** – The helper **does not delete or modify** existing classes; it only creates them if missing.
3. **Environment Isolation** – Use distinct Weaviate instances or class names per environment (dev/staging/prod) via `WEAVIATE_URL` / `WEAVIATE_CLASS`.
4. **Benchmarking** – Run BM25 and vector benchmarks on the same labeled dataset to make informed decisions about hybrid weights and cutoffs.

