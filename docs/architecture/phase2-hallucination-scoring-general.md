## General Domain Hallucination Scoring – Phase 2, Sprint 7 (Week 18)

**Scope:** General domain only. This document describes how hallucination scores are derived from citation verification results.

### Inputs

- The scoring layer operates on outputs from the **citation verifier** service:
  - Each claim is represented as:
    - `text: string`
    - `citation_ids: list[int]`
    - `status: "verified" | "unverified" | "no_citation"`
    - `confidence: float` (0–1)

These objects are produced by `backend/services/citation_verifier/app.py` (`ClaimVerification`).

### Scoring Helpers

- Module: `backend/services/hallucination_scoring/core.py`
  - `compute_hallucination_score(claims) -> float`
    - Input: iterable of `{"status": str, "confidence": float, ...}` mappings.
    - Logic:
      - Treat `status in {"unverified", "no_citation"}` as hallucinated.
      - Score:
        \[
          \text{score} =
          \frac{\#(\text{unverified} \cup \text{no\_citation})}
               {\#(\text{all claims})}
        \]
        - `0.0` → all claims verified.
        - `1.0` → all claims unverified or missing citations.
      - If there are no claims, returns `0.0` (no evidence of hallucination).
  - `summarize_claims(claims) -> Mapping[str, object]`
    - Produces:
      - `total_claims`
      - `verified`
      - `unverified`
      - `no_citation`
      - `average_confidence`
      - `hallucination_score` (as defined above).

### API Endpoint (Optional Service)

- Service: `backend/services/hallucination_scoring/app.py`
  - `GET /health` → `{"status": "ok"}`.
  - `POST /api/v1/hallucination-score`
    - Request (`ScoreRequest`):
      - `claims: list[ClaimInput]`, where `ClaimInput` mirrors the citation verifier’s per-claim shape.
    - Response (`ScoreResponse`):
      - `hallucination_score: float`
      - `total_claims: int`
      - `verified: int`
      - `unverified: int`
      - `no_citation: int`
      - `average_confidence: float`

This endpoint makes it easy for other backend components or evaluation scripts to compute hallucination metrics without reimplementing the logic.

### Usage in the Pipeline

1. **Generation:** LLM produces a response with `[N]` citations.
2. **Citation Verification:** Call `/api/v1/verify-citations` to get per-claim `status` and `confidence`.
3. **Hallucination Scoring:** Pass those per-claim objects to `/api/v1/hallucination-score` (or directly to `summarize_claims` in-process).
4. **Downstream Consumption:**
   - Store `hallucination_score` in `query_logs.hallucination_score` (when wiring to DB in a later phase).
   - Use metrics (e.g., overall score, counts) for:
     - UI confidence indicators.
     - Monitoring and evaluation dashboards.

This initial scoring layer is deliberately simple and transparent, providing a baseline hallucination metric that can be refined in later phases with more advanced techniques (self-consistency, NLI, etc.).

