# BM25 Tuning Runbook (Phase 2 Sprint 4.4)

Short guide: where BM25 is used, how to measure, and how to tune **k1** and **b** if needed.

## Where BM25 is used

- **Code:** `backend/services/search_service/retrieval.py` → `bm25_search()`. It runs a `multi_match` query against Elasticsearch (index from `ELASTICSEARCH_INDEX` / default `kre-general-documents`).
- **Query:** `multi_match` on `title^2` and `content` with `fuzziness: AUTO`. Elasticsearch uses the index’s default similarity (BM25 with **k1** and **b** from index settings).

## Defaults (Elasticsearch)

- **k1:** 1.2 (term frequency saturation).
- **b:** 0.75 (length normalization).
- If you never created the index with a custom similarity, the index uses these defaults.

## How to measure

1. **Recall / NDCG:** Use a labeled JSONL (query + relevant_doc_ids) and run:
   - `backend/scripts/benchmark_es_bm25.py --input path/to.jsonl --output bm25_baseline.json`
   - `backend/scripts/benchmark_beir_ndcg.py --input path/to.jsonl --output beir_baseline.json`
2. **Latency:** Same scripts report P50/P95; or use `scripts/load/benchmark_search_service.py`.
3. Compare metrics **before** and **after** changing k1/b.

## Where to change k1 and b

### Option A: Index-level (recommended for a dedicated index)

When creating the Elasticsearch index, set a custom similarity:

```json
{
  "settings": {
    "index": {
      "similarity": {
        "custom_bm25": {
          "type": "BM25",
          "k1": 1.4,
          "b": 0.6
        }
      }
    }
  },
  "mappings": {
    "properties": {
      "content": {
        "type": "text",
        "similarity": "custom_bm25"
      },
      "title": {
        "type": "text",
        "similarity": "custom_bm25"
      }
    }
  }
}
```

- **k1:** Higher (e.g. 1.4–1.6) → more weight to term frequency; lower (e.g. 0.8–1.0) → flatter TF.
- **b:** Higher (e.g. 0.8–1.0) → stronger length normalization (penalize long docs); lower (e.g. 0.4–0.6) → less length penalty.

Recreate or reindex so the new similarity applies.

### Option B: Query-level (per-query override)

In `retrieval.py`, you can pass a `script_score` or use a runtime mapping; for most cases, index-level similarity is simpler and faster.

## Suggested workflow

1. Run baseline benchmarks (BM25 + BEIR) and record Recall@10, NDCG@10, P95.
2. Change k1/b in index settings (or one at a time: e.g. k1=1.4, b=0.75).
3. Re-run the same benchmarks; compare.
4. If quality improves without latency regression, keep; otherwise revert or try another pair.
5. Document the chosen k1/b and the benchmark dataset/version in this runbook or in `docs/guides/es-bm25-date-filter-and-benchmark.md`.

## References

- ES BM25 params: [Elasticsearch – BM25](https://www.elastic.co/guide/en/elasticsearch/reference/current/index-modules-similarity.html#bm25)
- In-repo benchmark: `docs/guides/es-bm25-date-filter-and-benchmark.md`, `docs/guides/beir-benchmark.md`
