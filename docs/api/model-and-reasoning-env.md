# Model and Reasoning Environment Configuration

Devmate supports configurable model IDs for chat (non-general and General/KRE) and for **Thinking/Reasoning** mode. All variables are **optional**; defaults are used when not set.

## Base models (chat and KRE)

Used when the user selects a model and **Thinking is off**.

| Variable | Required | Description | Example / default |
|----------|----------|-------------|-------------------|
| `OPENAI_GPT51_MODEL` | No | OpenAI model for UI "GPT-5.1" | `gpt-3.5-turbo` |
| `OPENAI_GPT52_MODEL` | No | OpenAI model for UI "GPT-5.2" | `gpt-4o` |
| `XAI_GROK4_MODEL` | No | xAI model for UI "Grok 4" | `grok-beta` |
| `XAI_GROK41_MODEL` | No | xAI model for UI "Grok 4.1" | `grok-2` |

- **OpenAI**: Set `OPENAI_API_KEY` for any OpenAI usage. Base model IDs above control which backend model is called when the user picks GPT-5.1 or GPT-5.2.
- **xAI**: Set `XAI_API_KEY` (or provider-specific key) for Grok. `XAI_GROK4_MODEL` / `XAI_GROK41_MODEL` override the default Grok model IDs.

## Reasoning models (Thinking mode)

Used when the user turns **Thinking** on (Perplexity-style toggle). Each provider can use a dedicated reasoning-capable model.

| Variable | Required | Description | Example / default |
|----------|----------|-------------|-------------------|
| `OPENAI_GPT51_REASONING_MODEL` | No | OpenAI reasoning model when user chose GPT-5.1 + Thinking | `o1-mini` |
| `OPENAI_GPT52_REASONING_MODEL` | No | OpenAI reasoning model when user chose GPT-5.2 + Thinking | `o1-mini` |
| `XAI_GROK4_REASONING_MODEL` | No | xAI reasoning model when user chose Grok 4 + Thinking | `grok-2` |
| `XAI_GROK41_REASONING_MODEL` | No | xAI reasoning model when user chose Grok 4.1 + Thinking | `grok-2` |

- **OpenAI**: Reasoning models (e.g. `o1-mini`, `o1`) support longer chain-of-thought; temperature and max tokens are adjusted automatically when Thinking is on.
- **xAI**: Use the same or a dedicated reasoning SKU if available; otherwise the default falls back to the base Grok model.

## KRE (General domain)

- **Non-streaming** (`POST /api/kre/search`): Request body may include `thinkingEnabled: true`. When true, KRE prefers multi-hop reasoning and uses the same reasoning model env vars above via `ModelRouter` (e.g. `OPENAI_GPT52_REASONING_MODEL` or `o1-mini`).
- **Streaming** (`GET /api/kre/search/stream`): Query param `thinkingEnabled=true` has the same effect.
- **Multi-hop**: When `thinkingEnabled` is true, the multi-hop reasoning path is preferred regardless of `KRE_MULTI_HOP_ENABLED`. When off, `KRE_MULTI_HOP_ENABLED` (default: enabled) still controls multi-hop.

## Example `.env` (optional overrides)

```bash
# Base models
OPENAI_GPT51_MODEL=gpt-3.5-turbo
OPENAI_GPT52_MODEL=gpt-4o
XAI_GROK4_MODEL=grok-beta
XAI_GROK41_MODEL=grok-2

# Reasoning (Thinking mode)
OPENAI_GPT51_REASONING_MODEL=o1-mini
OPENAI_GPT52_REASONING_MODEL=o1-mini
XAI_GROK4_REASONING_MODEL=grok-2
XAI_GROK41_REASONING_MODEL=grok-2
```

## Summary

- **Required**: Only the provider API keys (e.g. `OPENAI_API_KEY`, `XAI_API_KEY`) are required to use those providers.
- **Optional**: All model ID variables above are optional; defaults are applied as in the table.
- **Thinking**: With Thinking on, the app uses the reasoning model IDs when set; otherwise it uses the documented defaults (e.g. `o1-mini` for OpenAI, `grok-2` for xAI).

## Manual verification checklist

Use this to confirm model routing and Thinking behavior:

1. **Non-general chat – model selection**
   - Select **GPT-5.2** → send a message → confirm `modelUsed` (e.g. in UI or network/response) is `openai:gpt-5.2` and the configured backend model is called.
   - Select **Grok 4.1** → send a message → confirm `modelUsed` is `xai:grok-4.1` (not GPT-5.1).

2. **Non-general chat – Thinking**
   - With **Thinking off**: send a message; note the model used.
   - With **Thinking on**: same model selected; confirm a reasoning variant is used (e.g. `openai:gpt-5.2-reasoning`) and `modelUsed` reflects it.

3. **General/KRE**
   - In General, turn **Thinking on** and run a search; confirm multi-hop/reasoning behavior if applicable and that the KRE model (e.g. reasoning model when Thinking is on) is used.
   - Optionally call `GET /api/kre/search/stream?query=...&thinkingEnabled=true` and confirm responses and any thinking-related events.

4. **Failover**
   - If a reasoning model fails (e.g. quota), confirm the app tries other reasoning models first, then base models, and that the error message is clear.
