# Phase 2 Complete Execution – Full Analysis (General Domain)

**Reference:** Phase 2 Complete Execution (Sprints 5–8, Weeks 11–22).  
**Rules:**  
1. **Rule 1:** End-to-end, production-grade, not boilerplate.  
2. **Rule 2:** Industrial-level (docs, tests, runbooks, config, ops).  
3. **Rule 3:** State clearly what is **missing** vs **implemented** (or partial).

**Scope:** General domain only. Stacks: **Python backend** (search_service, model_router, rag_gateway, citation_verifier, hallucination_scoring, self_consistency, upload_service) and **TS KRE** (Next.js `/api/kre/search` → KREEngine, TrustMetricsBar, streaming).

---

## Summary: By the three rules

| Rule | Application |
|------|--------------|
| **Rule 1** | Each feature scored ✅ (E2E in code), ⚠️ (partial / stub), or ❌ (missing). |
| **Rule 2** | Tests, docs, runbooks, config, and ops support noted per deliverable. |
| **Rule 3** | "Missing" and "Partial" called out explicitly; "Implemented" = present and wired. |

---

## SPRINT 5: RETRIEVAL ENGINE MVP (Week 11–13)

*(Same as existing gap analysis; condensed below.)*

| Task | Rule 1 (E2E) | Rule 2 (Industrial) | Rule 3 (Missing vs Implemented) |
|------|--------------|---------------------|----------------------------------|
| **2.1.1** ES BM25, date filter, benchmarks | ✅ | ✅ Tests, benchmark script, doc | **Implemented:** BM25, date filter, benchmarks. **Missing:** AWS 3-node ES in repo; **Partial:** BM25 tuning doc. |
| **2.1.2** Weaviate vector, schema, benchmark | ✅ | ✅ Schema script, benchmark, doc | **Implemented:** vector_search, schema, benchmark. **Missing:** Weaviate K8s/StatefulSet; **Partial:** HNSW tuning in code. |
| **2.1.3** RRF hybrid fusion | ✅ | ✅ Benchmark, doc | **Implemented:** RRF, parallel BM25+vector, single endpoint. |
| **2.2.1** PageRank authority | ✅ | ✅ Job, tests, runbook | **Implemented:** link graph, PageRank job, authority in scoring. |
| **2.2.2** Freshness decay | ✅ | ✅ In scoring.py | **Implemented:** decay, query-type classification, combined score. |
| **2.2.3** Consensus scoring | ✅ | ✅ consensus.py, tests | **Implemented:** lexical + optional semantic, wired in ranking. |
| **2.3.1** Bulk indexing | ✅ | ✅ bulk_index.py, runbook | **Implemented:** dual ES+Weaviate, runbook. 5M/50M = ops run. |
| **2.3.2** Semantic + result cache | ✅ | ✅ semantic_cache, tests, doc | **Implemented:** exact + semantic cache in search flow. |
| **2.3.3** Retrieval benchmarking | ✅ | ✅ Scripts, load test doc | **Implemented:** latency, recall, load. **Missing:** BEIR benchmark. |

---

## SPRINT 6: LLM INFERENCE & MODEL ORCHESTRATION (Week 14–16)

| Task | Rule 1 (E2E) | Rule 2 (Industrial) | Rule 3 (Missing vs Implemented) |
|------|--------------|---------------------|----------------------------------|
| **2.4.1** vLLM client & streaming | ✅ | ✅ Client, streaming, docs | **Implemented:** OpenAI-compatible client, stream. **Missing:** vLLM K8s pod in repo; **Partial:** server deployment in docs/compose only. |
| **2.4.2** Model router | ✅ | ✅ Config, tiers, tests | **Implemented:** query-type routing, config, fallback, endpoints. |
| **2.4.3** SSE streaming | ✅ | ✅ model_router + rag_gateway | **Implemented:** stream endpoints, frontend can consume. |
| **2.5.1** Speculative decoding | ✅ | ✅ Client hooks, tests, doc | **Implemented:** Option C client (speculative_enabled, draft_model). **Partial:** server-side speculative is deployment. |
| **2.5.2** Prompt engineering | ✅ | ✅ Centralized prompts, doc | **Implemented:** query-type prompts, anti-hallucination guidance. |
| **2.5.3** LLM benchmarking | ✅ | ✅ Script, tests, doc | **Implemented:** benchmark_model_router, docs. |
| **2.6.1/2.6.2** Multi-model, failover | ✅ | ✅ Registry, fallback; k8s HPA | **Implemented:** multi-model config, TS fallback, k8s base. **Partial:** Chaos/failover tests not automated in repo. |

