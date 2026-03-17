## Retrieval Load & Latency Benchmarking – General Domain (Sprint 5 – 2.3.3)

This guide explains how to run the **load/latency harness** against the
general-domain retrieval stack (either the search service directly or the
end-to-end RAG gateway).

---

### 1. Script

`scripts/load/benchmark_search_service.py`

Features:

- Sends concurrent `POST /api/v1/search` requests.
- Supports:
  - Direct search service (e.g. `http://localhost:8001/api/v1/search`).
  - RAG gateway (e.g. `http://localhost:8010/api/v1/search`).
- Collects:
  - Total successes/errors.
  - Wall-clock duration and throughput (requests per second).
  - Latency percentiles: P50, P95, P99, plus mean/min/max.
- Can write a JSON summary for later analysis.

---

### 2. Inputs

- **Base URL**:
  - `--base-url` – required, e.g.:
    - `http://localhost:8001` for `search_service`.
    - `http://localhost:8010` for `rag_gateway`.
- **Endpoint path**:
  - `--endpoint` – default `/api/v1/search`.
- **Queries**:
  - Inline: `--queries "q1" "q2" "q3"`, or
  - From file: `--queries-file scripts/load/sample_queries.txt`
    - One query per line; blank lines ignored.
- **Load parameters**:
  - `--concurrency` – number of concurrent workers (default: `10`).
  - `--total-requests` – total requests across all workers (default: `100`).
  - `--top-k` – `top_k` parameter for search (default: `20`).
- **Output**:
  - `--output` – optional path to write JSON summary.

---

### 3. Usage examples

#### 3.1 Benchmark search_service directly (cold cache)

```bash
PYTHONPATH=<repo_root> python scripts/load/benchmark_search_service.py \
  --base-url http://localhost:8001 \
  --endpoint /api/v1/search \
  --queries-file scripts/load/sample_queries.txt \
  --concurrency 10 \
  --total-requests 200
```

#### 3.2 Benchmark via rag_gateway (end-to-end, warm cache)

```bash
PYTHONPATH=<repo_root> python scripts/load/benchmark_search_service.py \
  --base-url http://localhost:8010 \
  --endpoint /api/v1/search \
  --queries "machine learning" "python tutorial" "latest AI news" \
  --concurrency 5 \
  --total-requests 100 \
  --output retrieval_benchmark.json
```

Console output:

```json
{
  "base_url": "http://localhost:8010",
  "endpoint": "/api/v1/search",
  "concurrency": 5,
  "total_requests": 100,
  "successes": 98,
  "errors": 2,
  "duration_seconds": 8.53,
  "throughput_rps": 11.72,
  "latency_ms": {
    "p50": 420.5,
    "p95": 1200.3,
    "p99": 1800.7,
    "mean": 530.4,
    "min": 150.2,
    "max": 2500.8
  }
}
```

---

### 4. Interpreting results

- **Successes / errors**:
  - Errors include non-200 HTTP responses and network exceptions.
  - Track error rate under load; should remain low for target QPS.

- **Latency percentiles**:
  - `latency_ms.p50` – median request time.
  - `latency_ms.p95` / `p99` – tail latency (goals like “P95 < 3s” can be checked here).
  - Compare:
    - Cold cache vs warm cache.
    - Different `top_k` values.
    - Direct search_service vs rag_gateway.

- **Throughput (RPS)**:
  - `throughput_rps` = total_requests / duration_seconds.
  - Use to check if you can sustain 10K+ queries/hour under realistic concurrency.

---

### 5. Testing

Unit tests:

- `backend/tests/test_load_benchmark.py`:
  - `load_queries` from inline list and from file.
  - `run_load_test` with mocked `httpx.AsyncClient` to validate:
    - Success/error counting.
    - Latency aggregation.

Run:

```bash
pytest backend/tests/test_load_benchmark.py -v
```

---

### 6. Next steps

- Store JSON results from repeated runs in a metrics directory (e.g.
  `./benchmarks/retrieval/`) and plot trends over time.
- Combine with the BM25, vector, and hybrid benchmark scripts to get a full
  picture of:
  - Recall@K per strategy.
  - Latency P50/P95/P99 under realistic load.

