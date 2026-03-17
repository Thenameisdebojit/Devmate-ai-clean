#!/usr/bin/env python3
# Run document processor consumer from backend root (General Domain RAG Phase 1)
# Usage: from repo root: PYTHONPATH=backend python backend/run_document_processor.py --limit 50
# Or from backend: poetry run python run_document_processor.py --limit 50 (with PYTHONPATH=. or backend)
import sys
import os

_backend = os.path.dirname(os.path.abspath(__file__))
if _backend not in sys.path:
    sys.path.insert(0, _backend)
os.chdir(_backend)

from services.document_processor.consumer import run_consumer

if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=100)
    args = ap.parse_args()
    n = run_consumer(limit=args.limit)
    print(f"Processed {n} documents")
