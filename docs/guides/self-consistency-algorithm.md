# Self-Consistency Algorithm (Sprint 7 Phase B)

This document describes the self-consistency pipeline used to improve reliability of RAG answers by generating multiple responses and deriving consensus (TASK 2.7.2).

---

## 1. Purpose

- **Reduce variance:** A single LLM sample can be wrong or inconsistent. By generating N answers with different sampling (temperature), we get a distribution of responses.
- **Consensus as confidence:** Claims that appear in several of the N responses are more likely to be stable and supported; claims that appear in only one can be flagged as low agreement.
- **Selective use:** Intended for higher-stakes or Pro/Enterprise flows where latency and cost of N generations are acceptable.

---

## 2. Pipeline

1. **Input:** User query, retrieved hits (sources), `n_samples` (default 3), `user_tier`.
2. **Prompt:** Build the same RAG prompt as the main pipeline (sources + question, cite with [1], [2], etc.).
3. **N generations:** Call the model router N times with the same prompt and **varying temperature** (e.g. 0.2, 0.5, 0.8 for N=3) so responses differ.
4. **Claim extraction:** For each response, run the same claim extraction as the citation verifier (regex-based: split on sentences, extract segments that contain `[N]`, strip citations to get claim text).
5. **Deduplication:** Normalize claim text (lowercase, collapse whitespace). Treat two claims as the same if their normalized text is identical.
6. **Agreement:** For each unique claim, count in how many of the N responses it appeared.  
   - **agreement_rate(claim)** = (number of responses containing that claim) / N.  
   - **support_count** = number of responses containing that claim.
7. **Output:** List of consensus claims with `text`, `agreement_rate`, `support_count`; overall **agreement_rate** (mean of per-claim agreement rates, or 0 if no claims).

---

## 3. When to use

- **Pro/Enterprise + header:** When the RAG gateway receives `X-Use-Self-Consistency: true` and `user_tier` is `pro` or `enterprise`, the gateway can call the self-consistency service and use one of the N responses (e.g. the first) for the rest of the pipeline (citation verification, hallucination score).
- **Standalone API:** POST `/api/v1/self-consistency` with `query`, `sources`, `n_samples`, `user_tier` returns consensus claims and agreement rate without running verification.

---

## 4. Configuration

- **n_samples:** Default 3; max 10. Higher N improves stability but increases latency and cost.
- **Temperatures:** Spread in [0.2, 0.9] so responses differ (e.g. 0.2, 0.5, 0.8 for N=3).
- **Model router:** Must support optional `temperature` on POST `/api/v1/generate` (Sprint 7 Phase B).

---

## 5. References

- Implementation: `backend/services/self_consistency/core.py`, `app.py`
- Gateway integration: `backend/services/rag_gateway/app.py` (header `X-Use-Self-Consistency`), `clients.py` (`call_self_consistency`)
- Plan: `docs/architecture/sprint7-phases-b-through-e-plan.md`
