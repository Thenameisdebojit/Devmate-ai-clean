# Elasticsearch BM25 Date Filter & Benchmark (Sprint 5 Week 11)

## Overview

This document describes the optional date-range filter for Elasticsearch BM25 search and the benchmark script for measuring Recall@K and latency metrics.

## Date Range Filter (TASK 2.1.1-A)

### Configuration

The date filter is controlled by environment variables:

- `ES_ENABLE_DATE_FILTER`: Enable/disable date filtering (`"1"`, `"true"`, `"yes"` to enable; default: `"0"`).
- `ES_DATE_RANGE_DAYS`: Number of days to look back from now (default: `365`).

### Usage

#### Via `bm25_search()` function

```python
from backend.services.search_service.retrieval import bm25_search

# Use env vars (ES_ENABLE_DATE_FILTER=1, ES_DATE_RANGE_DAYS=365)
results = bm25_search("machine learning", limit=20)

# Override date_range_days parameter
results = bm25_search("machine learning", limit=20, date_range_days=180)
```

#### Behavior

- If `ES_ENABLE_DATE_FILTER=0`: No date filter is applied (backward compatible).
- If `ES_ENABLE_DATE_FILTER=1`: Filters documents where `published_date >= (now - ES_DATE_RANGE_DAYS)`.
- The `date_range_days` parameter overrides `ES_DATE_RANGE_DAYS` if provided.

### Elasticsearch Index Requirements

The index must have a `published_date` field mapped as a date type. Example mapping:

```json
{
  "mappings": {
    "properties": {
      "published_date": {
        "type": "date",
        "format": "strict_date_optional_time||epoch_millis"
      }
    }
  }
}
```

## Benchmark Script (TASK 2.1.1-B)

### Purpose

The `benchmark_es_bm25.py` script measures:
- **Recall@10** and **Recall@50**: Fraction of relevant documents found in top-K results.
- **Latency percentiles**: P50, P95, P99, mean, min, max (in milliseconds).

### Input Format

JSONL file with one query per line:

```json
{"query": "machine learning applications", "relevant_doc_ids": ["doc1", "doc2", "doc3"]}
{"query": "python programming tutorial", "relevant_doc_ids": ["doc4", "doc5"]}
```

Fields:
- `query`: Search query string (required).
- `relevant_doc_ids`: List of document IDs that are relevant for this query (required).

### Usage

```bash
# Basic usage
PYTHONPATH=<repo_root> python backend/scripts/benchmark_es_bm25.py \
  --input backend/tests/fixtures/es_benchmark_sample.jsonl

# With date filter override
PYTHONPATH=<repo_root> python backend/scripts/benchmark_es_bm25.py \
  --input path/to/queries.jsonl \
  --date-range-days 180

# Save results to JSON
PYTHONPATH=<repo_root> python backend/scripts/benchmark_es_bm25.py \
  --input queries.jsonl \
  --output results.json
```

### Output

Console output:
```
Queries: 10, Errors: 0
Latency (ms): P50=45.2, P95=120.5, P99=180.3
Recall@10: 0.7500, Recall@50: 0.9000
```

JSON output (if `--output` specified):
```json
{
  "total_queries": 10,
  "errors": 0,
  "latency_ms": {
    "p50": 45.2,
    "p95": 120.5,
    "p99": 180.3,
    "mean": 50.1,
    "min": 30.5,
    "max": 200.0
  },
  "recall": {
    "recall_at_10": 0.7500,
    "recall_at_50": 0.9000
  },
  "date_range_days": null
}
```

### Metrics Explained

- **Recall@K**: Fraction of relevant documents found in top-K retrieved results. Higher is better (max 1.0).
- **Latency P50/P95/P99**: 50th/95th/99th percentile response time in milliseconds. Lower is better.

## Testing

Run unit tests:

```bash
# Date filter tests
pytest backend/tests/test_retrieval_date_filter.py -v

# Benchmark script tests
pytest backend/tests/test_benchmark_es_bm25.py -v
```

## Production Considerations

1. **Index Mapping**: Ensure `published_date` is indexed and mapped correctly.
2. **Performance**: Date filters add a small overhead; monitor latency impact.
3. **Tuning**: Use benchmark results to tune `ES_DATE_RANGE_DAYS` based on your recall/latency trade-offs.
4. **Backward Compatibility**: Default behavior (`ES_ENABLE_DATE_FILTER=0`) maintains backward compatibility.
