# Sprint 7 Completion – Implementation Plan (Production-Grade)

**Scope:** Implement all missing Sprint 7 items (citation verification full stack, self-consistency, evaluation, mitigation techniques, monitoring) bit by bit, with production quality and backward compatibility.

---

## Principles

- **Backward compatible:** Existing lightweight path remains default; enhanced features are opt-in via env or request params.
- **Layered:** Each phase can be merged and tested independently.
- **Production-grade:** Error handling, timeouts, optional deps (spaCy/sentence-transformers/transformers) with graceful fallback, tests, docs.

---

## Phase A – Citation Verification Upgrade (TASK 2.7.1 full)

Goal: Add spaCy claim extraction (optional), semantic similarity, NLI entailment, combined score formula, and evaluation tooling without breaking existing behavior.

| # | Task | Deliverable | Deps |
|---|------|-------------|------|
| A1 | **Enhanced claim extraction** | Optional spaCy sentence segmentation; extract claims from sentences containing `[N]`. Keep regex path as default when spaCy unavailable or `CITATION_VERIFIER_USE_SPACY=0`. | spacy, en_core_web_sm (optional) |
| A2 | **Semantic similarity** | Embed claim and snippet with sentence-transformers (all-MiniLM-L6-v2); cosine similarity; return score in [0,1]. Use only when `CITATION_VERIFIER_USE_SEMANTIC=1` and model loaded. | sentence-transformers |
| A3 | **NLI entailment** | Use a small NLI model (e.g. cross-encoder or seq-class) to compute entailment score (claim, snippet) → [0,1]. Optional via `CITATION_VERIFIER_USE_NLI=1`. | transformers, torch (optional) |
| A4 | **Combined score & threshold** | When enhanced mode: `confidence = 0.3*similarity + 0.3*substring_score + 0.4*entailment`; threshold 0.7 for "verified". Substring_score: 1.0 if exact substring, else token-overlap ratio (capped). Fallback: current logic when enhanced disabled. | - |
| A5 | **Evaluation script & doc** | Script to run verifier on a small test set (JSONL: response_text, sources, claim_labels); output P/R/F1. Doc: citation verification algorithm guide. | - |

**A4/A5 deliverables (done):** `backend/scripts/evaluate_citation_verifier.py`, `backend/tests/fixtures/citation_verifier_eval.jsonl`, `docs/guides/citation-verification-algorithm.md`, `docs/architecture/sprint7-phase-a4-plan.md`.

**Config:** `CITATION_VERIFIER_MODE=lightweight|enhanced`. Default `lightweight`. When `enhanced`, enable A1–A4 if deps available; else fall back to lightweight per component.

**Files:**  
- `citation_verifier/core.py`: add `extract_claims_enhanced`, `verify_claims_enhanced` (with similarity, NLI, combined score); keep existing functions.  
- `citation_verifier/app.py`: add request param or env to choose mode; call enhanced or lightweight.  
- `scripts/evaluate_citation_verifier.py`: load test set, run verify, compute P/R/F1.  
- `docs/guides/citation-verification-algorithm.md`: algorithm guide.

---

## Phase B – Self-Consistency (TASK 2.7.2)

| # | Task | Deliverable |
|---|------|-------------|
| B1 | **Self-consistency service** | New module or service: input (query, sources, n_samples=3); call model_router N times with varying temperature/seed; collect responses. |
| B2 | **Consensus & agreement** | Extract claims from each response (reuse citation_verifier extract_claims); semantic dedup (similarity > 0.85); count agreement per claim; confidence = count/N. |
| B3 | **API & integration** | POST /api/v1/self-consistency (or internal only); return consensus_claims, confidence_scores, agreement_rate. Gateway: optional call for Pro/Enterprise or when header/param requests it. |
| B4 | **Tests & doc** | Unit tests (mocked N responses); doc: self-consistency algorithm rationale. |

**Files:**  
- `backend/services/self_consistency/` (or under citation_verifier): core logic, FastAPI optional.  
- `rag_gateway`: optional path that calls self-consistency when enabled.

---

## Phase C – Hallucination Evaluation (TASK 2.8.1)

