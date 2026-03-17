## General Domain Citation Verifier – Phase 2, Sprint 7 (Week 17)

**Scope:** General domain only. This document describes the initial citation verification service.

### Service Overview

- Path: `backend/services/citation_verifier`
  - `core.py`: claim extraction and verification logic.
  - `app.py`: FastAPI service exposing the verification endpoint.
- Purpose: Given an LLM response (with `[N]` citations) and a list of sources with snippets, check whether cited claims are grounded in those snippets.

### Data Model

- **Input sources** (`SourceInput`):
  - `id: int` – citation id `[N]` used in the response.
  - `title: string | null`
  - `url: string | null`
  - `snippet: string` – text used for verification.
- **Claims** (`Claim` dataclass in `core.py`):
  - `text: string` – claim sentence with citation markers removed.
  - `citation_ids: list[int]` – list of cited ids in that sentence.

### Claim Extraction

- Function: `extract_claims(response_text: str) -> list[Claim]`
  - Steps:
    1. Split `response_text` into sentences using a simple regex on `.`, `!`, `?`.
    2. For each sentence:
       - Find `[N]` citation markers using regex `\[(\d+)\]`.
       - Remove citation markers from the text for matching.
       - If at least one citation id is present and the cleaned text is non-empty, create a `Claim`.
  - Example:
    - Input: `"Python is very popular[1]. It is used for data science[1][2]!"`
    - Output:
      - `Claim(text="Python is very popular", citation_ids=[1])`
      - `Claim(text="It is used for data science", citation_ids=[1, 2])`

### Verification Logic

- Function: `verify_claims(claims, sources_by_id, min_confidence=0.5) -> list[dict]`
  - `sources_by_id`: `{id: snippet_text}` mapping built from request sources.
  - For each claim:
    - Collect all snippets for its `citation_ids`.
    - If there are no snippets → `status: "no_citation"`, `confidence: 0.0`.
    - Otherwise, for each snippet:
      - `_snippet_matches_claim(claim_text, snippet)`:
        - Normalize both to lowercase and collapse whitespace.
        - If `claim_text` is a substring of `snippet`, accept.
        - Else compute token overlap `|claim_tokens ∩ snippet_tokens| / |claim_tokens|`; if ≥ 0.6, accept.
    - Let `matches` be the number of snippets that match:
      - If `matches == 0`: `status: "unverified"`, `confidence: 0.0`.
      - Else:
        - `confidence = matches / len(snippets)`.
        - `status: "verified"` if `confidence >= min_confidence`, else `"unverified"`.

### API Endpoint

- Service: `backend/services/citation_verifier/app.py`
  - `GET /health` → `{"status": "ok"}`.
  - `POST /api/v1/verify-citations`
    - Request (`VerifyRequest`):
      - `response_text: string` – LLM response containing `[N]` citations.
      - `sources: list[SourceInput]` – id + snippet (plus optional title/url).
      - `min_confidence: float` – threshold in \[0,1] for marking a claim as verified (default 0.5).
    - Response (`VerifyResponse`):
      - `claims: list[ClaimVerification]`:
        - `text: string`
        - `citation_ids: list[int]`
        - `status: "verified" | "unverified" | "no_citation"`
        - `confidence: float`

### Usage

- Downstream services (e.g. model router or a future answer builder) can:
  1. Generate an answer with `[N]` citations.
  2. Call `/api/v1/verify-citations` with that answer and the original retrieval snippets.
  3. Use the per-claim statuses and confidences to:
     - Flag or down-rank hallucinated claims.
     - Compute an overall hallucination score.
     - Surface confidence indicators in the UI.

This implementation is intentionally lightweight and dependency-free (no heavy NLP libraries), while still providing basic citation verification for the general domain.