---

## SPRINT 7: CITATION VERIFICATION & HALLUCINATION MITIGATION (Week 17–19)

### TASK 2.7.1: Citation Link Verification Pipeline

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Claim extraction (regex + optional spaCy) | ✅ | `citation_verifier/core.py`: `extract_claims`, `extract_claims_enhanced` (spaCy when `CITATION_VERIFIER_USE_SPACY=1`). **Implemented** end-to-end. |
| Citation [N] link extraction | ✅ | `CITATION_PATTERN`, map to source_id. **Implemented.** |
| Verify claim vs snippet (substring) | ✅ | `_snippet_matches_claim`, `_score_substring`. **Implemented.** |
| Semantic similarity (sentence-transformers) | ✅ | `_score_semantic`, all-MiniLM-L6-v2; used in enhanced mode. **Implemented.** |
| NLI/entailment (cross-encoder) | ✅ | `_get_nli_pipeline`, `_score_entailment` (ms-marco or nli-deberta-v3); combined in enhanced. **Implemented.** |
| Combined confidence (0.3 sim + 0.3 sub + 0.4 ent) | ✅ | `_combined_confidence`, threshold 0.7; `verify_claims_enhanced`. **Implemented.** |
| POST /verify-citations (or equivalent) | ✅ | Citation verifier service; rag_gateway calls it after generation. **Implemented.** |
| Citation accuracy evaluation (F1, precision, recall) | ✅ | `evaluate_citation_verifier.py`, tests. **Implemented.** |
| **Rule 2** | ✅ | Tests, evaluation script, env config. |

**Verdict:** **✅ Implemented** (claim extraction, substring + semantic + NLI, combined score, integration, evaluation). **Partial:** Plan mentions “BART NLI”; code uses CrossEncoder (e.g. nli-deberta-v3)—same intent, different model.

---

### TASK 2.7.2: Self-Consistency Checking

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Generate N responses (varying temperature/seed) | ✅ | `self_consistency/core.py`: multiple samples. **Implemented.** |
| Extract claims, find consensus | ✅ | Core logic for consensus claims. **Implemented.** |
| Confidence by agreement rate | ✅ | Agreement-based scoring. **Implemented.** |
| RAG gateway integration (header / user_tier) | ✅ | `rag_gateway/app.py`: `X-Use-Self-Consistency`, pro/enterprise. **Implemented.** |
| **Rule 2** | ✅ | Tests (`test_self_consistency.py`), doc (self-consistency-algorithm). |

**Verdict:** **✅ Implemented** end-to-end. **Partial:** Plan’s “3x cost, use for high-stakes only” is product policy; code supports selective use via header/tier.

---

### TASK 2.8.1: Hallucination Evaluation (Dataset, Baseline, Taxonomy)

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Taxonomy (Type 1–5: false fact, invented, extrapolation, misquote, contradiction) | ⚠️ | Described in plan; code does not label by type. **Partial:** evaluation script and scoring are claim-level, not type-level. |
| 1000-query eval dataset / 10K labeled claims | ⚠️ | Seed data: `fixtures/hallucination_eval_seed.jsonl`; script: `evaluate_hallucination_baseline.py`. **Partial:** dataset size and full labeling process are operational. |
| Baseline measurement (e.g. 22%) | ✅ | Script computes hallucination rate from verification results. **Implemented.** |
| Root cause / mitigation mapping | ⚠️ | Doc (e.g. sprint7 plans); not encoded as code. **Partial.** |

**Verdict:** **✅** Baseline measurement and evaluation script. **⚠️ Partial:** No in-code taxonomy; dataset scale and type-level metrics are doc/ops.

