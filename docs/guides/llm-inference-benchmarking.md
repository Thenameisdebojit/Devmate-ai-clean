## LLM Inference Benchmarking – General Domain Model Router (Sprint 6 – 2.5.3)

This guide explains how to benchmark the **General Domain model_router**
service, measuring non-streaming generation latency and throughput.

---

### 1. Script

`backend/scripts/benchmark_model_router.py`

Features:

- Sends concurrent `POST /api/v1/generate` requests to `model_router`.
- Measures:
  - Success/error counts.
  - Total duration and throughput (requests per second).
  - Latency percentiles: P50, P95, P99, plus mean/min/max.
- Allows specifying the `user_tier` to exercise different routing paths
  (e.g., `free` vs `pro` using `deepseek-r1` for reasoning queries).

---

### 2. Inputs

- **Base URL**:
  - `--base-url` – required, e.g. `http://localhost:8002` for model_router.

- **Endpoint**:
  - `--endpoint` – default `/api/v1/generate`.

- **Queries**:
  - Inline: `--queries "Explain PageRank" "How to fix this Python error?"`, or
  - From file: `--queries-file scripts/load/sample_queries.txt`
    - One query per line; blank lines ignored.

- **Load parameters**:
  - `--concurrency` – number of concurrent workers (default: `5`).
  - `--total-requests` – total requests across all workers (default: `50`).

- **User tier**:
  - `--user-tier` – `"free" | "pro" | "enterprise"` (default: `free`).
  - Use `"pro"` or `"enterprise"` with reasoning-heavy queries to exercise
    routes like `deepseek-r1`.

- **Output**:
  - `--output` – optional path to write a JSON summary.

---

### 3. Usage examples

#### 3.1 Basic benchmark (free tier)

```bash
PYTHONPATH=<repo_root> python backend/scripts/benchmark_model_router.py \
  --base-url http://localhost:8002 \
  --queries-file scripts/load/sample_queries.txt \
  --concurrency 5 \
  --total-requests 100 \
  --user-tier free
```

#### 3.2 Pro tier, reasoning-heavy workload, with JSON output

```bash
PYTHONPATH=<repo_root> python backend/scripts/benchmark_model_router.py \
  --base-url http://localhost:8002 \
  --queries "Why is the sky blue?" "Prove the Pythagorean theorem" \
  --concurrency 3 \
  --total-requests 60 \
  --user-tier pro \
  --output llm_benchmark_pro_reasoning.json
```

Console output (example):

```json
{
  "base_url": "http://localhost:8002",
  "endpoint": "/api/v1/generate",
  "concurrency": 3,
  "total_requests": 60,
  "user_tier": "pro",
  "successes": 58,
  "errors": 2,
  "duration_seconds": 25.4,
  "throughput_rps": 2.36,
  "latency_ms": {
    "p50": 950.1,
    "p95": 2400.5,
    "p99": 3000.7,
    "mean": 1100.3,
    "min": 500.2,
    "max": 3200.0
  }
}
```

---

### 4. Interpreting results

- **Latencies**:
  - `latency_ms.p50` – typical response time for the median request.
  - `latency_ms.p95` / `p99` – tail latency; compare against goals like
    “P95 < 3s”.
  - Use different query mixes (simple vs reasoning vs coding) and user_tiers
    to understand how each model path behaves.

- **Throughput**:
  - `throughput_rps` helps you estimate how many non-streaming generations per
    second the model_router can sustain under the chosen concurrency and
    prompt lengths.

- **Errors**:
  - Non-200 responses and network/timeout exceptions are counted as errors.
  - Investigate if error rate increases sharply after certain concurrency
    thresholds or under specific query mixes.

---

### 5. Testing

Unit tests:

- `backend/tests/test_benchmark_model_router.py`:
  - Validates `load_queries` for inline and file-based inputs.
  - Mocks `httpx.AsyncClient` to ensure `run_benchmark`:
    - Aggregates successes/errors correctly.
    - Produces sane latency stats.

Run:

```bash
pytest backend/tests/test_benchmark_model_router.py -v
```

---

### 6. Next steps

- Run this benchmark regularly in staging to:
  - Track latency regressions when changing prompts or routing config.
  - Compare different backing LLM providers (vLLM vs hosted APIs).
- Combine with retrieval benchmarks to get end-to-end latency envelopes for
  “retrieval + generation” flows in your general-domain stack.

