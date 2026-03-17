# Phase 2 Sprint 4.3 – Optional SLA Gates for CI

This document describes **optional** CI steps that can fail the pipeline when retrieval or search quality/latency fall below thresholds. Use as a gate only when you have stable baselines and representative datasets.

## 1. BEIR / NDCG gate

After running the BEIR-style benchmark:

```bash
python backend/scripts/benchmark_beir_ndcg.py --input path/to/queries.jsonl --output beir_results.json
```

- **Condition:** Fail if any of `ndcg_at_10.bm25`, `ndcg_at_10.vector`, `ndcg_at_10.hybrid` is below a threshold (e.g. `0.15` for a small fixture set; adjust per dataset).
- **Implementation:** Parse `beir_results.json` in a CI step (e.g. GitHub Actions) and exit non-zero if below threshold.
- **Example (bash):**
  ```bash
  NDCG=$(jq -r '.ndcg_at_10.hybrid' beir_results.json)
  if (( $(echo "$NDCG < 0.15" | bc -l) )); then echo "NDCG@10 below 0.15"; exit 1; fi
  ```

## 2. P95 latency gate

- **Condition:** Fail if P95 search latency (from BEIR script or a dedicated latency run) exceeds a limit (e.g. 5000 ms).
- **Data source:** Same `beir_results.json` → `latency_ms.hybrid.p95`, or use `scripts/load/benchmark_search_service.py` output.
- **Example:** Parse JSON and compare `latency_ms.hybrid.p95` (or equivalent) to threshold; exit 1 if over.

## 3. Error rate gate

- **Condition:** Fail if error count in benchmark exceeds a cap (e.g. 0 errors for BEIR run, or &lt; 1% of queries).
- **Data source:** `beir_results.json` → `errors` (per strategy) or `total_queries`.

## 4. Where to run

- **When:** After deploy to staging or on a schedule (e.g. nightly). Optionally on every PR if the benchmark is fast and stable.
- **Where:** GitHub Actions (or similar) job that:
  1. Starts or uses existing ES/Weaviate (e.g. Docker Compose).
  2. Runs `benchmark_beir_ndcg.py` (and optionally load benchmark).
  3. Runs the gate script that parses output and exits 1 if thresholds not met.

## 5. Recommendations

- Start with **optional** (non-blocking) gates; make them blocking only after baselines are stable and reviewed.
- Document thresholds and dataset in this repo (e.g. in `docs/guides/beir-benchmark.md` or a `benchmarks/` README).
- Prefer a single “SLA gate” script that reads one JSON and checks all thresholds, for clarity and maintainability.
