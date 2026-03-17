# LLM Speculative Decoding (Option C)

**Scope:** General domain backend – `backend/services/llm_inference/client.py`. Opt-in hooks to forward speculative decoding parameters to an OpenAI-compatible API (e.g. vLLM). Behaviour is **provider-dependent**; backends that do not support these fields ignore them (graceful no-op).

---

## 1. What Was Missing / Implemented

- **Before:** The LLM client had no support for speculative decoding; all requests used the same payload shape.
- **Implemented:** End-to-end opt-in support: config (env) → `LLMConfig` → `_build_chat_payload()` → `chat_complete` and `chat_complete_stream` both send optional `speculative_model` when enabled.

---

## 2. Configuration

| Env var | Default | Description |
|--------|--------|-------------|
| `SPECULATIVE_ENABLED` | `0` / off | Set to `1`, `true`, or `yes` to enable forwarding of draft model. |
| `SPECULATIVE_DRAFT_MODEL` | (empty) | Draft model name sent as `speculative_model` in the request body when enabled. |

**Rules:**

- Speculative is **off** by default; no change to existing behaviour unless you set env.
- If `SPECULATIVE_ENABLED` is set but `SPECULATIVE_DRAFT_MODEL` is empty, nothing extra is added to the payload (graceful no-op).
- If both are set, every `chat_complete` and `chat_complete_stream` call includes `"speculative_model": "<draft_model>"` in the JSON body.

---

## 3. Behaviour

- **Client:** Adds `speculative_model` to the `/v1/chat/completions` request body when enabled and draft model is set.
- **Server:** Many OpenAI-compatible servers (including older vLLM) ignore unknown top-level keys, so the request remains valid and behaviour unchanged. Servers that support request-level speculative decoding can use the hint.
- **vLLM note:** vLLM often configures speculative decoding at **server** start (e.g. `--speculative_config '{"model": "draft-125m"}'`). The client-side hook is for environments where request-level hints are supported or for future API evolution.

---

## 4. Code

- **LLMConfig:** `speculative_enabled: bool`, `draft_model: Optional[str]`.
- **load_llm_config():** Reads `SPECULATIVE_ENABLED` and `SPECULATIVE_DRAFT_MODEL`.
- **_build_chat_payload():** Builds base payload; adds `speculative_model` when `cfg.speculative_enabled` and `cfg.draft_model` are set.
- **chat_complete / chat_complete_stream:** Use `_build_chat_payload()` so both paths forward the option.

---

## 5. Tests

- `test_load_llm_config_defaults`: config has `speculative_enabled=False`, `draft_model=None`.
- `test_build_chat_payload_no_speculative`: payload has no `speculative_model`.
- `test_build_chat_payload_with_speculative`: payload has `speculative_model` when enabled and draft set.
- `test_build_chat_payload_speculative_enabled_no_draft`: no `speculative_model` when draft is missing.
- `test_chat_complete_forwards_speculative_when_enabled`: with env set, `chat_complete` sends payload containing `speculative_model`.

Run: `pytest backend/tests/test_llm_client.py -v`

---

## 6. Production

- **Industrial:** Feature is off by default, env-driven, and backward compatible.
- **Safety:** No breaking change; unknown keys are ignored by typical backends.
- **Observability:** Optional: log when speculative is enabled (e.g. in model_router or client) for debugging.
