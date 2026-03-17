# Hallucination Monitoring and Continuous Improvement (Sprint 7 Phase E)

This document describes recommended monitoring, alerts, and improvement procedures for the RAG citation and hallucination pipeline (TASK 2.8.3).

---

## 1. Metrics (E1)

The gateway exposes **GET /api/v1/metrics** (JSON):

| Metric | Description |
|--------|-------------|
| **hallucination_rate_rolling** | Mean hallucination score over the last N search responses (N ≤ 100). |
| **verification_coverage** | Fraction of claims that were verified (verified_count / total_claims) over the same window. |
| **claim_count_total** | Total claims in the window. |
| **sample_size** | Number of searches in the rolling window. |

- Metrics are in-memory; on restart the window resets. For production, consider exporting to Prometheus or a time-series store.

---

## 2. User feedback (E2)

### General domain (KRE) — Phase 2 production

- **POST /api/kre/feedback** stores “Was this accurate?” for KRE answers:
  - **answerId:** From the KRE search response (`response.answerId`).
  - **response_accurate:** Boolean (thumbs up/down).
  - **comment:** Optional free text (max 2000 chars).
  - **query:** Optional (stored for analysis).
- Storage: MongoDB collection **KREFeedback** (see `models/KREFeedback.ts`).
- UI: **AnswerFeedbackBar** below each KRE answer in General domain; one feedback per user per answer.
- Use for: accuracy rate, NPS aggregation, and continuous improvement (see Phase 2 production plan).

### Python RAG gateway (optional)

**POST /api/v1/feedback** (rag_gateway) stores feedback for RAG pipeline responses:

- **query_id:** From the search response (query_id).
- **response_accurate:** Boolean.
- **comment:** Optional free text (max 2000 chars).

- Storage: append one JSON line per request to a file (default `backend/data/feedback.jsonl`). Override with **RAG_FEEDBACK_PATH**.
- Use for: computing accuracy rate, finding bad queries, and feeding into a continuous improvement loop.

---

## 3. Recommended alerts

- **Hallucination rate > 20%:** `hallucination_rate_rolling` > 0.2. Investigate recent model or prompt changes, retrieval quality, or spike in hard queries.
- **Verification coverage < 90%:** `verification_coverage` < 0.9. May indicate weak retrieval or model drifting from sources.
- **Feedback accuracy drop:** If you aggregate feedback by day/week, alert when “response_accurate” rate falls below a threshold (e.g. 80%).

---

## 4. Grafana / Prometheus (ideas)

- **Scrape:** If you expose Prometheus metrics (e.g. a `/metrics` endpoint in Prometheus format), scrape `hallucination_rate_rolling` and `verification_coverage` as gauges.
- **Dashboard panels:** Time series of hallucination rate and verification coverage; count of search requests; feedback accuracy rate over time.
- **Example query (if using Prometheus):**  
  `rate(rag_search_total[1h])` for request rate; store custom gauges for hallucination_rate and verification_coverage from the JSON endpoint or from a sidecar that polls GET /api/v1/metrics and exports to Prometheus.

---

## 5. Continuous improvement

- **Weekly:** Review GET /api/v1/metrics and feedback file; note trends and outliers.
- **Monthly:** Run the hallucination evaluation script on the seed set and any new labeled data; compare P/R/F1 and per-type metrics to previous runs.
- **Quarterly:** Deep dive on high-hallucination query types; consider prompt tweaks, retrieval expansion, or self-consistency for those flows; update taxonomy or labeling guidelines if needed.

---

## 6. References

- Gateway: `backend/services/rag_gateway/app.py` (GET /api/v1/metrics, POST /api/v1/feedback)
- Plan: `docs/architecture/sprint7-phases-b-through-e-plan.md`
