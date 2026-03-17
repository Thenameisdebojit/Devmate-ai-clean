## General Domain LLM Inference & Model Routing – Phase 2, Sprint 6 (Week 14)

**Scope:** General domain only. This document describes the initial LLM inference client and model router services.

### Components

- **LLM Inference Client:** `backend/services/llm_inference`
  - `client.py`
    - Reads configuration from environment:
      - `LLM_API_BASE` (default `http://localhost:8000`)
      - `LLM_API_KEY` (optional)
      - `LLM_MODEL` (default `llama-3.3-70b`)
      - `LLM_TIMEOUT_SECONDS` (default `30`)
    - Exposes `chat_complete(messages, model=None, temperature=0.7, max_tokens=512) -> str`:
      - Sends a `POST` to `{LLM_API_BASE}/v1/chat/completions` (OpenAI-compatible / vLLM).
      - Non-streaming (for Week 14); returns the first choice’s `message.content` as a string.

- **Model Router Service:** `backend/services/model_router`
  - `app.py` – FastAPI service:
    - `GET /health`: basic liveness check.
    - `POST /api/v1/generate`:
      - Request body:
        - `query: string` – required.
        - `sources: list[object] | null` – placeholder for retrieved context (unused in Week 14).
        - `user_tier: "free" | "pro" | "enterprise"` – defaults to `"free"`.
        - `preferred_model: string | null` – optional override.
      - Response body:
        - `model_used: string`
        - `query_type: "simple" | "reasoning" | "coding"`
        - `output: string` – generated answer text.
      - Flow:
        1. Classify query via `classify_query(query)`:
           - `"coding"` if query mentions code/tech terms (e.g., `python`, `javascript`, `api`).
           - `"reasoning"` if it contains terms like `why`, `how`, `prove`, `derive`.
           - Otherwise `"simple"`.
        2. Select model via `select_model(query_type, user_tier, preferred_model)`:
           - Routes are defined in-memory (can be moved to config later):
             - `llama-3.3-70b`: handles `simple` and `coding` for all tiers.
             - `deepseek-r1`: handles `reasoning` for `pro` and `enterprise`.
           - `preferred_model` overrides routing when provided.
        3. Build messages:
           - System: generic “helpful research assistant for the General domain.”
           - User: the provided `query`.
        4. Call `chat_complete(...)` from the LLM inference client with the selected model.
        5. Return `GenerateResponse` with `model_used`, `query_type`, and `output`.

### Design Notes

- The LLM client is **provider-agnostic**:
  - Any OpenAI-compatible or vLLM server can be used by adjusting `LLM_API_BASE`, `LLM_API_KEY`, and `LLM_MODEL`.
- The model router isolates:
  - Query-type classification and routing policy.
  - LLM invocation, which remains in `llm_inference.client`.
- Streaming:
  - Week 14 implements only non-streaming generation.
  - Streaming (SSE) will be added in later weeks (Phase 2, Sprint 6 Week 15+).

