# Phase 2 Production Implementation Plan (General Domain)

**Mandatory rules:**  
1. **Rule 1:** Each feature production-grade, end-to-end, wired with frontend, visible.  
2. **Rule 2:** State clearly: *already implemented but not wired/production-grade → completing it* vs *not implemented → implementing from scratch*.  
3. **Rule 3:** End-to-end only, no boilerplate; quality over speed.

**Panel roles:** PM, Product Owner, Scrum Master, Architect, Developer, UI/UX, QA, DevOps, DB Engineer, Business Analyst, Technical Support — each task has acceptance criteria and ownership.

---

## Sprint 1: User Feedback + Retrieval Augmentation (Production Hardening)

### Sprint 1a: In-App “Was this accurate?” Feedback (Partial → Production)

**Rule 2:** Backend exists (Python `POST /api/v1/feedback`). General-domain uses **TS KRE**; feedback was **not wired** in the frontend and no **answerId** in KRE response. We are **completing** it to production-grade and making it **visible** end-to-end.

| # | Task | Owner | Rule 2 | Deliverable | Acceptance |
|---|------|--------|--------|-------------|------------|
| 1.1 | Add `answerId` to KRE response and `KREResponse` type | Dev | Completing: response lacked id for feedback | `lib/kre/types.ts`: optional `answerId`; KREEngine + API route set it (nanoid/uuid) | Frontend can uniquely identify an answer |
| 1.2 | Next.js API route `POST /api/kre/feedback` | Dev | New (KRE uses Next.js, not Python RAG) | Store in MongoDB `KREFeedback` or JSONL; same shape as Python (query_id → answerId, response_accurate, comment) | 201 on success; 400 on bad body; auth required |
| 1.3 | Feedback UI component (thumbs + optional comment) | UI/UX + Dev | Completing: no UI for KRE answers | `AnswerFeedbackBar.tsx`: thumbs up/down, optional text, submit to `/api/kre/feedback` | Visible below each KRE answer; accessible; no layout shift |
| 1.4 | Wire feedback to `KREAnswerDisplay` / `KRESearchPanel` | Dev | Completing | Pass `answerId`, `query` to feedback bar; show after answer | Only when `result.answer` and `result.answerId` exist |
| 1.5 | QA: E2E feedback flow | QA | — | Test: search → see answer → click thumbs → verify stored | Manual or Playwright; doc in runbook |

**Definition of done (Sprint 1a):** User sees “Was this accurate?” with thumbs and optional comment on every KRE answer; submission hits Next.js API and is stored; `answerId` in response.

**Sprint 1a implementation (done):**
- `lib/kre/types.ts`: added `answerId?: string` to `KREResponse`.
- `lib/kre/KREEngine.ts`: `generateAnswerId()` (nanoid); every `KREResponse` now includes `answerId`.
- `models/KREFeedback.ts`: MongoDB model (answerId, userId, query, response_accurate, comment, domain).
- `app/api/kre/feedback/route.ts`: POST body validation; upsert by (answerId, userId); 201/400/401/500.
- `app/components/kre/AnswerFeedbackBar.tsx`: thumbs Yes/No, optional comment, submit to `/api/kre/feedback`, accessible, thank-you state.
- `app/components/kre/KREAnswerDisplay.tsx`: renders `AnswerFeedbackBar` when `answerId` is present.
- `app/components/kre/KRESearchPanel.tsx`: passes `result.answerId` to `KREAnswerDisplay`.
- `docs/guides/hallucination-monitoring-and-improvement.md`: KRE feedback section added.

**QA (1.5):** Manual E2E: run a KRE search in General domain → see answer → see “Was this accurate?” → click Yes or No (optionally add comment) → verify record in MongoDB `KREFeedback` (or check network tab for 200).

---

### Sprint 1b: Retrieval Augmentation (Missing → Production)

