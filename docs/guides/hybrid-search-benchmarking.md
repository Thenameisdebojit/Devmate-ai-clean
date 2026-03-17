# Hybrid Search Benchmarking – BM25 vs Vector vs Hybrid (Sprint 5 – 2.1.3-B)

## Overview

This guide explains how to benchmark:

- **BM25-only** (Elasticsearch),
- **Vector-only** (Weaviate), and
- **Hybrid search** (BM25 + vector + RRF + authority/freshness/consensus)

using the same labeled query set, so you can make informed decisions about
fusion parameters and defaults.

The benchmark is **optional** and does not affect runtime behavior unless you
run it.

---

## 1. Script

`backend/scripts/benchmark_hybrid_search.py`

Dependencies:

- Uses existing search service functions:
  - `bm25_search`, `vector_search`, `rrf_fusion` (from `backend/services/search_service/retrieval.py`)
  - `apply_authority_and_freshness`, `classify_query_type_for_freshness` (from `backend/services/search_service/scoring.py`)
- No new external libraries.

---

## 2. Input Format

JSONL file with one query per line:

```json
{"query": "machine learning applications", "relevant_doc_ids": ["doc1", "doc2", "doc3"]}
{"query": "python programming tutorial", "relevant_doc_ids": ["doc4", "doc5"]}
```

Fields:

- `query` – search query string (required).
- `relevant_doc_ids` – list of document IDs considered relevant for that query (required).

You can **reuse** the same dataset used for the BM25 and vector benchmarks
(`backend/tests/fixtures/es_benchmark_sample.jsonl`) as long as the IDs match
your ES/Weaviate contents.

---

## 3. Running the Benchmark

From the repo root:

```bash
PYTHONPATH=<repo_root> python backend/scripts/benchmark_hybrid_search.py \
  --input backend/tests/fixtures/es_benchmark_sample.jsonl
```

Options:

- `--top-k` – maximum number of results to retrieve from each backend (default: `50`).
- `--output` – optional path to write a JSON summary.

Example:

```bash
PYTHONPATH=<repo_root> python backend/scripts/benchmark_hybrid_search.py \
  --input path/to/queries.jsonl \
  --top-k 100 \
  --output hybrid_results.json
```

---

## 4. Output

Console output:

```text
Total queries: 10
[bm25]   Recall@10=0.6500, Recall@50=0.8200, P50=30.1ms, P95=80.4ms, P99=120.5ms, Errors=0
[vector] Recall@10=0.7000, Recall@50=0.8700, P50=40.2ms, P95=90.1ms,  P99=130.2ms, Errors=0
[hybrid] Recall@10=0.7800, Recall@50=0.9100, P50=55.0ms, P95=120.0ms, P99=160.0ms, Errors=0
```

JSON output (if `--output` is specified):

```json
{
  "total_queries": 10,
  "bm25": {
    "latency_ms": {
      "p50": 30.1,
      "p95": 80.4,
      "p99": 120.5,
      "mean": 35.2,
      "min": 25.0,
      "max": 140.0
    },
    "recall": {
      "recall_at_10": 0.65,
      "recall_at_50": 0.82
    },
    "errors": 0
  },
  "vector": {
    "latency_ms": { "...": "..." },
    "recall": { "...": "..." },
    "errors": 0
  },
  "hybrid": {
    "latency_ms": { "...": "..." },
    "recall": { "...": "..." },
    "errors": 0
  },
  "top_k": 50
}
```

---

## 5. Interpreting Results

- **Recall@K**:
  - `bm25.recall.recall_at_10` vs `vector` vs `hybrid` shows how many relevant docs are recovered by each strategy.
  - You typically want **hybrid Recall@10** to be **>=** both BM25 and vector, even if it costs a bit more latency.
- **Latency percentiles**:
  - `latency_ms.p50`/`p95`/`p99` tell you how much extra cost hybrid introduces vs single-backend search.
  - Use this to decide whether hybrid should be default for all users or only for higher tiers.

---

## 6. Testing

Unit tests:

- `backend/tests/test_benchmark_hybrid_search.py`:
  - Verifies `load_jsonl` and `compute_recall_at_k`.
  - Mocks `bm25_search`, `vector_search`, `rrf_fusion`, and `apply_authority_and_freshness` to:
    - Confirm metrics are computed correctly.
    - Validate that hybrid recall is at least as good as individual strategies in a controlled scenario.
    - Ensure errors are counted when one of the backends fails.

Run:

```bash
pytest backend/tests/test_benchmark_hybrid_search.py -v
```

---

## 7. Production Considerations

1. **Dataset quality** – Use a representative labeled set (mix of web, news, academic queries) for reliable conclusions.
2. **Environment parity** – Run benchmarks against a staging environment that closely mirrors production (ES/Weaviate hardware, index sizes).
3. **Configuration tuning** – Use results to tune:
   - RRF parameters (`k_rrf`, weights, top_k),
   - Authority/freshness multipliers,
   - CONSENSUS_* env vars (for consensus scoring).
4. **Automation** – Optionally integrate this script into CI/CD or a scheduled job to track retrieval quality/regressions over time.

