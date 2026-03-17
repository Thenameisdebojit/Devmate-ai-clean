# BEIR-Style Retrieval Benchmark (Phase 2 Sprint 4.1)

This guide describes how to run the **BEIR-style retrieval benchmark** that reports **NDCG@10** for BM25, vector, and hybrid search. It is reproducible and can be used on a BEIR subset or any JSONL with query–relevant_id pairs.

## What it does

- **Input:** JSONL file with one object per line: `{"query": "...", "relevant_doc_ids": ["id1", "id2", ...]}` (same format as existing ES/Weaviate benchmarks).
- **Output:** NDCG@10 and latency (P50, P95) per strategy (BM25, vector, hybrid). Optional JSON file.

## Prerequisites

- Elasticsearch and Weaviate (and indexes) running (e.g. via `docker-compose.dev.yml`).
- Backend env configured (`REDIS_URL`, `ES_*`, `WEAVIATE_*` as needed).

## How to run

From repo root:

```bash
# Default: use sample fixture (small)
set PYTHONPATH=%CD%
python backend/scripts/benchmark_beir_ndcg.py --input backend/tests/fixtures/es_benchmark_sample.jsonl

# With JSON output
python backend/scripts/benchmark_beir_ndcg.py --input path/to/queries.jsonl --output beir_results.json

# Deeper retrieval
python backend/scripts/benchmark_beir_ndcg.py --input path/to/queries.jsonl --top-k 100 --output beir_results.json
```

On Linux/macOS:

```bash
export PYTHONPATH=$(pwd)
python backend/scripts/benchmark_beir_ndcg.py --input backend/tests/fixtures/es_benchmark_sample.jsonl --output beir_results.json
```

## Using a BEIR subset

To run on a BEIR dataset (or subset):

1. Export your corpus and qrels into the expected format: one JSONL file with `query` and `relevant_doc_ids` per line (doc IDs must match the IDs in your ES/Weaviate index).
2. Ensure the index is populated with the same doc IDs.
3. Run the script with `--input` pointing to that JSONL and `--output` for results.

Reproducibility: use a fixed seed and document the dataset name/size and index state in the output or in a separate runbook.

## Output interpretation

- **ndcg_at_10:** Average NDCG@10 per strategy (higher is better).
- **latency_ms:** P50, P95, mean latency in ms per strategy.
- **errors:** Count of failed queries per strategy (investigate if non-zero).

## Optional: CI / SLA gates

See `docs/architecture/phase2-sprint4-sla-gates.md` for an optional CI step that fails if NDCG@10 or P95 latency fall below thresholds (using this script’s JSON output).