**Rule 2:** **Not implemented.** Plan required: (1) larger top_k for complex queries, (2) query expansion (2–4 expanded queries, retrieve each, merge/dedup). We are **implementing from scratch** at production grade.

| # | Task | Owner | Rule 2 | Deliverable | Acceptance |
|---|------|--------|--------|-------------|------------|
| 1.6 | Backend: configurable top_k by query complexity | Dev + Arch | New | Python search_service: optional `top_k` override when e.g. `focus_mode=complex` or query length > threshold; or new param `expand_retrieval` | Retrieval returns up to 30 docs when requested |
| 1.7 | Backend: query expansion (2–4 queries, retrieve each, merge/dedup) | Dev | New | New module or search_service step: call LLM or rule-based to generate 2–4 queries; run retrieval for each; RRF or union + dedup by url/id; return merged list | No regression when disabled; when enabled, more diverse docs |
| 1.8 | Wire expansion to search_service API and RAG gateway | Dev | New | Request param e.g. `expand_query=1` or `top_k=30`; gateway passes through | E2E: expanded path returns more docs when flag set |
| 1.9 | TS KRE: optional “deeper search” or use expanded retrieval for long queries | Dev + PO | New | Config or heuristic in RetrievalOrchestrator / context builder to request more docs or expanded query when query is long or multi-part | Documented; no breaking change for default behavior |
| 1.10 | QA + docs | QA + Dev | — | Test retrieval with expansion; runbook section | Regression tests; runbook updated |

**Definition of done (Sprint 1b):** Complex or long queries can trigger larger top_k and/or query expansion; retrieval returns merged, deduped results; behavior configurable and documented.

**Sprint 1b implementation (done):**
- **Rule 2:** Feature was **not implemented**; implemented from scratch at production grade.
- `backend/services/search_service/query_expansion.py`: rule-based `expand_query_lightweight()` (2–4 variants, no LLM).
- `backend/services/search_service/retrieval.py`: `rrf_fusion_multi()`, `hybrid_search_one_query()`.
- `backend/services/search_service/app.py`: `SearchRequest.expand_query`; when True, effective top_k ≥ 30, variants → hybrid per variant → RRF merge → authority+freshness; cache skipped for expanded path.
- `backend/services/rag_gateway/clients.py`: `search_retrieve(..., expand_query=False)`; when True, sends `expand_query` and `top_k=max(top_k, 30)`.
- `backend/services/rag_gateway/app.py`: `SearchRequest.expand_retrieval`; `use_expansion = RAG_QUERY_EXPANSION_ENABLED or expand_retrieval`.
- Tests: `test_query_expansion.py`, `test_retrieval_rrf_multi.py`, `test_search_service_unit.py` (expand_query path).
- Runbook: `docs/guides/retrieval-augmentation-general-domain.md`.

---

## Sprint 2: Monitoring Stack (Partial → Production)

**Rule 2:** Metrics and alerting are **documented** only; no Prometheus/Grafana/Jaeger/Loki in repo. We are **implementing** export and config so monitoring is reproducible.

| # | Task | Owner | Rule 2 | Deliverable | Acceptance |
|---|------|--------|--------|-------------|------------|
| 2.1 | Prometheus metrics export (Next.js + Python) | DevOps + Dev | New | `/api/kre/metrics` in Prometheus text format or Python rag_gateway `/metrics` | Scrapeable; counters/gauges for requests, latency, errors |
| 2.2 | Prometheus scrape config + sample dashboard JSON | DevOps | New | `monitoring/prometheus.yml`, `monitoring/grafana/dashboards/kre-general.json` (or link) | One-command run possible; dashboard loads |
| 2.3 | Alert rules (draft) for hallucination rate, error rate, latency | DevOps | New | `monitoring/alerts/kre-general.yml` or doc | Documented; optional AlertManager config |
| 2.4 | Runbook update | Tech Support | Completing | Runbook section “Monitoring” with links to dashboards and alerts | Ops can find and use |

