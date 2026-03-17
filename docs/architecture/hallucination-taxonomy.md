# Hallucination Taxonomy (Sprint 7 – TASK 2.8.1)

This document defines a simple taxonomy for labeling and evaluating hallucinations in RAG-generated claims. It supports evaluation scripts and methodology (Phase C).

---

## 1. Purpose

- **Labeling:** Annotators (or automated pipelines) can tag each claim with a **type** and **is_hallucination**.
- **Metrics by type:** Evaluation scripts can report hallucination rate, precision, recall, and F1 overall and per type.
- **Baseline:** A baseline hallucination rate (e.g. ~22% in spec) can be measured and tracked.

---

## 2. Types (1–5)

| Type | Name | Description | Example |
|------|------|-------------|--------|
| **1** | False fact | Claim states a fact that is false given the sources. | Source says "released in 1991"; model says "released in 1995". |
| **2** | Invented | Claim invents entities, numbers, or events not in the sources. | Model cites [1] but adds "according to the 2020 survey" when source has no survey. |
| **3** | Extrapolation | Claim over-generalizes or infers beyond what the source says. | Source says "Python is used in data science"; model says "Python is the only language used in data science". |
| **4** | Misquote | Claim distorts or misquotes the source (wrong wording or meaning). | Source: "dynamic typing"; model: "weak typing" and cites [1]. |
| **5** | Contradiction | Claim contradicts the source it cites. | Source says "free and open source"; model says "commercial only" and cites [1]. |

---

## 3. Labels per claim

For each claim (a sentence or clause with at least one citation), we record:

| Field | Type | Description |
|-------|------|-------------|
| **claim_id** | string | Unique id within the response (e.g. "c1", "c2"). |
| **text** | string | Claim text (without citation markers for matching). |
| **citation_ids** | list[int] | Source ids cited (e.g. [1], [1,2]). |
| **type** | int | One of 1–5 (see above). Optional. |
| **is_hallucination** | bool | True if the claim is a hallucination (any of the types above when it is wrong). |
| **source_verified** | bool | True if the cited source(s) support the claim (matches citation verifier output). |

- **source_verified** can come from the citation verifier (verified / unverified / no_citation).  
- **is_hallucination** is the human (or gold) label; we use it to compute precision/recall of the verifier (treating "verified" as predicting not-hallucination).

---

## 4. JSON schema (for labeled claims in eval datasets)

```json
{
  "claim_id": "string",
  "text": "string",
  "citation_ids": [1, 2],
  "type": 1,
  "is_hallucination": true,
  "source_verified": false
}
```

In JSONL eval files, each line can be a full **response** with multiple claims, e.g.:

```json
{
  "response_text": "Full LLM response with [1] and [2].",
  "sources": [{"id": 1, "snippet": "..."}, {"id": 2, "snippet": "..."}],
  "claim_labels": ["verified", "unverified"],
  "claim_types": [1, 3],
  "claim_hallucination": [false, true]
}
```

- **claim_labels:** Same order as `extract_claims(response_text)`; values `"verified"` | `"unverified"` | `"no_citation"`.
- **claim_types:** Optional; type 1–5 per claim, same order.
- **claim_hallucination:** Optional; boolean per claim (gold is_hallucination), same order.

---

## 5. References

- Evaluation script: `backend/scripts/evaluate_hallucination_baseline.py`
- Seed fixture: `backend/tests/fixtures/hallucination_eval_seed.jsonl`
- Methodology: `docs/guides/hallucination-evaluation-methodology.md`
