# Citation Verification Algorithm Guide

This document describes how the General Domain citation verifier decides whether each cited claim in an LLM response is supported by the referenced source snippets (Sprint 7, Phase A).

---

## 1. Overview

**Purpose:** Ensure that every claim that cites a source `[N]` is actually supported by the snippet for source `N`. This reduces hallucination and improves trust in RAG answers.

**Inputs:**

- **Response text:** The model output containing sentences with inline citations like `[1]`, `[2]`.
- **Sources:** A list of `{ id, snippet }` (and optionally title, url) keyed by `id`.

**Outputs:**

- For each claim: **status** (`verified` | `unverified` | `no_citation`) and **confidence** in `[0, 1]`.

**Modes:**

- **Lightweight (default):** Regex claim extraction + substring/token-overlap matching only. No extra dependencies.
- **Enhanced:** Optional spaCy sentence segmentation; optional semantic similarity and NLI entailment; combined score with configurable threshold.

---

## 2. Pipeline

1. **Extract claims**  
   From `response_text`, identify sentences that contain at least one `[N]` citation. For each such sentence:
   - Collect citation ids (e.g. `[1][2]` → `[1, 2]`).
   - Strip the citation markers to get the **claim text** used for matching.

2. **Resolve snippets**  
   For each claim, gather the snippets for its `citation_ids` from the provided sources. If a cited id has no source, the claim is marked **no_citation** (confidence 0).

3. **Score each (claim, snippet) pair**  
   For every claim that has at least one snippet:
   - **Lightweight:** Boolean match via substring or token-overlap (see below).
   - **Enhanced:** Substring score + optional semantic score + optional NLI score, then combined (see §4).

4. **Aggregate and threshold**  
   - **Lightweight:** A claim is **verified** if at least one snippet matches and the fraction of matching snippets is ≥ `min_confidence` (default 0.5).
   - **Enhanced:** For each claim, take the **maximum** combined score over its snippets. If that score ≥ `min_confidence` (default 0.7), status is **verified**; otherwise **unverified**.

---

## 3. Claim Extraction

- **Regex (default):** Split on sentence boundaries `.!?`, then for each segment collect `[N]` ids and strip them to get claim text. Only segments that contain at least one `[N]` become claims.
- **Enhanced (optional):** If `CITATION_VERIFIER_USE_SPACY=1` and spaCy is installed, use `en_core_web_sm` to segment by `doc.sents`, then same `[N]` extraction and stripping. Falls back to regex if spaCy is disabled or unavailable.

---

## 4. Scoring (Lightweight vs Enhanced)

### 4.1 Lightweight

- **Match rule:** For each cited snippet, **match** = true if either:
  - The normalized claim text is an exact substring of the normalized snippet, or
  - Token overlap: `|claim_tokens ∩ snippet_tokens| / |claim_tokens| ≥ 0.6`.
- **Confidence:** `(number of snippets that match) / (number of cited snippets)`.
- **Verified:** `confidence ≥ min_confidence` (default 0.5).

### 4.2 Enhanced (substring + optional semantic + NLI)

- **Substring score** (always):  
  - 1.0 if normalized claim is exact substring of normalized snippet.  
  - Else: token overlap ratio `|claim_tokens ∩ snippet_tokens| / |claim_tokens|`, capped at 1.0.

- **Semantic score** (when enhanced mode and sentence-transformers available):  
  - Embed claim and snippet with `all-MiniLM-L6-v2`; cosine similarity; normalized to `[0, 1]`.  
  - If model fails to load or encode, semantic score is treated as unavailable (-1).

- **NLI score** (when enhanced mode and CrossEncoder available):  
  - Cross-encoder scores (snippet, claim) as premise/hypothesis; score normalized to `[0, 1]`.  
  - If model fails, NLI score is treated as unavailable (-1).

- **Combined confidence:**  
  - If both semantic and NLI are available:  
    `0.3×semantic + 0.3×substring + 0.4×NLI`.  
  - If only semantic: `0.5×semantic + 0.5×substring`.  
  - If only NLI: `0.4×NLI + 0.6×substring`.  
  - If neither: substring only.

- **Per-claim score:** Max of the combined confidence over all cited snippets for that claim.

- **Verified:** Per-claim score ≥ `min_confidence` (default 0.7 in enhanced mode).

---

## 5. Configuration (environment)

| Variable | Default | Description |
|----------|---------|-------------|
| `CITATION_VERIFIER_MODE` | `lightweight` | `lightweight` or `enhanced`. |
| `CITATION_VERIFIER_USE_SPACY` | `0` | `1` to use spaCy for sentence segmentation when available. |
| `CITATION_VERIFIER_MIN_CONFIDENCE` | `0.5` (lightweight) / `0.7` (enhanced) | Threshold above which a claim is marked verified. |

The API also accepts `min_confidence` per request; it overrides the env default for that call.

---

## 6. Fallbacks

- If spaCy is enabled but not installed or fails to load → regex extraction is used.
- If `CITATION_VERIFIER_MODE=enhanced` but sentence-transformers or NLI models are missing → enhanced mode still runs with **substring only** (semantic and NLI scores treated as unavailable).
- If a cited source id is missing from the provided sources → status **no_citation**, confidence 0.

---

## 7. Evaluation (P/R/F1)

An evaluation script is provided to measure precision, recall, and F1 on a labeled JSONL set.

**Schema (one JSON object per line):**

```json
{
  "response_text": "Full response with [1] citations.",
  "sources": [{"id": 1, "snippet": "Source text..."}],
  "claim_labels": ["verified", "unverified", "no_citation"]
}
```

- **claim_labels** must be in the **same order** as the claims produced by `extract_claims_enhanced(response_text)`.

**Run:**

```bash
# From repo root
PYTHONPATH=. python backend/scripts/evaluate_citation_verifier.py --input backend/tests/fixtures/citation_verifier_eval.jsonl

# With options
python backend/scripts/evaluate_citation_verifier.py --input path/to.jsonl --mode enhanced --min-confidence 0.7 --output results.json
```

**Metrics:** For the **verified** class: TP/FP/FN, Precision, Recall, F1. The script prints a summary and can write a JSON report to `--output`.

---

## 8. References

- Implementation: `backend/services/citation_verifier/core.py` (extraction, scoring, verify_claims / verify_claims_enhanced).
- API: `backend/services/citation_verifier/app.py` (POST `/api/v1/verify-citations`).
- Sprint 7 spec vs implementation: `docs/architecture/sprint7-spec-vs-implementation-analysis.md`.
- Phase A4 plan: `docs/architecture/sprint7-phase-a4-plan.md`.