**Definition of done (Sprint 2):** Repo contains Prometheus scrape config and at least one Grafana dashboard; alert rules documented or in config.

**Sprint 2 implementation (done):**
- **Rule 2:** Monitoring stack was **documented** only; implemented scrape endpoints and config in repo.
- **Next.js:** `GET /api/kre/metrics/scrape` – Prometheus text format when `ENABLE_PROMETHEUS_SCRAPE=true` (no auth, for internal scrape).
- **Python RAG gateway:** `GET /metrics` – Prometheus exposition format (gauges: `rag_hallucination_rate_rolling`, `rag_verification_coverage`, `rag_claim_count_total`, `rag_metrics_sample_size`).
- **monitoring/prometheus.yml:** Scrape config for `kre-nextjs` and `rag-gateway` jobs.
- **monitoring/grafana/dashboards/kre-general.json:** Dashboard with RAG gauges and KRE latency/errors panels.
- **monitoring/alerts/kre-general.yml:** Alert rules (RAGHallucinationRateHigh, RAGVerificationCoverageLow, KRESearchErrorsHigh).
- **monitoring/README.md:** Quick start and endpoints.
- **docs/deployment/monitoring-runbook.md:** Full monitoring runbook.
- **docs/kre/PRODUCTION_RUNBOOK.md:** Monitoring section updated with links to monitoring stack and runbook.
- **Test:** `test_rag_gateway_prometheus_metrics` for GET /metrics.

---

## Sprint 3: Multimodal – Audio Diarization + Summary (Missing → Production)

**Rule 2:** **Not implemented.** We are **implementing from scratch**.

| # | Task | Owner | Rule 2 | Deliverable | Acceptance |
|---|------|--------|--------|-------------|------------|
| 3.1 | Speaker diarization (pyannote or similar) in audio_processor | Dev | New | Optional step after Whisper: segment by speaker; label “Speaker 1”, “Speaker 2” in chunks | Chunks carry speaker id where available |
| 3.2 | Audio summary (LLM) after transcription | Dev | New | Call model router or LLM with transcript; store 2–3 paragraph summary + optional action items in DB or chunk metadata | Summary stored and retrievable |
| 3.3 | API and storage schema for summary + diarization | DB + Dev | New | Fields or collection for summary, speaker segments | Backward compatible |
| 3.4 | QA + docs | QA | — | Test with sample audio; runbook | E2E test; runbook updated |

**Definition of done (Sprint 3):** Uploaded audio can be transcribed with speaker labels and an LLM-generated summary; data stored and queryable.

**Sprint 3 implementation (done):**
- **Rule 2:** Feature was **not implemented**; implemented from scratch at production grade.
- **Python:** `backend/services/upload_service/diarization.py` – optional pyannote diarization (`HUGGINGFACE_TOKEN`, `pyannote/speaker-diarization-3.1`); `assign_speakers_to_whisper_segments()` merges with Whisper segments.
- **Python:** `backend/services/upload_service/audio_summary.py` – LLM summary + action items via OpenAI (`AUDIO_SUMMARY_MODEL`, default `gpt-4o-mini`); `UPLOAD_AUDIO_SUMMARY_ENABLED` to disable.
- **Python:** `audio_processor.py` – single temp file for Whisper then diarization; chunks include optional `speaker_id`; status stores `summary`, `action_items`, `diarized_segments` (Redis, backward compatible).
- **Next.js:** `GET /api/kre/upload/status/[docId]` – reads Redis (`UPLOAD_STATUS_KEY_PREFIX`); returns status, summary, action_items, diarized_segments.
- **Next.js:** `POST /api/kre/upload/file` – proxies to Python upload service when `UPLOAD_SERVICE_URL` is set.
- **Frontend:** `AudioUploadResultPanel.tsx` – shows summary, action items, and transcript by speaker; `GeneralConnectorsMenu` routes audio files to KRE upload, polls status, displays panel when completed.
- **Docs:** `docs/guides/audio-processing-guide.md` – diarization, summary, env vars, API, frontend flow; optional pyannote install.
- **Test:** `test_image_processor.py` – audio tests updated for (chunks, status_extra) and mocked diarization.

