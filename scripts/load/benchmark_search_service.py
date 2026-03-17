#!/usr/bin/env python3
from __future__ import annotations

"""
Retrieval load/latency harness for General Domain search (Sprint 5 – TASK 2.3.3).

Issues concurrent POST /api/v1/search requests to either:
- search_service (direct), or
- rag_gateway (end-to-end RAG entrypoint),

and records latency percentiles (P50/P95/P99), mean/min/max, and error rate.

Usage examples:

  PYTHONPATH=<repo_root> python scripts/load/benchmark_search_service.py \
    --base-url http://localhost:8001 \
    --endpoint /api/v1/search \
    --queries-file scripts/load/sample_queries.txt \
    --concurrency 10 \
    --total-requests 200

  PYTHONPATH=<repo_root> python scripts/load/benchmark_search_service.py \
    --base-url http://localhost:8010 \
    --endpoint /api/v1/search \
    --queries "machine learning" "latest AI news" \
    --concurrency 5 \
    --total-requests 100 \
    --output results.json
"""

import argparse
import asyncio
import json
import random
import time
from pathlib import Path
from typing import List, Optional

import httpx


def load_queries(queries: Optional[List[str]], queries_file: Optional[str]) -> List[str]:
    if queries and len(queries) > 0:
        return [q.strip() for q in queries if q.strip()]
    if not queries_file:
        raise ValueError("Either --queries or --queries-file must be provided")
    path = Path(queries_file)
    if not path.is_file():
        raise FileNotFoundError(f"queries_file not found: {path}")
    items: List[str] = []
    with path.open(encoding="utf-8") as f:
        for line in f:
            q = line.strip()
            if q:
                items.append(q)
    if not items:
        raise ValueError("No queries found in queries_file")
    return items


async def worker(
    client: httpx.AsyncClient,
    url: str,
    queries: List[str],
    total_requests: int,
    results_latencies: List[float],
    errors_counter: List[int],
    top_k: int,
) -> None:
    for _ in range(total_requests):
        query = random.choice(queries)
        payload = {"query": query, "top_k": top_k}
        start = time.perf_counter()
        try:
            resp = await client.post(url, json=payload)
            elapsed_ms = (time.perf_counter() - start) * 1000.0
            if resp.status_code != 200:
                errors_counter[0] += 1
            else:
                results_latencies.append(elapsed_ms)
        except Exception:
            errors_counter[0] += 1


async def run_load_test(
    base_url: str,
    endpoint: str,
    queries: List[str],
    concurrency: int,
    total_requests: int,
    top_k: int,
) -> dict:
    url = f"{base_url.rstrip('/')}{endpoint}"
    latencies: List[float] = []
    errors = [0]

    requests_per_worker = max(1, total_requests // concurrency)
    remainder = total_requests % concurrency
    per_worker_counts = [requests_per_worker] * concurrency
    for i in range(remainder):
        per_worker_counts[i] += 1

    async with httpx.AsyncClient(timeout=30.0) as client:
        tasks = [
            worker(client, url, queries, per_worker_counts[i], latencies, errors, top_k)
            for i in range(concurrency)
        ]
        start = time.perf_counter()
        await asyncio.gather(*tasks)
        total_elapsed = time.perf_counter() - start

    success_count = len(latencies)
    error_count = errors[0]
    total = success_count + error_count

    latencies_sorted = sorted(latencies)
    n = len(latencies_sorted)
    if n > 0:
        p50 = latencies_sorted[n // 2]
        p95 = latencies_sorted[int(n * 0.95) - 1 if n > 1 else 0]
        p99 = latencies_sorted[int(n * 0.99) - 1 if n > 1 else 0]
        mean = sum(latencies_sorted) / n
        min_v = latencies_sorted[0]
        max_v = latencies_sorted[-1]
    else:
        p50 = p95 = p99 = mean = min_v = max_v = 0.0

    return {
        "base_url": base_url,
        "endpoint": endpoint,
        "concurrency": concurrency,
        "total_requests": total,
        "successes": success_count,
        "errors": error_count,
        "duration_seconds": round(total_elapsed, 3),
        "throughput_rps": round(total / total_elapsed, 2) if total_elapsed > 0 else 0.0,
        "latency_ms": {
            "p50": round(p50, 2),
            "p95": round(p95, 2),
            "p99": round(p99, 2),
            "mean": round(mean, 2),
            "min": round(min_v, 2),
            "max": round(max_v, 2),
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Load/latency benchmark for General Domain /api/v1/search.",
    )
    parser.add_argument(
        "--base-url",
        required=True,
        help="Base URL of the service (e.g. http://localhost:8001 or http://localhost:8010).",
    )
    parser.add_argument(
        "--endpoint",
        default="/api/v1/search",
        help="Search endpoint path (default: /api/v1/search).",
    )
    parser.add_argument(
        "--queries",
        nargs="*",
        help="Inline queries to sample from (mutually exclusive with --queries-file).",
    )
    parser.add_argument(
        "--queries-file",
        help="Path to a text file with one query per line.",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=10,
        help="Number of concurrent workers (default: 10).",
    )
    parser.add_argument(
        "--total-requests",
        type=int,
        default=100,
        help="Total number of requests to send across all workers (default: 100).",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=20,
        help="top_k value to send in search requests (default: 20).",
    )
    parser.add_argument(
        "--output",
        help="Optional path to write JSON summary.",
    )
    args = parser.parse_args()

    try:
        queries = load_queries(args.queries, args.queries_file)
        result = asyncio.run(
            run_load_test(
                base_url=args.base_url,
                endpoint=args.endpoint,
                queries=queries,
                concurrency=args.concurrency,
                total_requests=args.total_requests,
                top_k=args.top_k,
            )
        )
    except Exception as exc:
        print(f"Error: {exc}")
        return 1

    print(json.dumps(result, indent=2))

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(result, indent=2), encoding="utf-8")
        print(f"Summary written to {out_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

