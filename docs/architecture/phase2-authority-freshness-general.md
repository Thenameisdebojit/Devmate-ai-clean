## General Domain Authority & Freshness Scoring – Phase 2, Sprint 5 (Week 12)

**Scope:** General domain only. This document describes how authority and freshness signals are applied on top of the hybrid retrieval results.

### Data Model

- PostgreSQL `documents` table (Phase 1 schema):
  - `authority_score FLOAT` – PageRank-like authority for a document or domain.
  - `last_crawled TIMESTAMP` – Used as a proxy for recency.

These fields are populated by the crawler/document processor and (in future) a dedicated PageRank batch job.

### Components

- **Search service:** `backend/services/search_service`
  - `retrieval.py` – BM25 + vector search + RRF fusion.
  - `scoring.py` – authority & freshness scoring helpers.
- **Authority batch job (skeleton):** `backend/services/authority_pagerank/job.py`
  - Placeholder for a future PageRank computation pipeline.

### Authority Scoring

- Helper: `authority_boost(authority_score: Optional[float]) -> float`
  - Maps `authority_score` in \[0,1] to a multiplicative boost in \[0.5, 1.5]:
    - `0.0 → 0.5` (penalise low-authority)
    - `1.0 → 1.5` (boost high-authority)
  - `None → 1.0` (neutral).
- Lookup: `load_authority_info(urls: Iterable[str]) -> Dict[str, AuthorityInfo]`
  - Fetches `authority_score` and `last_crawled` from `documents` for the given URLs.
  - Uses `DATABASE_URL` DSN, defaulting to the general-domain Postgres instance.

### Freshness Scoring

- Helper: `freshness_multiplier(last_crawled: Optional[datetime], query_type: str) -> float`
  - Exponential decay:
    \[
      F(t) = e^{-\lambda t_\text{days}}, \quad \lambda = \frac{\ln 2}{\text{half\_life}}
    \]
  - Half-life by query type:
    - `news`: 7 days
    - `tech` (default): 180 days
    - `academic`: 365 days
  - Missing `last_crawled` → neutral `0.5`.

### Combined Ranking Score

- Function: `apply_authority_and_freshness(docs: Iterable[RetrievedDocument], query_type: str) -> list[RetrievedDocument]`
  - Input: list of fused `RetrievedDocument` instances (with `fused_score` from RRF).
  - For each document:
    - Look up `authority_score` and `last_crawled` via `load_authority_info`.
    - Compute:
      \[
      S_\text{final} = S_\text{base} \times \text{authority\_boost} \times \text{freshness\_multiplier}
      \]
      where \(S_\text{base}\) is `fused_score` (or `score_bm25` as a fallback).
  - Returns a new list of `RetrievedDocument` with updated `fused_score` and sorted in descending order.

### Integration into `/api/v1/search`

- In `backend/services/search_service/app.py`:
  1. Execute BM25 and vector search.
  2. Fuse results via `rrf_fusion(...)`.
  3. Call `apply_authority_and_freshness(fused, query_type="tech")`.
  4. Return hits to the client with the final scores.

At this stage, query type is fixed to `"tech"`; later phases can plug in a real query classifier to choose `news` / `tech` / `academic` decay profiles.