---

## Sprint 4: BEIR, E2E Matrix, Docs (Missing / Partial → Production)

| # | Task | Owner | Rule 2 | Deliverable | Acceptance |
|---|------|--------|--------|-------------|------------|
| 4.1 | BEIR benchmark script | Dev + QA | New | Script runnable on BEIR (or subset); reports NDCG@10 for BM25, vector, hybrid | Reproducible; doc with how to run |
| 4.2 | E2E scenario matrix (50+ cases) | QA + BA | Partial→Complete | Markdown or YAML list of scenarios; automate what’s feasible (Playwright or API tests) | Documented; critical paths automated |
| 4.3 | SLA gates (optional CI step) | DevOps | New | CI job that runs benchmark and fails if P95 or error rate above threshold | Optional; documented |
| 4.4 | BM25 tuning runbook | Dev | Partial→Complete | Short doc: k1/b, how to measure, where to change | Runbook section |
| 4.5 | Phase 2 closure / sign-off doc | PM | Partial→Complete | One-pager: scope, metrics, sign-offs, link to gap analysis | Stored in repo |

**Definition of done (Sprint 4):** BEIR runnable; E2E matrix documented and partially automated; BM25 doc and Phase 2 closure doc in repo.

**Sprint 4 implementation (done):**
- **4.1 BEIR:** `backend/scripts/benchmark_beir_ndcg.py` – NDCG@10 for BM25, vector, hybrid; input JSONL (query, relevant_doc_ids); `docs/guides/beir-benchmark.md` for how to run and BEIR subset.
- **4.2 E2E matrix:** `docs/testing/e2e-scenario-matrix.md` – 57 scenarios (search, feedback, retrieval, upload, audio, crawl, health, auth, performance); critical paths marked for API/Playwright.
- **4.3 SLA gates:** `docs/architecture/phase2-sprint4-sla-gates.md` – optional CI: NDCG threshold, P95 latency, error rate; how to run and gate.
- **4.4 BM25 tuning:** `docs/guides/bm25-tuning-runbook.md` – k1/b, where to change (index vs query), how to measure, workflow.
- **4.5 Phase 2 closure:** `docs/architecture/phase2-closure.md` – scope, rules compliance, deliverables, metrics, sign-off, links to gap analysis.

---

## Execution Order and Batching

- **Batch 1 (this session):** Sprint 1a end-to-end (1.1–1.5): answerId, KRE feedback API, AnswerFeedbackBar, wiring, QA note.
- **Batch 2 (next):** Sprint 1b (1.6–1.10): retrieval augmentation.
- **Batch 3:** Sprint 2 (monitoring).
- **Batch 4:** Sprint 3 (audio).
- **Batch 5:** Sprint 4 (BEIR, E2E, docs).

Nothing is left behind: every item from the “Missing / to implement” list is covered above or explicitly deferred with reason.

---

## Role Checklist (Per Batch)

- **PM:** Scope and sign-off for the batch.
- **Product Owner:** Acceptance criteria and “done” definition.
- **Scrum Master:** Todos and sprint board updated.
- **Architect:** Design for API and data flow (answerId, feedback store).
- **Developer:** Code and unit tests.
- **UI/UX:** Accessible, visible feedback UI; no boilerplate.
- **QA:** Test plan and regression.
- **DevOps:** No infra change in Sprint 1a; ready for Sprint 2.
- **DB Engineer:** Schema for feedback (MongoDB or file).
- **Business Analyst:** Metrics for feedback (e.g. accuracy rate).
- **Technical Support:** Runbook/troubleshooting note.

---

*This plan is the single source of truth for Phase 2 production completion. Each batch will have a detailed todo list before implementation.*
