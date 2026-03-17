# Phase A4 – Citation Verifier Evaluation & Algorithm Guide (Detailed Plan)

**Goal:** Production-grade evaluation tooling and documentation for the citation verification pipeline (Sprint 7).

---

## Scope

| # | Deliverable | Details |
|---|--------------|---------|
| A4.1 | **Eval schema + seed fixture** | JSONL schema for labeled examples; small fixture (8–12 rows) for CI and local runs. |
| A4.2 | **Evaluation script** | Load JSONL, run extract_claims + verify (lightweight or enhanced), compare to labels, output P/R/F1 and summary. |
| A4.3 | **Algorithm guide** | Single doc: pipeline steps, scoring formula, env vars, fallbacks, and how to run evaluation. |
| A4.4 | **Tests + plan update** | Unit test for evaluator (fixture-based); mark A4 complete in sprint7-completion-implementation-plan.md. |

---

## A4.1 – JSONL Schema & Fixture

**Schema (one JSON object per line):**

```json
{
  "response_text": "Full LLM response with [1][2] citations.",
  "sources": [
    { "id": 1, "snippet": "Source text...", "title": null, "url": null }
  ],
  "claim_labels": ["verified", "unverified", "no_citation"]
}
```

- **claim_labels**: List in **same order** as `extract_claims(response_text)`. Each element is expected status for that claim. Enables per-claim P/R/F1.

**Fixture location:** `backend/tests/fixtures/citation_verifier_eval.jsonl`

- 8–12 rows covering: verified (substring match), unverified (wrong/missing in snippet), no_citation (missing source id), mixed.

---

## A4.2 – Evaluation Script

**Path:** `backend/scripts/evaluate_citation_verifier.py`

**Behavior:**

1. Parse CLI: `--input` (JSONL path), `--mode` (lightweight | enhanced), `--min-confidence` (default 0.5 lightweight, 0.7 enhanced), `--output` (optional JSON summary path).
2. For each line: parse JSON, extract claims via `extract_claims_enhanced` (or `extract_claims` for reproducibility), build `sources_by_id`, call `verify_claims` or `verify_claims_enhanced` per mode.
3. Align predictions to labels by index (same order). Compute TP/FP/FN: verified vs rest; no_citation and unverified both “negative” for “verified” class, or optionally report per-status metrics.
4. Output: total rows, total claims, Precision, Recall, F1 (for “verified” as positive), optional per-row breakdown. Exit 0 on success.

**Metrics (verified = positive class):**

- TP = claim labeled verified and predicted verified  
- FP = claim labeled unverified/no_citation but predicted verified  
- FN = claim labeled verified but predicted unverified/no_citation  
- P = TP / (TP + FP), R = TP / (TP + FN), F1 = 2*P*R/(P+R)

---

## A4.3 – Algorithm Guide

**Path:** `docs/guides/citation-verification-algorithm.md`

**Sections:**

1. **Overview** – Purpose: check that cited claims are supported by source snippets.
2. **Pipeline** – Extract claims (regex vs spaCy) → fetch snippets by citation id → score each (claim, snippet) → combine → threshold.
3. **Scoring** – Substring (exact or token overlap), optional semantic (cosine), optional NLI (entailment); formula 0.3×sim + 0.3×sub + 0.4×ent when both present; fallbacks when models missing.
4. **Configuration** – Env vars: `CITATION_VERIFIER_MODE`, `CITATION_VERIFIER_USE_SPACY`, `CITATION_VERIFIER_MIN_CONFIDENCE`.
5. **Evaluation** – How to run the evaluation script, schema of the JSONL, interpretation of P/R/F1.

---

## A4.4 – Tests & Checklist

- **Test:** Run evaluator on `backend/tests/fixtures/citation_verifier_eval.jsonl`; assert output contains numeric P, R, F1 and exit 0. Optionally assert F1 within expected range for fixture.
- **Plan doc:** In `sprint7-completion-implementation-plan.md`, set “A4 Evaluation script + algorithm guide doc” to done.

---

## Execution Order

1. A4.1 → A4.2 → A4.3 → A4.4
