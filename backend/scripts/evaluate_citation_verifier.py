#!/usr/bin/env python3
"""
Evaluate citation verifier on a JSONL test set (Sprint 7 Phase A4).

Each line: {"response_text": "...", "sources": [{"id": N, "snippet": "..."}], "claim_labels": ["verified"|"unverified"|"no_citation", ...]}
claim_labels must be in the same order as extract_claims_enhanced(response_text).

Usage:
  PYTHONPATH=<repo_root> python backend/scripts/evaluate_citation_verifier.py --input backend/tests/fixtures/citation_verifier_eval.jsonl
  PYTHONPATH=<repo_root> python backend/scripts/evaluate_citation_verifier.py --input path/to.jsonl --mode enhanced --output results.json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path


def _ensure_env_and_import(mode: str, min_confidence: float | None) -> None:
    os.environ["CITATION_VERIFIER_MODE"] = mode
    if min_confidence is not None:
        os.environ["CITATION_VERIFIER_MIN_CONFIDENCE"] = str(min_confidence)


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


def run_evaluation(
    input_path: str | Path,
    mode: str = "lightweight",
    min_confidence: float | None = None,
) -> dict:
    _ensure_env_and_import(mode, min_confidence)

    from backend.services.citation_verifier.core import (
        VERIFY_MODE_ENHANCED,
        extract_claims_enhanced,
        verify_claims,
        verify_claims_enhanced,
    )

    rows = load_jsonl(input_path)
    default_min = 0.7 if VERIFY_MODE_ENHANCED else 0.5
    th = min_confidence if min_confidence is not None else default_min

    tp = fp = fn = 0
    total_claims = 0
    per_row: list[dict] = []

    for row_idx, row in enumerate(rows):
        response_text = row.get("response_text", "")
        sources_list = row.get("sources", [])
        claim_labels = row.get("claim_labels", [])

        sources_by_id = {s["id"]: s["snippet"] for s in sources_list if "id" in s and "snippet" in s}

        claims = extract_claims_enhanced(response_text)
        if VERIFY_MODE_ENHANCED:
            results = verify_claims_enhanced(
                claims=claims,
                sources_by_id=sources_by_id,
                min_confidence=th,
            )
        else:
            results = verify_claims(
                claims=claims,
                sources_by_id=sources_by_id,
                min_confidence=th,
            )

        pred_statuses = [r["status"] for r in results]

        if len(claim_labels) != len(pred_statuses):
            per_row.append({
                "row": row_idx + 1,
                "error": f"label count {len(claim_labels)} != prediction count {len(pred_statuses)}",
            })
            continue

        for label, pred in zip(claim_labels, pred_statuses):
            total_claims += 1
            label_verified = label == "verified"
            pred_verified = pred == "verified"
            if label_verified and pred_verified:
                tp += 1
            elif label_verified and not pred_verified:
                fn += 1
            elif not label_verified and pred_verified:
                fp += 1

        per_row.append({
            "row": row_idx + 1,
            "claims": len(claims),
            "tp": sum(1 for l, p in zip(claim_labels, pred_statuses) if l == "verified" and p == "verified"),
            "fp": sum(1 for l, p in zip(claim_labels, pred_statuses) if l != "verified" and p == "verified"),
            "fn": sum(1 for l, p in zip(claim_labels, pred_statuses) if l == "verified" and p != "verified"),
        })

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0

    return {
        "mode": mode,
        "min_confidence": th,
        "rows": len(rows),
        "total_claims": total_claims,
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "per_row": per_row,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Evaluate citation verifier on JSONL (response_text, sources, claim_labels).",
    )
    parser.add_argument(
        "--input",
        required=True,
        help="Path to JSONL file (one JSON object per line).",
    )
    parser.add_argument(
        "--mode",
        choices=["lightweight", "enhanced"],
        default="lightweight",
        help="Verifier mode (default: lightweight).",
    )
    parser.add_argument(
        "--min-confidence",
        type=float,
        default=None,
        help="Threshold for verified (default: 0.5 lightweight, 0.7 enhanced).",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="Optional path to write JSON summary.",
    )
    args = parser.parse_args()

    input_path = Path(args.input)
    if not input_path.is_file():
        print(f"Error: input file not found: {input_path}", file=sys.stderr)
        return 1

    try:
        out = run_evaluation(
            input_path=input_path,
            mode=args.mode,
            min_confidence=args.min_confidence,
        )
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1

    print(f"Mode: {out['mode']} (min_confidence={out['min_confidence']})")
    print(f"Rows: {out['rows']}, Total claims: {out['total_claims']}")
    print(f"TP={out['tp']} FP={out['fp']} FN={out['fn']}")
    print(f"Precision: {out['precision']}, Recall: {out['recall']}, F1: {out['f1']}")

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(out, f, indent=2)
        print(f"Summary written to {out_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
