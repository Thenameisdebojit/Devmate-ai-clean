#!/usr/bin/env python3
"""
BEIR-style retrieval benchmark: NDCG@10 for BM25, vector, hybrid (Phase 2 Sprint 4.1).

Input: JSONL with one object per line: {"query": "...", "relevant_doc_ids": ["id1", "id2", ...]}
       (same format as existing ES/Weaviate benchmarks; compatible with BEIR subset exports).
Output: NDCG@10 and latency stats (P50, P95) per strategy; optional JSON output.

Usage:
  PYTHONPATH=<repo_root> python backend/scripts/benchmark_beir_ndcg.py --input backend/tests/fixtures/es_benchmark_sample.jsonl
  PYTHONPATH=<repo_root> python backend/scripts/benchmark_beir_ndcg.py --input path/to/queries.jsonl --output beir_results.json
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from pathlib import Path
from typing import Dict, List

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from backend.services.search_service.retrieval import (
    RetrievedDocument,
    bm25_search,
    rrf_fusion,
    vector_search,
)
from backend.services.search_service.scoring import (
    apply_authority_and_freshness,
    classify_query_type_for_freshness,
)


def load_jsonl(path: str | Path) -> list[dict]:
    rows = []
    with open(path, encoding="utf-8") as f:
        for i, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError as e:
                raise ValueError(f"Invalid JSON at line {i}: {e}") from e
    return rows


def dcg_at_k(retrieved_ids: List[str], relevant_set: set, k: int) -> float:
    """DCG@k with binary relevance: rel=1 if in relevant_set else 0."""
    dcg = 0.0
    for rank, doc_id in enumerate(retrieved_ids[:k], start=1):
        if doc_id in relevant_set:
            dcg += 1.0 / math.log2(rank + 1)
    return dcg


def idcg_at_k(num_relevant: int, k: int) -> float:
    """Ideal DCG@k (all relevant docs in top positions)."""
    n = min(num_relevant, k)
    return sum(1.0 / math.log2(i + 2) for i in range(n))


def ndcg_at_k(
    retrieved_ids: List[str],
    relevant_doc_ids: List[str],
    k: int = 10,
) -> float:
    """NDCG@k: DCG@k / IDCG@k. Returns 0 if no relevant docs."""
    if not relevant_doc_ids:
        return 0.0
    relevant_set = set(relevant_doc_ids)
    dcg = dcg_at_k(retrieved_ids, relevant_set, k)
    idcg = idcg_at_k(len(relevant_set), k)
    if idcg <= 0:
        return 0.0
    return dcg / idcg


def _ids_from_docs(docs: List[RetrievedDocument]) -> List[str]:
    return [d.id for d in docs]


def run_benchmark(input_path: str | Path, top_k: int = 50) -> Dict[str, object]:
    """
    Run BEIR-style benchmark: NDCG@10 and latency for BM25, vector, hybrid.
    """
    rows = load_jsonl(input_path)
    strategies = ["bm25", "vector", "hybrid"]
    latencies: Dict[str, List[float]] = {s: [] for s in strategies}
    ndcg10_values: Dict[str, List[float]] = {s: [] for s in strategies}
    total_queries = 0
    errors: Dict[str, int] = {s: 0 for s in strategies}

    for row in rows:
        query = row.get("query", "").strip()
        if not query:
            continue
        relevant_ids = row.get("relevant_doc_ids", [])
        if not relevant_ids:
            continue
        total_queries += 1
        query_type = classify_query_type_for_freshness(query)

        # BM25
        try:
            start = time.time()
            bm25_results = bm25_search(query, limit=top_k)
            elapsed_ms = (time.time() - start) * 1000
            latencies["bm25"].append(elapsed_ms)
            ids = _ids_from_docs(bm25_results)
            ndcg10_values["bm25"].append(ndcg_at_k(ids, relevant_ids, k=10))
        except Exception:
            errors["bm25"] += 1

        # Vector
        try:
            start = time.time()
            vec_results = vector_search(query, limit=top_k)
            elapsed_ms = (time.time() - start) * 1000
            latencies["vector"].append(elapsed_ms)
            ids = _ids_from_docs(vec_results)
            ndcg10_values["vector"].append(ndcg_at_k(ids, relevant_ids, k=10))
        except Exception:
            errors["vector"] += 1

        # Hybrid
        try:
            start = time.time()
            bm25_results = bm25_search(query, limit=top_k)
            vec_results = vector_search(query, limit=top_k)
            fused = rrf_fusion(bm25_results, vec_results, k_rrf=60, top_k=top_k)
            fused = apply_authority_and_freshness(fused, query_type)
            elapsed_ms = (time.time() - start) * 1000
            latencies["hybrid"].append(elapsed_ms)
            ids = _ids_from_docs(fused[:top_k])
            ndcg10_values["hybrid"].append(ndcg_at_k(ids, relevant_ids, k=10))
        except Exception:
            errors["hybrid"] += 1

    if total_queries == 0:
        return {"error": "No valid queries in input", "total_queries": 0}

    def _latency_stats(lst: List[float]) -> dict:
        if not lst:
            return {"p50": 0.0, "p95": 0.0, "mean": 0.0}
        s = sorted(lst)
        n = len(s)
        return {
            "p50": round(s[n // 2], 2),
            "p95": round(s[int(n * 0.95)] if n > 1 else s[-1], 2),
            "mean": round(sum(s) / n, 2),
        }

    def _avg_ndcg(d: Dict[str, List[float]]) -> Dict[str, float]:
        return {
            s: round(sum(vals) / len(vals), 4) if vals else 0.0
            for s, vals in d.items()
        }

    return {
        "total_queries": total_queries,
        "errors": errors,
        "ndcg_at_10": _avg_ndcg(ndcg10_values),
        "latency_ms": {s: _latency_stats(latencies[s]) for s in strategies},
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="BEIR-style benchmark: NDCG@10 for BM25, vector, hybrid.",
    )
    parser.add_argument("--input", required=True, help="JSONL: {query, relevant_doc_ids[]} per line.")
    parser.add_argument("--output", default=None, help="Write JSON summary here.")
    parser.add_argument("--top-k", type=int, default=50, help="Retrieval depth (default 50).")
    args = parser.parse_args()

    input_path = Path(args.input)
    if not input_path.is_file():
        print(f"Error: input not found: {input_path}", file=sys.stderr)
        return 1

    try:
        result = run_benchmark(input_path, top_k=args.top_k)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1

    if "error" in result:
        print(f"Error: {result['error']}", file=sys.stderr)
        return 1

    print(f"Queries: {result['total_queries']}, Errors: {result['errors']}")
    print("NDCG@10:", result["ndcg_at_10"])
    for s in ["bm25", "vector", "hybrid"]:
        print(f"  {s} latency (ms): P50={result['latency_ms'][s]['p50']}, P95={result['latency_ms'][s]['p95']}")

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2)
        print(f"Summary written to {out_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
