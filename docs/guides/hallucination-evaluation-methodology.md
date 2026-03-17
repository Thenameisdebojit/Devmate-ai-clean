# Hallucination Evaluation Methodology (Sprint 7 Phase C)

This document describes how to run the hallucination baseline, interpret metrics, and add labels for evaluation (TASK 2.8.1).

---

## 1. Goal

- **Measure** hallucination rate and detection performance (precision, recall, F1) on a fixed dataset.
- **Track** a baseline (e.g. target ~22% hallucination rate from spec; improve with mitigations).
- **Support** per-type analysis when claims are labeled with the taxonomy (Type 1–5).

---

## 2. Dataset schema (JSONL)

Each line is a JSON object:

| Field | Required | Description |
|-------|----------|-------------|
| response_text | Yes | LLM response with [N] citations. |
| sources | Yes | List of {id, snippet} (and optional title, url). |
| claim_labels | Yes | Same order as extract_claims: "verified" \| "unverified" \| "no_citation". |
| claim_types | No | Same order: integer 1–5 (see taxonomy). |
| claim_hallucination | No | Same order: bool (gold is_hallucination). |

- **claim_labels** define the expected verification outcome (for citation verifier P/R/F1).
- **claim_hallucination** is the gold label for “is this claim a hallucination?” (for detection P/R/F1).
- If **claim_hallucination** is omitted, we derive gold from labels: `gold_hallucination = (label != "verified")`.

---

## 3. How to run the baseline

From repo root:

```bash
# Default (lightweight verifier)
PYTHONPATH=. python backend/scripts/evaluate_hallucination_baseline.py --input backend/tests/fixtures/hallucination_eval_seed.jsonl

# With output file
PYTHONPATH=. python backend/scripts/evaluate_hallucination_baseline.py --input path/to.jsonl --output results.json

# Enhanced verifier (if deps available)
PYTHONPATH=. python backend/scripts/evaluate_hallucination_baseline.py --input path/to.jsonl --mode enhanced --min-confidence 0.7
```

---

## 4. Metrics

- **Gold hallucination rate:** Fraction of claims that are hallucinations (from labels or claim_hallucination).
- **Pred hallucination rate:** Fraction of claims the verifier marked unverified/no_citation.
- **Hallucination detection:** Treat “hallucination” as positive class.  
  - TP = gold hallucination, pred unverified/no_citation  
  - FP = gold not hallucination, pred unverified  
  - FN = gold hallucination, pred verified  
  - Precision = TP/(TP+FP), Recall = TP/(TP+FN), F1 = 2*P*R/(P+R).
- **Per-type:** When claim_types are present, same P/R/F1 computed per type (1–5).
- **Citation verifier summary:** Precision/Recall/F1 for “verified” class (from citation eval script).

---

## 5. Adding labels

1. Take a response and its sources.
2. Run claim extraction (or use the same logic as the verifier) to get the ordered list of claims.
3. For each claim, set:
   - **claim_labels[i]** = "verified" if the source supports it, "unverified" or "no_citation" otherwise.
   - **claim_hallucination[i]** = true if the claim is a hallucination (false fact, invented, extrapolation, misquote, contradiction).
   - **claim_types[i]** = 1–5 from the taxonomy (optional).
4. Append one JSON line to your JSONL file.

---

## 6. Baseline target

The Sprint 7 spec mentions a **22% baseline hallucination rate** as a reference. Your seed dataset may show a different rate depending on how responses were generated and how labels were defined. Use this methodology to:

- Establish a baseline on your seed set.
- Re-run after adding mitigations (strict prompt, retrieval expansion, self-consistency, fallback).
- Compare per-type metrics to find which hallucination types improve most.

---

## 7. References

- Taxonomy: `docs/architecture/hallucination-taxonomy.md`
- Seed fixture: `backend/tests/fixtures/hallucination_eval_seed.jsonl`
- Script: `backend/scripts/evaluate_hallucination_baseline.py`
