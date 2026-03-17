#!/usr/bin/env python3
"""
Evaluate hallucination baseline on a labeled JSONL (Sprint 7 Phase C).

Each line: response_text, sources, claim_labels, optional claim_types, claim_hallucination.
Runs citation verifier + hallucination score; computes hallucination rate, P/R/F1 for
hallucination detection, and per-type metrics when claim_types present.

Usage:
  PYTHONPATH=<repo_root> python backend/scripts/evaluate_hallucination_baseline.py --input backend/tests/fixtures/hallucination_eval_seed.jsonl
  PYTHONPATH=<repo_root> python backend/scripts/evaluate_hallucination_baseline.py --input path/to.jsonl --output results.json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import defaultdict
from pathlib import Path

# Reuse citation verifier evaluation loader and verifier
from backend.scripts.evaluate_citation_verifier import load_jsonl, run_evaluation as run_citation_eval
from backend.services.hallucination_scoring.core import compute_hallucination_score, summarize_claims


def run_hallucination_evaluation(
    input_path: str | Path,
    mode: str = "lightweight",
    min_confidence: float | None = None,
) -> dict:
    """
    Run citation verifier on each row; compute hallucination score and detection metrics.
    When claim_hallucination is present, treat it as gold; pred_hallucination = (status != 'verified').
    """
    # Get citation verifier results (per-claim status)
    citation_out = run_citation_eval(
        input_path=input_path,
        mode=mode,
        min_confidence=min_confidence,
    )

    rows = load_jsonl(input_path)
    total_claims = 0
    tp = fp = fn = tn = 0
    by_type: dict[int, list[tuple[bool, bool]]] = defaultdict(list)  # type -> [(gold_hall, pred_hall), ...]

    from backend.services.citation_verifier.core import (
        VERIFY_MODE_ENHANCED,
        extract_claims_enhanced,
        verify_claims,
        verify_claims_enhanced,
    )

    for row_idx, row in enumerate(rows):
        response_text = row.get("response_text", "")
        sources_list = row.get("sources", [])
        claim_labels = row.get("claim_labels", [])
        claim_types = row.get("claim_types", [])
        claim_hallucination = row.get("claim_hallucination", [])

        sources_by_id = {s["id"]: s["snippet"] for s in sources_list if "id" in s and "snippet" in s}
        claims = extract_claims_enhanced(response_text)
        th = min_confidence if min_confidence is not None else (0.7 if VERIFY_MODE_ENHANCED else 0.5)
        if VERIFY_MODE_ENHANCED:
            results = verify_claims_enhanced(claims=claims, sources_by_id=sources_by_id, min_confidence=th)
        else:
            results = verify_claims(claims=claims, sources_by_id=sources_by_id, min_confidence=th)

        pred_statuses = [r["status"] for r in results]
        if len(claim_labels) != len(pred_statuses):
            continue

        for i, (label, pred) in enumerate(zip(claim_labels, pred_statuses)):
            gold_hall = claim_hallucination[i] if i < len(claim_hallucination) else (label != "verified")
            pred_hall = pred != "verified"
            total_claims += 1
            if gold_hall and pred_hall:
                tp += 1
            elif gold_hall and not pred_hall:
                fn += 1
            elif not gold_hall and pred_hall:
                fp += 1
            else:
                tn += 1
            if i < len(claim_types):
                by_type[claim_types[i]].append((gold_hall, pred_hall))

    # Hallucination rate (from predictions)
    pred_hall_rate = (tp + fp) / total_claims if total_claims else 0.0
    gold_hall_rate = (tp + fn) / total_claims if total_claims else 0.0

    precision_h = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall_h = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1_h = 2 * precision_h * recall_h / (precision_h + recall_h) if (precision_h + recall_h) > 0 else 0.0

    per_type_metrics = {}
    for t, pairs in by_type.items():
        if not pairs:
            continue
        tp_t = sum(1 for g, p in pairs if g and p)
        fp_t = sum(1 for g, p in pairs if not g and p)
        fn_t = sum(1 for g, p in pairs if g and not p)
        p_t = tp_t / (tp_t + fp_t) if (tp_t + fp_t) > 0 else 0.0
        r_t = tp_t / (tp_t + fn_t) if (tp_t + fn_t) > 0 else 0.0
        f1_t = 2 * p_t * r_t / (p_t + r_t) if (p_t + r_t) > 0 else 0.0
        per_type_metrics[int(t)] = {"precision": round(p_t, 4), "recall": round(r_t, 4), "f1": round(f1_t, 4), "n": len(pairs)}

    return {
        "mode": mode,
        "rows": len(rows),
        "total_claims": total_claims,
        "gold_hallucination_rate": round(gold_hall_rate, 4),
        "pred_hallucination_rate": round(pred_hall_rate, 4),
        "hallucination_detection": {
            "tp": tp, "fp": fp, "fn": fn, "tn": tn,
            "precision": round(precision_h, 4),
            "recall": round(recall_h, 4),
            "f1": round(f1_h, 4),
        },
        "per_type": per_type_metrics,
        "citation_verifier_summary": {
            "precision": citation_out["precision"],
            "recall": citation_out["recall"],
            "f1": citation_out["f1"],
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate hallucination baseline on JSONL.")
    parser.add_argument("--input", required=True, help="Path to JSONL (response_text, sources, claim_labels, optional claim_types, claim_hallucination).")
    parser.add_argument("--mode", choices=["lightweight", "enhanced"], default="lightweight")
    parser.add_argument("--min-confidence", type=float, default=None)
    parser.add_argument("--output", default=None, help="Optional path to write JSON summary.")
    args = parser.parse_args()

    input_path = Path(args.input)
    if not input_path.is_file():
        print(f"Error: input file not found: {input_path}", file=sys.stderr)
        return 1

    os.environ["CITATION_VERIFIER_MODE"] = args.mode
    if args.min_confidence is not None:
        os.environ["CITATION_VERIFIER_MIN_CONFIDENCE"] = str(args.min_confidence)

    try:
        out = run_hallucination_evaluation(
            input_path=input_path,
            mode=args.mode,
            min_confidence=args.min_confidence,
        )
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1

    print(f"Rows: {out['rows']}, Total claims: {out['total_claims']}")
    print(f"Gold hallucination rate: {out['gold_hallucination_rate']}, Pred: {out['pred_hallucination_rate']}")
    det = out["hallucination_detection"]
    print(f"Detection P/R/F1: {det['precision']} / {det['recall']} / {det['f1']}")
    if out.get("per_type"):
        print("Per-type:", out["per_type"])

    if args.output:
        with open(Path(args.output), "w", encoding="utf-8") as f:
            json.dump(out, f, indent=2)
        print(f"Wrote {args.output}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
