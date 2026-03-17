# Sprint 7 Phases B–E – Detailed Implementation Plan

**Scope:** Self-consistency (B), Hallucination evaluation (C), Mitigation techniques (D), Monitoring & improvement (E). Production-grade, backward compatible.

---

## Phase B – Self-Consistency (TASK 2.7.2)

### B1 – Core logic
- **Input:** query (or full RAG prompt), hits/sources, n_samples=3 (configurable).
- **Generation:** Call model_router (or generate_answer client) N times with **varying temperature** (e.g. 0.3, 0.5, 0.7) so responses differ. Requires model_router to accept optional `temperature` (and optional `seed`) in POST /api/v1/generate.
- **Claim extraction:** For each response, run citation_verifier-style extract_claims (reuse `extract_claims` from citation_verifier.core) to get list of claim texts per response.
- **Consensus:** Normalize/dedup claims by semantic similarity (e.g. sentence-transformers cosine > 0.85) or by exact normalized text; count how many of N responses support each unique claim; agreement_rate = count/N per claim.
- **Output:** consensus_claims (list of {text, agreement_rate, citation_ids if available}), overall agreement_rate (e.g. mean), optional chosen response (e.g. one with most verified claims or first).

### B2 – API & integration
- **Service:** `backend/services/self_consistency/`: core.py (run_n_samples, consensus_claims, agreement), app.py FastAPI POST /api/v1/self-consistency. Request: query, sources (hits), n_samples, user_tier. Response: consensus_claims, agreement_rate, responses (optional), model_used.
- **Model router change:** Add optional `temperature` and `seed` to GenerateRequest; pass through to llm_inference client.
- **Gateway:** When user_tier is pro/enterprise and header/param `X-Use-Self-Consistency: true` (or query param), optionally call self_consistency instead of single generate, then verify + score the chosen response. (Or keep as separate endpoint for now and document; integration can be minimal.)

### B3 – Tests & doc
- Unit tests with mocked N responses; assert consensus_claims shape and agreement_rate in [0,1].
- Doc: `docs/guides/self-consistency-algorithm.md` – rationale, when to use, formula.

---

## Phase C – Hallucination Evaluation (TASK 2.8.1)

### C1 – Taxonomy & schema
- **Doc:** `docs/architecture/hallucination-taxonomy.md`. Types: 1 False fact, 2 Invented, 3 Extrapolation, 4 Misquote, 5 Contradiction. JSON schema for labeled claim: claim_id, text, type (1–5), is_hallucination, source_verified.

### C2 – Seed dataset
- **Fixture:** `backend/tests/fixtures/hallucination_eval_seed.jsonl`. Each line: response_text, sources, claim_labels (optional), claim_types (optional list per claim, 1–5). Size: ~20–30 rows for CI; expandable to 50–100.

### C3 – Metrics script
- **Script:** `backend/scripts/evaluate_hallucination_baseline.py`. Load JSONL, run citation verifier + hallucination scorer, compute: hallucination rate (fraction unverified/no_citation), P/R/F1 for “hallucination” class, and per-type metrics when type labels present. Output summary JSON/print.

### C4 – Methodology doc
- **Doc:** `docs/guides/hallucination-evaluation-methodology.md`. How to run baseline, how to add labels, how to interpret metrics, target 22% baseline mention.

---

## Phase D – Mitigation Techniques (TASK 2.8.2)

### D1 – Strict source adherence (prompt)
- In `rag_gateway/clients.py` `build_rag_prompt`: add optional strict instruction: “You MUST ONLY state facts explicitly stated in the sources above. Do NOT infer or use background knowledge. If the sources do not support a point, say 'I don't have information about this.' Cite every claim with [N].” Gate by env `RAG_STRICT_SOURCE_ADHERENCE=1` (default 0).

### D2 – Retrieval augmentation
- **top_k:** Already in SearchRequest (top_k). Add env `RAG_TOP_K_DEFAULT=30` and use in gateway when not overridden by request.
- **Query expansion:** Optional. Env `RAG_QUERY_EXPANSION_ENABLED=1`. In clients: generate 2–3 query variants (e.g. via LLM or simple paraphrases), call search for each, merge and dedup hits by url/snippet, then pass to generate. Defer to a minimal implementation: env + comment/stub or single extra query variant for now.

### D3 – Multi-factor confidence (backend)
- **Hallucination scoring response:** Add optional `confidence_level`: "low" | "medium" | "high" from hallucination_score bands (e.g. 0–0.3 high, 0.3–0.6 medium, >0.6 low). Add per-claim `confidence_level` in citation_verifier or in gateway response when returning claims. Schema doc for UI (green/yellow/red).

### D4 – Fallback retrieval-only
- **Gateway:** When `RAG_FALLBACK_TO_SOURCES_WHEN_LOW_CONFIDENCE=1` and (hallucination_score > 0.5 or fraction unverified > 0.3 or len(hits) < 5), return response_type: "sources_only", response: "" or concatenated snippets, citations only; set hallucination_score. Extend SearchResponse with optional response_type.

---

## Phase E – Monitoring & Improvement (TASK 2.8.3)

### E1 – Metrics export
- **Endpoint:** GET /api/v1/metrics or GET /metrics in gateway (or dedicated metrics module). Return JSON: hallucination_rate_rolling (e.g. last 100 queries), verification_coverage (fraction claims verified), claim_count_total. In-memory ring buffer or stub; no Prometheus format required for MVP.

### E2 – User feedback endpoint
- **Endpoint:** POST /api/v1/feedback. Body: query_id, response_accurate: bool, comment (optional). Store to file or DB table; stub storage (e.g. JSONL file under backend/data/feedback.jsonl) for MVP.

### E3 – Alerts & dashboard doc
- **Doc:** `docs/guides/hallucination-monitoring-and-improvement.md`. Recommended alerts (e.g. hallucination rate > 20%), Grafana/Prometheus snippet ideas, continuous improvement (weekly/monthly/quarterly).

---

## Execution order

1. **Phase B** (B1 → B2 → B3)
2. **Phase C** (C1 → C2 → C3 → C4)
3. **Phase D** (D1 → D2 → D3 → D4)
4. **Phase E** (E1 → E2 → E3)

---

## Todo checklist (Phases B–E)

- [x] B1 Self-consistency core (N samples, consensus, agreement)
- [x] B2 Model router temperature; self_consistency API; gateway optional integration
- [x] B3 Tests + self-consistency algorithm doc
- [x] C1 Taxonomy doc + schema
- [x] C2 Seed dataset JSONL
- [x] C3 evaluate_hallucination_baseline.py
- [x] C4 Methodology doc
- [x] D1 Strict prompt (env-gated)
- [x] D2 RAG_TOP_K_DEFAULT; query expansion stub/env
- [x] D3 confidence_level in hallucination response + schema
- [x] D4 Fallback sources_only in gateway
- [x] E1 GET /api/v1/metrics
- [x] E2 POST /api/v1/feedback
- [x] E3 Monitoring doc