---

### TASK 2.8.2: Hallucination Mitigation Techniques

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Technique 1: Strict source adherence (prompt) | ✅ | Model router prompts enforce “only use sources,” “don’t infer.” **Implemented.** |
| Technique 1: Token-level masking / constraint decoding | ❌ | Plan: “Guided Decoding library,” penalize non-source tokens. **Missing** in repo. |
| Technique 2: Retrieval augmentation (top 30, query expansion) | ❌ | Plan: expand to 30 docs, query expansion. Code: fixed top_k (e.g. 20), no query expansion. **Missing.** |
| Technique 3: Citation verification | ✅ | Implemented (2.7.1). **Implemented.** |
| Technique 4: Self-consistency | ✅ | Implemented (2.7.2). **Implemented.** |
| Technique 5: Confidence scoring (per-claim, green/yellow/red) | ✅ | `hallucination_scoring` confidence_level; UI: TrustMetricsBar, ConfidenceBar, confidenceLevel. **Implemented.** |
| Technique 6: Fallback to retrieval-only (sources-only) | ✅ | `RAG_FALLBACK_TO_SOURCES_WHEN_LOW_CONFIDENCE` in rag_gateway; returns source snippets when low confidence. **Implemented.** |

**Verdict:** **✅** 1 (prompt), 3, 4, 5, 6 implemented. **❌ Missing:** Token-level masking; **❌ Missing:** Retrieval augmentation (query expansion, top 30).

---

### TASK 2.8.3: Hallucination Monitoring & Continuous Improvement

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Metrics (rolling hallucination rate, verification coverage) | ✅ | `rag_gateway`: GET `/api/v1/metrics` (hallucination_rate_rolling, verification_coverage, etc.). **Implemented.** |
| Alerts (e.g. rate >20%, coverage <90%) | ⚠️ | Doc: `hallucination-monitoring-and-improvement.md` describes alerts; no Prometheus/AlertManager in repo. **Partial.** |
| Grafana / Prometheus dashboard | ❌ | Doc suggests exposing metrics; no Prometheus/Grafana/Jaeger/Loki manifests in repo. **Missing.** |
| User feedback “Was this accurate?” | ✅ | POST `/api/v1/feedback` (query_id, response_accurate, comment); file storage (RAG_FEEDBACK_PATH). **Implemented.** |
| Weekly/monthly improvement process | ⚠️ | Documented in guide; not automated in repo. **Partial.** |

**Verdict:** **✅** Metrics endpoint and feedback API. **⚠️ Partial:** Alerting and process only in docs. **❌ Missing:** Full monitoring stack (Prometheus/Grafana/Jaeger/Loki) in repo.

---

### TASK 2.9.1: PDF Document Processing Pipeline

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Upload, virus scan, S3 (MinIO) | ✅ | `upload_service`: store, virus_scan optional. **Implemented.** |
| PyMuPDF text extraction | ✅ | `pdf_processor.py`: fitz, extract text. **Implemented.** |
| OCR (Tesseract) for low-text pages | ✅ | `_run_ocr_on_page`, `get_pages_needing_ocr`, `extract_text_with_ocr`. **Implemented.** |
| Structure preservation (headings, Markdown) | ✅ | `pdf_structure.py`: `extract_structured_markdown`, font-size → headings. **Implemented.** |
| Table extraction (Markdown tables) | ✅ | `pdf_structure.py`: `extract_tables_markdown` (pdfplumber). **Implemented.** |
| Chunking, embedding, index (Weaviate/crawler chunks) | ✅ | Processor pushes to `kre-general:crawler:chunks`. **Implemented.** |
| Quality checks (min content, max pages) | ✅ | MIN_CONTENT_LENGTH, MAX_PAGES, sanity. **Implemented.** |
| **Rule 2** | ✅ | Tests (test_pdf_structure, test_upload_service), docs. |

**Verdict:** **✅ Implemented** end-to-end (no Table Transformer vision model; pdfplumber used instead—plan’s “Table Transformer” is optional enhancement).

---

