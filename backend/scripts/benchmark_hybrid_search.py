#!/usr/bin/env python3
"""
Hybrid search benchmark harness (Sprint 5 – TASK 2.1.3-B).

Compares:
- BM25-only (Elasticsearch)
- Vector-only (Weaviate)
- Hybrid (BM25 + vector + RRF + authority/freshness/consensus)

on the same labeled query set.

Input: JSONL file with {query, relevant_doc_ids[]} per line.
Output: Recall@10, Recall@50, latency stats (P50, P95, P99) per strategy.

Usage:
  PYTHONPATH=<repo_root> python backend/scripts/benchmark_hybrid_search.py --input backend/tests/fixtures/es_benchmark_sample.jsonl
  PYTHONPATH=<repo_root> python backend/scripts/benchmark_hybrid_search.py --input path/to.jsonl --output results_hybrid.json
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Dict, List

# Ensure we can import from backend
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from backend.services.search_service.retrieval import (  # noqa: E402
    RetrievedDocument,
    bm25_search,
    rrf_fusion,
    vector_search,
)
from backend.services.search_service.scoring import (  # noqa: E402
    apply_authority_and_freshness,
    classify_query_type_for_freshness,
)


def load_jsonl(path: str | Path) -> list[dict]:
    """Load JSONL file: one JSON object per line."""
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


def compute_recall_at_k(
    retrieved_doc_ids: List[str],
    relevant_doc_ids: List[str],
    k: int,
) -> float:
    """
    Compute Recall@K: fraction of relevant docs found in top-K retrieved.
    """
    if not relevant_doc_ids:
        return 0.0
    top_k_ids = set(retrieved_doc_ids[:k])
    relevant_set = set(relevant_doc_ids)
    found = len(top_k_ids & relevant_set)
    return found / len(relevant_set)


def _ids_from_docs(docs: List[RetrievedDocument]) -> List[str]:
    return [d.id for d in docs]


def run_benchmark(input_path: str | Path, top_k: int = 50) -> Dict[str, object]:
    """
    Run hybrid benchmark on queries from JSONL.

    For each query:
      - Run bm25_search
      - Run vector_search
      - Run full hybrid: bm25 + vector -> rrf_fusion -> apply_authority_and_freshness
    """
    rows = load_jsonl(input_path)

    strategies = ["bm25", "vector", "hybrid"]
    latencies: Dict[str, List[float]] = {s: [] for s in strategies}
    recall_10_values: Dict[str, List[float]] = {s: [] for s in strategies}
    recall_50_values: Dict[str, List[float]] = {s: [] for s in strategies}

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

        # BM25-only
        try:
            start = time.time()
            bm25_results = bm25_search(query, limit=top_k)
            elapsed_ms = (time.time() - start) * 1000
            latencies["bm25"].append(elapsed_ms)

            ids = _ids_from_docs(bm25_results)
            recall_10_values["bm25"].append(compute_recall_at_k(ids, relevant_ids, k=10))
            recall_50_values["bm25"].append(compute_recall_at_k(ids, relevant_ids, k=50))
        except Exception as e:
            errors["bm25"] += 1
            print(f"BM25 error on query '{query[:50]}...': {e}", file=sys.stderr)

        # Vector-only
        try:
            start = time.time()
            vector_results = vector_search(query, limit=top_k)
            elapsed_ms = (time.time() - start) * 1000
            latencies["vector"].append(elapsed_ms)

            ids = _ids_from_docs(vector_results)
            recall_10_values["vector"].append(compute_recall_at_k(ids, relevant_ids, k=10))
            recall_50_values["vector"].append(compute_recall_at_k(ids, relevant_ids, k=50))
        except Exception as e:
            errors["vector"] += 1
            print(f"Vector error on query '{query[:50]}...': {e}", file=sys.stderr)

        # Hybrid (RRF + authority/freshness/consensus)
        try:
            start = time.time()
            # Reuse bm25_results/vector_results if available; otherwise rerun conservatively
            if "bm25_results" not in locals():
                bm25_results = bm25_search(query, limit=top_k)
            if "vector_results" not in locals():
                vector_results = vector_search(query, limit=top_k)

            fused = rrf_fusion(bm25_results, vector_results, top_k=top_k)
            ranked = apply_authority_and_freshness(fused, query_type=query_type)
            elapsed_ms = (time.time() - start) * 1000
            latencies["hybrid"].append(elapsed_ms)

            ids = _ids_from_docs(ranked)
            recall_10_values["hybrid"].append(compute_recall_at_k(ids, relevant_ids, k=10))
            recall_50_values["hybrid"].append(compute_recall_at_k(ids, relevant_ids, k=50))
        except Exception as e:
            errors["hybrid"] += 1
            print(f"Hybrid error on query '{query[:50]}...': {e}", file=sys.stderr)

        # Cleanup locals for next iteration
        if "bm25_results" in locals():
            del bm25_results
        if "vector_results" in locals():
            del vector_results

    if total_queries == 0:
        return {
            "error": "No valid queries found in input",
            "total_queries": 0,
        }

    def _stats_for(strategy: str) -> Dict[str, object]:
        ls = latencies[strategy]
        n = len(ls)
        if n == 0:
            return {
                "latency_ms": {
                    "p50": 0.0,
                    "p95": 0.0,
                    "p99": 0.0,
                    "mean": 0.0,
                    "min": 0.0,
                    "max": 0.0,
                },
                "recall": {
                    "recall_at_10": 0.0,
                    "recall_at_50": 0.0,
                },
                "errors": errors[strategy],
            }

        ls_sorted = sorted(ls)
        p50 = ls_sorted[n // 2]
        p95 = ls_sorted[int(n * 0.95) - 1 if n > 1 else 0]
        p99 = ls_sorted[int(n * 0.99) - 1 if n > 1 else 0]

        r10_vals = recall_10_values[strategy]
        r50_vals = recall_50_values[strategy]
        avg_r10 = sum(r10_vals) / len(r10_vals) if r10_vals else 0.0
        avg_r50 = sum(r50_vals) / len(r50_vals) if r50_vals else 0.0

        return {
            "latency_ms": {
                "p50": round(p50, 2),
                "p95": round(p95, 2),
                "p99": round(p99, 2),
                "mean": round(sum(ls) / len(ls), 2),
                "min": round(min(ls), 2),
                "max": round(max(ls), 2),
            },
            "recall": {
                "recall_at_10": round(avg_r10, 4),
                "recall_at_50": round(avg_r50, 4),
            },
            "errors": errors[strategy],
        }

    summary = {
        "total_queries": total_queries,
        "bm25": _stats_for("bm25"),
        "vector": _stats_for("vector"),
        "hybrid": _stats_for("hybrid"),
        "top_k": top_k,
    }
    return summary


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Benchmark hybrid search (BM25 vs vector vs hybrid).",
    )
    parser.add_argument(
        "--input",
        required=True,
        help="Path to JSONL file: {query, relevant_doc_ids[]} per line.",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=50,
        help="Maximum number of results to retrieve (default: 50).",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="Optional: write JSON summary to this path.",
    )
    args = parser.parse_args()

    input_path = Path(args.input)
    if not input_path.is_file():
        print(f"Error: input file not found: {input_path}", file=sys.stderr)
        return 1

    try:
        result = run_benchmark(input_path=input_path, top_k=args.top_k)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1

    if "error" in result:
        print(f"Error: {result['error']}", file=sys.stderr)
        return 1

    print(f"Total queries: {result['total_queries']}")
    for strategy in ("bm25", "vector", "hybrid"):
        stats = result[strategy]
        print(
            f"[{strategy}] "
            f"Recall@10={stats['recall']['recall_at_10']}, "
            f"Recall@50={stats['recall']['recall_at_50']}, "
            f"P50={stats['latency_ms']['p50']}ms, "
            f"P95={stats['latency_ms']['p95']}ms, "
            f"P99={stats['latency_ms']['p99']}ms, "
            f"Errors={stats['errors']}"
        )

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2)
        print(f"Summary written to {out_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())

