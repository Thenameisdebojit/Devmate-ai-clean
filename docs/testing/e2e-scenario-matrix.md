# E2E Scenario Matrix (Phase 2 Sprint 4.2)

This document lists **50+ end-to-end scenarios** for the General domain KRE and related features. Critical paths are marked for automation (Playwright or API tests).

## 1. KRE Search – Basic

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 1 | User submits a short query, receives text answer with citations | general | API + Playwright | Core path |
| 2 | User submits a long query (>200 chars), receives answer | general | API | Query length |
| 3 | User submits query with special characters, receives valid response | general | API | Sanitization |
| 4 | User submits empty query, receives validation error | general | API | Validation |
| 5 | User submits query in another language, receives answer (if supported) | general | API | i18n |
| 6 | User gets streaming response; tokens appear incrementally | general | API | Streaming |
| 7 | User cancels request mid-stream; connection closes cleanly | general | API | Abort |
| 8 | Two concurrent searches return correct separate answers | general | API | Concurrency |
| 9 | Search returns answer with at least one citation when sources exist | general | API | Citations |
| 10 | Search returns confidence score in response | general | API | Metadata |

## 2. KRE Search – Quality & Safety

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 11 | Answer stays within cited context (no obvious hallucination on spot-check) | general | Manual / sampling | Hallucination |
| 12 | NLI verification score present when enabled | general | API | Verification |
| 13 | Hallucination score present in response/metadata when enabled | general | API | Metrics |
| 14 | Low-confidence answer is flagged or marked in UI | general | API + Playwright | Confidence |
| 15 | Sensitive content (PII) is not echoed in answer | general | Manual | Safety |
| 16 | Answer length is reasonable (not truncated mid-sentence for normal queries) | general | API | Length |
| 17 | Follow-up questions are suggested when returned | general | API | Followups |
| 18 | Model selector changes model and answer style/content differs | general | Playwright | Model switch |
| 19 | Rate limit applied after N free requests | general | API | Rate limit |
| 20 | Error response (5xx) returns structured error, no stack trace to client | general | API | Errors |

## 3. Feedback & Analytics

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 21 | User clicks "Was this accurate?" Yes; feedback stored and confirm shown | general | API + Playwright | Feedback |
| 22 | User clicks No and submits optional comment; stored correctly | general | API | Feedback |
| 23 | Same answerId cannot submit duplicate feedback (idempotent) | general | API | Idempotency |
| 24 | Feedback bar visible only when answerId present | general | Playwright | UI |
| 25 | Analytics/hallucination tracking record is created when enabled | general | API | Analytics |

## 4. Retrieval & Indexing

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 26 | BM25 search returns results for keyword-heavy query | general | API / script | BM25 |
| 27 | Vector search returns results for semantic query | general | API / script | Vector |
| 28 | Hybrid (BM25 + vector + RRF) returns merged ranking | general | API / script | Hybrid |
| 29 | Query expansion increases recall when enabled | general | API | Expansion |
| 30 | New document indexed appears in search within expected TTL | general | Manual / script | Indexing |
| 31 | Cache hit returns same answer for same query (semantic cache) | general | API | Cache |
| 32 | Pagination / top_k change returns different number of sources | general | API | top_k |

## 5. Upload & Multimodal

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 33 | PDF upload (via RAG or General upload) completes and is processable | general | API | PDF |
| 34 | Image upload is accepted and caption/description available | general | API | Image |
| 35 | Audio upload returns doc_id and status 202 | general | API | Audio upload |
| 36 | Audio status poll returns completed with summary and diarized_segments | general | API | Audio Sprint 3 |
| 37 | Frontend shows audio summary and transcript by speaker after completion | general | Playwright | Audio UI |
| 38 | File type validation rejects disallowed types with 400 | general | API | Validation |
| 39 | Large file rejected when over size limit | general | API | Limits |
| 40 | Upload service unavailable; Next.js returns 503 for audio upload | general | API | Proxy |

## 6. Crawl & Ingest

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 41 | Admin triggers crawl; crawl ID returned and status endpoint shows progress | general | API | Crawl |
| 42 | Crawl completes; new pages appear in search | general | Manual / script | Crawl E2E |
| 43 | Crawl respects rate limit and domain allowlist | general | API / config | Safety |
| 44 | Chunks from crawl have correct domain and doc_type | general | API / DB | Schema |

## 7. Health & Operations

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 45 | Health endpoint returns 200 and component status (Redis, etc.) | general | API | Health |
| 46 | Metrics endpoint returns Prometheus format when enabled | general | API | Metrics |
| 47 | KRE health degrades when Redis down (no crash) | general | API | Resilience |
| 48 | Search still works when cache unavailable (degraded) | general | API | Fallback |

## 8. Auth & Access

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 49 | Unauthenticated request to protected route returns 401 | general | API | Auth |
| 50 | Super-user can upload to RAG; non–super-user gets 403 | general | API | RAG upload |
| 51 | Feedback requires auth where configured | general | API | Feedback auth |
| 52 | Rate limit is per user or per IP as configured | general | API | Rate limit |

## 9. Regression & Performance

| # | Scenario | Domain | Automation | Notes |
|---|----------|--------|------------|--------|
| 53 | P95 search latency under threshold (e.g. 5s) for normal load | general | Script / CI | SLA |
| 54 | BEIR benchmark NDCG@10 above baseline when run | general | Script | BEIR |
| 55 | No regression in recall@10 on fixture set after code change | general | Script | Recall |
| 56 | Frontend loads without console errors on main flows | general | Playwright | Console |
| 57 | Mobile viewport: search input and results usable | general | Playwright | Responsive |

## Automation Summary

- **API:** 1–10, 11–20 (partial), 21–25, 26–32, 33–40, 41–44, 45–48, 49–52, 53–55.
- **Playwright:** 1, 11–14, 18, 21–24, 37, 56–57.
- **Manual / sampling:** 11, 15, 30, 42.

Critical path: **1, 2, 9, 21, 35, 36, 37, 45** (search, feedback, audio E2E, health). Prioritize these for CI.