| # | Task | Deliverable |
|---|------|-------------|
| C1 | **Taxonomy & schema** | Doc: hallucination taxonomy (Type 1–5) and JSON schema for labeled claims (claim_id, text, type, is_hallucination, source_verified). |
| C2 | **Seed dataset** | Small seed dataset (e.g. 50–100 labeled response/claim pairs) in JSONL for evaluation; script to load and run verifier + scorer. |
| C3 | **Metrics by type** | Script: compute hallucination rate, P/R/F1 overall and per type (when type labels present). |
| C4 | **Methodology doc** | Reproducible evaluation methodology (how to run baseline, how to add labels). |

**Files:**  
- `docs/architecture/hallucination-taxonomy.md`  
- `backend/scripts/evaluate_hallucination_baseline.py`  
- `backend/tests/fixtures/hallucination_eval_seed.jsonl` (small)

---

## Phase D – Mitigation Techniques (TASK 2.8.2)

| # | Task | Deliverable |
|---|------|-------------|
| D1 | **Strict source adherence (prompt)** | System prompt constant or template in model_router (or gateway): "You MUST ONLY state facts explicitly in the sources. Do NOT infer or use background knowledge. If not in source, say 'I don't have information about this.'" Wire into generation. |
| D2 | **Retrieval augmentation** | Gateway or search_service: configurable top_k (e.g. 30); optional query expansion (e.g. 3–5 query variants, merge results, dedup). Env: RAG_TOP_K, RAG_QUERY_EXPANSION_ENABLED. |
| D3 | **Multi-factor confidence (backend)** | Extend hallucination_scoring or gateway response: per-claim confidence_level (low/medium/high) from verification + (optional) source count, freshness; overall response confidence_level. Schema for UI (green/yellow/red). |
| D4 | **Fallback retrieval-only** | In gateway: when hallucination_score > 0.5 or >30% claims unverified or sources < 5, optionally return response_type: "sources_only" with snippets instead of generated answer. Env: RAG_FALLBACK_TO_SOURCES_WHEN_LOW_CONFIDENCE=1. |

**Files:**  
- Model router or gateway: prompt, top_k, fallback branch.  
- Hallucination scoring: optional confidence_level in response.

---

## Phase E – Monitoring & Improvement (TASK 2.8.3)

| # | Task | Deliverable |
|---|------|-------------|
| E1 | **Metrics export** | Prometheus-style metrics (or simple JSON): hallucination_rate_rolling, verification_coverage, claim_count_total. Endpoint GET /metrics (or /api/v1/metrics) in gateway or dedicated metrics service. |
| E2 | **User feedback endpoint** | POST /api/v1/feedback: body { query_id, response_accurate: bool, optional comment }; store to DB or file for later analysis. |
| E3 | **Alerts & dashboard doc** | Doc: recommended alerts (e.g. hallucination rate > 20%), Grafana/Prometheus snippet, continuous improvement procedures (weekly/monthly/quarterly). |

**Files:**  
- Gateway or new `metrics` module: /metrics, /api/v1/feedback.  
- `docs/guides/hallucination-monitoring-and-improvement.md`

---

## Execution Order

1. **Phase A** (A1 → A2 → A3 → A4 → A5) – Citation verification upgrade.  
2. **Phase B** (B1 → B2 → B3 → B4) – Self-consistency.  
3. **Phase C** (C1 → C2 → C3 → C4) – Evaluation taxonomy, seed data, metrics, methodology.  
4. **Phase D** (D1 → D2 → D3 → D4) – Mitigation techniques.  
5. **Phase E** (E1 → E2 → E3) – Monitoring and feedback.

---

## Todo Checklist (for tracking)

- [x] A1 Enhanced claim extraction (spaCy optional)
- [x] A2 Semantic similarity (sentence-transformers)
- [x] A3 NLI entailment + combined score (wired in app when `CITATION_VERIFIER_MODE=enhanced`)
- [x] A4 Evaluation script + algorithm guide doc
- [x] B1–B4 Self-consistency service + integration + doc
- [x] C1–C4 Taxonomy, seed dataset, metrics script, methodology doc
- [x] D1–D4 Strict prompt, retrieval expansion, confidence level, fallback
- [x] E1–E3 Metrics endpoint, feedback endpoint, monitoring doc