### TASK 2.9.2: Image Processing & Vision

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Image upload, validation, storage | ✅ | upload_service, validators, MinIO. **Implemented.** |
| Vision description (chart, diagram, screenshot) | ✅ | `image_processor.py`: `_describe_image_with_vision` (OpenAI vision API). **Implemented.** |
| Embedding & indexing | ✅ | Chunk pushed to crawler:chunks. **Implemented.** |
| Plan: Qwen2-VL | ⚠️ | Plan specifies Qwen2-VL; code uses OpenAI vision API. **Partial:** same capability, different provider. |

**Verdict:** **✅ Implemented** (vision-based description and indexing). **⚠️ Partial:** Provider is OpenAI, not Qwen2-VL.

---

### TASK 2.9.3: Audio Processing & Transcription

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Audio upload, validation, storage | ✅ | upload_service, validators. **Implemented.** |
| Transcription (Whisper) | ✅ | `audio_processor.py`: `_transcribe_with_whisper` (OpenAI Whisper API). **Implemented.** |
| Chunking by time (e.g. 30s) | ✅ | `_chunk_transcript_by_time`, CHUNK_DURATION_SEC. **Implemented.** |
| Segments with timestamps | ✅ | Whisper `verbose_json`, `timestamp_granularities=["segment"]`. **Implemented.** |
| Speaker diarization (pyannote) | ❌ | Plan: “Speaker 1 said X, Speaker 2 said Y.” **Missing** in repo. |
| LLM summary of audio | ❌ | Plan: “Generate summary, action items.” **Missing** in repo. |

**Verdict:** **✅** Upload, Whisper transcription, time-based chunking, timestamps. **❌ Missing:** Diarization and audio summary.

---

## SPRINT 8: INTEGRATION, PERFORMANCE, BETA & LAUNCH PREP (Week 20–22)

### TASK 2.10.1: End-to-End Integration Testing

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Full pipeline: Query → Retrieval → LLM → Citations → User | ✅ | rag_gateway + search_service + model_router + citation_verifier + hallucination_scoring. **Implemented.** |
| Scenario tests (factual, reasoning, file-based, streaming, error) | ⚠️ | test_rag_gateway, test_upload_service; E2E test_upload_search_cite (env-gated). **Partial:** 50+ scenario matrix not in repo; E2E is one flow. |
| Cross-service latency targets | ⚠️ | Doc/benchmarks; no automated SLA assertion in CI. **Partial.** |

**Verdict:** **✅** Pipeline integrated. **⚠️ Partial:** Broader scenario matrix and SLA gates not in repo.

---

### TASK 2.10.2: Performance Optimization & Load Testing

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Load test script (concurrent requests) | ✅ | `scripts/load/benchmark_search_service.py`, retrieval-load-benchmarking doc. **Implemented.** |
| LLM benchmark | ✅ | benchmark_model_router. **Implemented.** |
| 1000 concurrent, 1 hr, P95 targets | ⚠️ | Scripts support it; no 1000-concurrent run config in repo. **Partial.** |
| Stress test / HPA trigger | ⚠️ | k8s HPA defined; no automated stress test in repo. **Partial.** |

**Verdict:** **✅** Load and LLM benchmarks. **⚠️ Partial:** Large-scale and stress scenarios are run/ops.

---

### TASK 2.10.3: Monitoring & Alerting Setup

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Prometheus / Grafana / Jaeger / Loki / AlertManager | ❌ | Not in repo. PRODUCTION_RUNBOOK mentions Prometheus/Grafana; no manifests. **Missing.** |
| Dashboards (ops, product, business) | ❌ | Described in plan; no dashboard definitions in repo. **Missing.** |
| Alert rules (critical, warning) | ⚠️ | Doc (hallucination-monitoring-and-improvement, runbook). **Partial.** |
| Runbooks for incidents | ✅ | `docs/kre/PRODUCTION_RUNBOOK.md`, `docs/deployment/option-b-infra-runbook.md`. **Implemented.** |
| On-call / PagerDuty | ❌ | Process only; no config in repo. **Missing.** |

