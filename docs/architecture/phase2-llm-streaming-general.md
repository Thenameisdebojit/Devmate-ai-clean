## General Domain LLM Streaming & Prompting – Phase 2, Sprint 6 (Week 15)

**Scope:** General domain only. This document describes the initial streaming generation pipeline and prompt usage.

### LLM Client Streaming Helper

- Module: `backend/services/llm_inference/client.py`
  - `chat_complete_stream(messages, model=None, temperature=0.7, max_tokens=512)`
    - Reads configuration from `LLM_API_BASE`, `LLM_API_KEY`, `LLM_MODEL`.
    - Sends a `POST` to `{LLM_API_BASE}/v1/chat/completions` with `stream: true`.
    - Iterates over `aiter_lines()` from the HTTP response.
    - Handles OpenAI/vLLM style streaming where each line is `data: {json}` and terminates with `[DONE]`.
    - For each chunk, extracts `choices[0].delta.content` and yields non-empty content fragments as strings.

This function is responsible only for interacting with the LLM provider; it does not implement SSE formatting itself.

### Model Router Streaming Endpoint

- Service: `backend/services/model_router/app.py`
  - New endpoint: `POST /api/v1/generate/stream`
    - Request: same `GenerateRequest` as non-streaming endpoint (`/api/v1/generate`):
      - `query: string`
      - `sources: list[object] | null` (unused in Week 15)
      - `user_tier: "free" | "pro" | "enterprise"`
      - `preferred_model: string | null`
    - Flow:
      1. Classify query type: `classify_query(query) -> "simple" | "reasoning" | "coding"`.
      2. Select model: `select_model(query_type, user_tier, preferred_model)`.
      3. Build messages:
         - System: `build_system_prompt(query_type)` (see below).
         - User: the raw `query`.
      4. Call `chat_complete_stream(messages, model=model_name)`.
      5. Wrap the resulting async token stream into an SSE `StreamingResponse`.

- SSE formatting:
  - Response media type: `text/event-stream`
  - Headers: `Cache-Control: no-cache`, `X-Accel-Buffering: no`.
  - For each token from `chat_complete_stream`, the router yields:
    - `data: {"type": "token", "content": "<token>"}\n\n`
  - When the stream completes, it yields:
    - `data: {"type": "done"}\n\n`

Frontend clients can consume this using the browser `EventSource` API or an equivalent SSE client, appending `content` values as they arrive.

### Prompt Usage (Query-Type Aware)

- Helper: `build_system_prompt(query_type: QueryType) -> str`
  - For `"coding"`:
    - Emphasises precise explanations and avoiding hallucinated APIs.
  - For `"reasoning"`:
    - Encourages step-by-step reasoning and avoidance of unsupported claims.
  - For `"simple"`:
    - Uses a general “helpful research assistant for the General domain” prompt.
- Both `/api/v1/generate` (non-streaming) and `/api/v1/generate/stream` use the same prompt helper, ensuring consistent behaviour between modes.

### Summary

- The LLM client now supports both non-streaming (`chat_complete`) and streaming (`chat_complete_stream`) chat completions.
- The model router exposes:
  - `/api/v1/generate` for non-streaming responses.
  - `/api/v1/generate/stream` for SSE-based token streaming.
- Prompting is query-type-aware, improving output quality without changing the external API contract for the general domain.

