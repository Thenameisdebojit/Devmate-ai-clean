# Option C – LLM Extras (Speculative Decoding) Completion Summary

**Goal:** Implement Option C end-to-end, production-grade, per the three rules. Option B was completed first; then Option C.

---

## Rules Applied

1. **End-to-end, production-grade:** Config (env) → `LLMConfig` → `_build_chat_payload()` → both `chat_complete` and `chat_complete_stream` send the same payload shape; optional `speculative_model` is included when enabled. No breaking change; backends that ignore the key behave as before.
2. **Industrial-level:** Env-driven, off by default, documented, unit and integration tests.
3. **Clarity:** Before: no speculative decoding in the client. Implemented: opt-in hooks (SPECULATIVE_ENABLED, SPECULATIVE_DRAFT_MODEL) that forward `speculative_model` in the request body; behaviour is provider-dependent (graceful no-op if unsupported).

---

## Delivered

| Item | Location | Notes |
|------|----------|--------|
| **LLMConfig** | `backend/services/llm_inference/client.py` | Added `speculative_enabled: bool = False`, `draft_model: Optional[str] = None`. |
| **load_llm_config()** | Same | Reads `SPECULATIVE_ENABLED` (bool) and `SPECULATIVE_DRAFT_MODEL` (str or None). |
| **_build_chat_payload()** | Same | New helper; builds base payload; adds `speculative_model` when `cfg.speculative_enabled` and `cfg.draft_model` are set. |
| **chat_complete** | Same | Uses `_build_chat_payload()` (fixed: was still using inline payload). |
| **chat_complete_stream** | Same | Already used `_build_chat_payload()`. |
| **Tests** | `backend/tests/test_llm_client.py` | test_load_llm_config_defaults (speculative defaults); test_build_chat_payload_* (3); test_chat_complete_forwards_speculative_when_enabled (integration). |
| **Docs** | `docs/guides/llm-speculative-decoding.md` | Config, behaviour, code, tests, production notes. |

---

## Usage

- **Enable:** `SPECULATIVE_ENABLED=1` and `SPECULATIVE_DRAFT_MODEL=draft-125m` (or your draft model name).
- **Disable:** Omit or set `SPECULATIVE_ENABLED=0` (default).
- **Backend:** Request body may include `"speculative_model": "draft-125m"`; providers that support it can use it; others ignore it.

---

## Option A → B → C Status

- **Option A:** Phase 3 product features (trust metrics E2E, citation UX, error state, docs) – complete.
- **Option B:** Infra/ops (K8s, ES/Weaviate config, CI, runbook) – complete.
- **Option C:** LLM extras (speculative decoding hooks) – complete.