**Verdict:** **✅** Runbooks. **⚠️ Partial:** Alert ideas in docs. **❌ Missing:** Full monitoring stack and dashboard definitions in repo.

---

### TASK 2.11.1 & 2.11.2: Beta Recruitment, Feedback Collection

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| In-app feedback (thumbs up/down, comment) | ⚠️ | Backend: POST `/api/v1/feedback`. Frontend: no KRE-specific “Was this accurate?” on answer bubble in repo. **Partial:** API done; UI may be generic or elsewhere. |
| Feedback storage (e.g. JSONL) | ✅ | RAG_FEEDBACK_PATH, append to file. **Implemented.** |
| Beta program (1000 users, Slack, onboarding) | ❌ | Process/marketing; not code. **N/A for codebase.** |
| NPS / weekly survey analysis | ❌ | No survey or NPS aggregation code in repo. **Missing.** |

**Verdict:** **✅** Feedback API and storage. **⚠️ Partial:** In-app feedback UI on KRE answers. **❌** NPS/survey tooling not in repo.

---

### TASK 2.12.1 & 2.12.2 & 2.12.3: Production Readiness, GA Launch, Phase 2 Closure

| Plan item | Status | Notes (Rule 1 / 2 / 3) |
|-----------|--------|-------------------------|
| Pre-launch checklist (performance, quality, ops, security, docs) | ✅ | `docs/kre/PRODUCTION_CHECKLIST.md`, option-b runbook. **Implemented** as docs. |
| Security (HTTPS, JWT, rate limit, validation, secrets) | ✅ | App-level and doc; no full security audit in repo. **Implemented** to extent in code/docs. |
| GA launch sequence / comms | ❌ | Process; not code. **N/A.** |
| Phase 2 closure doc / sign-off | ⚠️ | This analysis; no formal “Phase 2 closure” doc in repo. **Partial.** |

**Verdict:** **✅** Checklist and runbooks. **⚠️ Partial:** Formal closure/sign-off doc.

---

## Consolidated: Rule 1 / 2 / 3 Summary

| Feature area | Rule 1 (E2E) | Rule 2 (Industrial) | Rule 3 (state missing vs implemented) |
|--------------|--------------|---------------------|----------------------------------------|
| Hybrid retrieval (ES + Weaviate + RRF) | ✅ | ✅ | Implemented. Missing: BEIR; ES/Weaviate K8s. |
| Authority + freshness + consensus | ✅ | ✅ | Implemented. |
| Caching (semantic + exact) | ✅ | ✅ | Implemented. |
| Bulk indexing | ✅ | ✅ | Implemented. |
| Model router + streaming | ✅ | ✅ | Implemented. |
| Speculative decoding (client) | ✅ | ✅ | Implemented. |
| Citation verification (claims, semantic, NLI, combined) | ✅ | ✅ | Implemented. |
| Self-consistency | ✅ | ✅ | Implemented. |
| Hallucination scoring + fallback (sources-only) | ✅ | ✅ | Implemented. |
| Confidence scoring (UI: TrustMetricsBar, levels) | ✅ | ✅ | Implemented. |
| PDF (extract, OCR, structure, tables) | ✅ | ✅ | Implemented. |
| Image (vision description, index) | ✅ | ✅ | Implemented (OpenAI vision; plan said Qwen2-VL). |
| Audio (Whisper, chunk by time) | ✅ | ✅ | Implemented. Missing: diarization, summary. |
| Metrics + feedback API | ✅ | ✅ | Implemented. |
| Token-level masking | ❌ | — | **Missing.** |
| Query expansion / retrieval augmentation | ❌ | — | **Missing.** |
| Full monitoring stack (Prometheus/Grafana/Jaeger/Loki) | ❌ | — | **Missing.** |
| BEIR benchmark | ❌ | — | **Missing.** |
| Kong API Gateway | ❌ | — | **Missing** (nginx in compose). |
| ES/Weaviate K8s StatefulSets | ❌ | — | **Missing.** |
| In-app “Was this accurate?” on KRE answer | ⚠️ | — | **Partial** (backend only). |
| Speaker diarization + audio summary | ❌ | — | **Missing.** |

