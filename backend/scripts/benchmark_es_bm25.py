#!/usr/bin/env python3
"""
Benchmark Elasticsearch BM25 search performance and recall (Sprint 5 Week 11 – TASK 2.1.1-B).

Input: JSONL file with {query, relevant_doc_ids[]} per line.
Output: Recall@10, Recall@50, latency stats (P50, P95, P99).

Usage:
  PYTHONPATH=<repo_root> python backend/scripts/benchmark_es_bm25.py --input backend/tests/fixtures/es_benchmark_sample.jsonl
  PYTHONPATH=<repo_root> python backend/scripts/benchmark_es_bm25.py --input path/to.jsonl --output results.json --date-range-days 365
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import List

# Ensure we can import from backend
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from backend.services.search_service.retrieval import bm25_search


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


def run_benchmark(
    input_path: str | Path,
    date_range_days: int | None = None,
) -> dict:
    """
    Run BM25 benchmark on queries from JSONL.
    Each line: {"query": "...", "relevant_doc_ids": ["id1", "id2", ...]}
    """
    rows = load_jsonl(input_path)

    latencies: List[float] = []
    recall_10_values: List[float] = []
    recall_50_values: List[float] = []
    total_queries = 0
    errors = 0

    for row in rows:
        query = row.get("query", "").strip()
        if not query:
            continue

        relevant_ids = row.get("relevant_doc_ids", [])
        if not relevant_ids:
            continue

        total_queries += 1

        try:
            start = time.time()
            results = bm25_search(query, limit=50, date_range_days=date_range_days)
            elapsed_ms = (time.time() - start) * 1000
            latencies.append(elapsed_ms)

            retrieved_ids = [r.id for r in results]
            recall_10 = compute_recall_at_k(retrieved_ids, relevant_ids, k=10)
            recall_50 = compute_recall_at_k(retrieved_ids, relevant_ids, k=50)
            recall_10_values.append(recall_10)
            recall_50_values.append(recall_50)

        except Exception as e:
            errors += 1
            print(f"Error on query '{query[:50]}...': {e}", file=sys.stderr)

    if total_queries == 0:
        return {
            "error": "No valid queries found in input",
            "total_queries": 0,
        }

    latencies_sorted = sorted(latencies)
    n = len(latencies_sorted)
    p50 = latencies_sorted[n // 2] if n > 0 else 0.0
    p95 = latencies_sorted[int(n * 0.95)] if n > 1 else latencies_sorted[-1] if n == 1 else 0.0
    p99 = latencies_sorted[int(n * 0.99)] if n > 1 else latencies_sorted[-1] if n == 1 else 0.0

    avg_recall_10 = sum(recall_10_values) / len(recall_10_values) if recall_10_values else 0.0
    avg_recall_50 = sum(recall_50_values) / len(recall_50_values) if recall_50_values else 0.0

    return {
        "total_queries": total_queries,
        "errors": errors,
        "latency_ms": {
            "p50": round(p50, 2),
            "p95": round(p95, 2),
            "p99": round(p99, 2),
            "mean": round(sum(latencies) / len(latencies), 2) if latencies else 0.0,
            "min": round(min(latencies), 2) if latencies else 0.0,
            "max": round(max(latencies), 2) if latencies else 0.0,
        },
        "recall": {
            "recall_at_10": round(avg_recall_10, 4),
            "recall_at_50": round(avg_recall_50, 4),
        },
        "date_range_days": date_range_days,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Benchmark Elasticsearch BM25 search: Recall@K and latency metrics.",
    )
    parser.add_argument(
        "--input",
        required=True,
        help="Path to JSONL file: {query, relevant_doc_ids[]} per line.",
    )
    parser.add_argument(
        "--date-range-days",
        type=int,
        default=None,
        help="Optional: filter by published_date >= (now - N days). Overrides ES_DATE_RANGE_DAYS env.",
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
        result = run_benchmark(
            input_path=input_path,
            date_range_days=args.date_range_days,
        )
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1

    if "error" in result:
        print(f"Error: {result['error']}", file=sys.stderr)
        return 1

    print(f"Queries: {result['total_queries']}, Errors: {result['errors']}")
    print(f"Latency (ms): P50={result['latency_ms']['p50']}, P95={result['latency_ms']['p95']}, P99={result['latency_ms']['p99']}")
    print(f"Recall@10: {result['recall']['recall_at_10']}, Recall@50: {result['recall']['recall_at_50']}")

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2)
        print(f"Summary written to {out_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
