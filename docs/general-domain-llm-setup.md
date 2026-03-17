# General Domain Search – LLM Provider Setup

General domain search (KRE) needs **at least one LLM provider** to generate answers, summaries, and research-style text. Configure one or more of the following.

## 1. OpenAI (recommended)

- **Env:** `OPENAI_API_KEY`
- **Usage:** Answers, summaries, citations, and research-style generation.
- **Optional:** `OPENAI_GPT52_MODEL` (default: `gpt-4o`), `OPENAI_GPT51_REASONING_MODEL` / `OPENAI_GPT52_REASONING_MODEL` (e.g. `o1-mini`) when “Thinking” is on.

Add to `.env.local`:

```env
OPENAI_API_KEY=sk-your-openai-key
# Optional: OPENAI_GPT52_MODEL=gpt-4o-mini
```

## 2. Google Gemini

- **Env:** `GEMINI_API_KEY`
- **Usage:** Same as OpenAI; used for text/summary generation and fallback.

```env
GEMINI_API_KEY=your-gemini-key
```

## 3. Anthropic (Claude)

- **Env:** `ANTHROPIC_API_KEY`
- **Usage:** Same as OpenAI/Gemini for answers, summaries, and research.
- **Optional:** `ANTHROPIC_DEFAULT_MODEL` (default: `claude-sonnet-4-20250514`).

```env
ANTHROPIC_API_KEY=your-anthropic-key
# Optional: ANTHROPIC_DEFAULT_MODEL=claude-sonnet-4-20250514
```

## 4. vLLM (self-hosted)

- **Env:** `VLLM_ENABLED=true`, `VLLM_URL`
- **Usage:** Self-hosted models (e.g. Llama) for generation when enabled.
- **Optional:** `VLLM_MODEL`, `VLLM_TIMEOUT`

```env
VLLM_ENABLED=true
VLLM_URL=http://localhost:8000
# Optional: VLLM_MODEL=meta-llama/Llama-3.3-70B-Instruct
```

## Summary

| Provider   | Env vars                          | Purpose                          |
|-----------|------------------------------------|----------------------------------|
| OpenAI    | `OPENAI_API_KEY`                  | GPT answers, summaries, research |
| Gemini    | `GEMINI_API_KEY`                  | Same as OpenAI                   |
| Anthropic | `ANTHROPIC_API_KEY`               | Claude answers, summaries        |
| vLLM      | `VLLM_ENABLED=true`, `VLLM_URL`   | Self-hosted model generation     |

- **At least one** of the above must be set for General search to return generated text.
- If multiple are set, the app uses model routing and fallbacks (e.g. try primary, then fall back to another provider on failure).
- For web-backed answers, also configure **TAVILY_API_KEY** or **BRAVE_API_KEY** (see KRE/config and discover docs).

After changing env vars, restart the Next.js app (e.g. `npm run dev` or your start script).