---

# MISSING / TO IMPLEMENT IN UPCOMING SESSION

Items to add or complete so that the general domain matches the Phase 2 full plan and the three rules. Ordered by impact.

## 1. Infrastructure / Ops (Rule 2 – industrial)

- **BEIR benchmark**  
  - Add script (or pipeline) to run BEIR evaluation (e.g. NDCG@10) for BM25, vector, and hybrid; document results.  
  - **Missing today:** No BEIR run in repo.

- **Elasticsearch / Weaviate on K8s**  
  - Add optional K8s manifests (e.g. StatefulSet or Helm notes) for ES and Weaviate so production cluster topology is in repo.  
  - **Missing today:** Only app deployment in k8s/base; ES/Weaviate are compose/docs.

- **Monitoring stack**  
  - Add Prometheus scrape config, Grafana dashboard JSON (or links), and optional Jaeger/Loki/AlertManager config so monitoring is reproducible.  
  - **Missing today:** Only described in runbooks.

- **Kong API Gateway (optional)**  
  - If plan is to use Kong instead of nginx, add Kong config or doc the migration.  
  - **Missing today:** nginx in compose; Kong not in repo.

## 2. Hallucination mitigation (Rule 1 – E2E)

- **Token-level masking / constraint decoding**  
  - Plan: “Guided Decoding,” penalize non-source tokens.  
  - **Missing today:** Not in code; implement only if product requires it (latency/quality trade-off).

- **Retrieval augmentation**  
  - Top-K: support larger top_k (e.g. 30) for “complex” queries.  
  - Query expansion: generate 2–4 expanded queries, retrieve for each, merge/dedup.  
  - **Missing today:** Fixed top_k, no query expansion.

## 3. Multimodal / audio (Rule 1 – E2E)

- **Speaker diarization**  
  - Plan: “Speaker 1 said X, Speaker 2 said Y” (e.g. pyannote).  
  - **Missing today:** Not in audio_processor.

- **Audio summary**  
  - Plan: LLM summary and/or action items for audio.  
  - **Missing today:** Not in repo.

## 4. Monitoring & feedback (Rule 2 – industrial)

- **In-app feedback on KRE answer**  
  - “Was this accurate?” (thumbs + optional comment) on the KRE answer bubble, posting to POST `/api/v1/feedback`.  
  - **Partial today:** Backend exists; ensure UI is wired in general-domain KRE.

- **NPS / survey aggregation**  
  - If beta/GA process requires NPS or survey metrics, add small script or job to aggregate feedback (e.g. from RAG_FEEDBACK_PATH or DB).  
  - **Missing today:** No NPS/survey code.

## 5. Testing & quality (Rule 2 – industrial)

- **E2E scenario matrix**  
  - Add or document 50+ scenarios (factual, reasoning, file, streaming, error handling) and, where possible, automate in CI.  
  - **Partial today:** Single E2E upload→search flow; rag_gateway tests.

- **SLA gates**  
  - Optional: CI step that fails if P95 or error rate exceeds thresholds (e.g. from benchmark output).  
  - **Missing today:** Not in repo.

## 6. Documentation (Rule 2 – industrial)

- **BM25 tuning**  
  - Short doc or runbook section on k1/b tuning and how to measure impact.  
  - **Partial today:** Defaults only.

- **Phase 2 closure / sign-off**  
  - One-page “Phase 2 completion” doc: scope, metrics, sign-offs, known gaps (this analysis).  
  - **Partial today:** This analysis serves as the gap doc; formal sign-off doc can be added.

---

## Quick reference: ✅ vs ❌ vs ⚠️

- **✅** = Implemented end-to-end in code, with tests/docs/config where applicable (Rules 1 & 2).  
- **⚠️** = Partially implemented or only in docs/process (e.g. alerts, stress tests, provider difference).  
- **❌** = Not in repo or not implemented (explicitly in “Missing / to implement” above).

---

*Document generated to align Phase 2 Complete Execution (Sprints 5–8) with the codebase and the three rules (E2E production-grade, industrial-level support, clear missing vs implemented).*
