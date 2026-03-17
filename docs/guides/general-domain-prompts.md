## General Domain Prompt Templates – Model Router (Sprint 6 – 2.5.2)

This document describes the **centralized system prompts** used by the
General Domain `model_router` service, and how they relate to the Phase 2
prompting goals (anti-hallucination, clarity, and query-type awareness).

---

### 1. Where prompts live

- Module: `backend/services/model_router/prompts.py`
- Used by: `build_system_prompt(query_type)` in `backend/services/model_router/app.py`
- Query types (`QueryType`):
  - `"simple"`
  - `"reasoning"`
  - `"coding"`

All prompts share a **common safety suffix** that:

- Encourages saying “I don’t know” when information is missing.
- Explicitly discourages guessing and unsupported claims.

---

### 2. Prompt templates

#### 2.1 Simple (default) queries

```text
You are a helpful research assistant for the General domain.
Answer clearly and concisely, using plain language.
If you are unsure or the information is not present in your context, say
"I don't know" and avoid guessing. Prefer concise, factual answers over speculation.
```

Used when:

- Queries are informational but not obviously coding or deep reasoning:
  - e.g. “What is PageRank?”, “Explain Kafka in simple terms.”

#### 2.2 Reasoning-heavy queries

```text
You are a careful reasoning assistant for the General domain.
Think step by step, make your assumptions explicit, and avoid unsupported claims.
If you are unsure or the information is not present in your context, say
"I don't know" and avoid guessing. Prefer concise, factual answers over speculation.
```

Used when:

- Queries include reasoning keywords such as “why”, “how”, “prove”, “derive”:
  - e.g. “Why is the sky blue?”, “Prove the Pythagorean theorem.”

#### 2.3 Coding queries

```text
You are a precise coding assistant for the General domain.
Explain code clearly, include minimal but correct examples, and avoid hallucinating APIs or functions.
If a library or function is unfamiliar or unclear, say so explicitly.
If you are unsure or the information is not present in your context, say
"I don't know" and avoid guessing. Prefer concise, factual answers over speculation.
```

Used when:

- Queries contain coding-related terms (e.g. “python”, “javascript”, “api”, “stack trace”, “error”).
  - e.g. “How to fix this Python error?”, “Explain this stack trace.”

---

### 3. Relationship to Phase 2 spec prompt

The original Phase 2 spec included a very long, highly structured system
prompt. For practicality and maintainability, the implementation here:

- **Condenses** the prompt into:
  - Clear role definition (research, reasoning, coding).
  - Strong anti-hallucination guidance.
  - Query-type specific instructions.
- Keeps prompts **short enough** to be reused across many calls without
overhead, while still enforcing:
  - No guessing.
  - Explicit “I don’t know” when unsupported.
  - Careful reasoning or precise coding help where appropriate.

This aligns with the spec’s intent while remaining production-friendly.

---

### 4. Testing & evolution

- Tests: `backend/tests/test_model_router.py`
  - `test_build_system_prompt_uses_central_prompts` verifies:
    - Each `QueryType` gets the correct role phrase.
    - All prompts contain the shared safety fragment (“avoid guessing”).

Future refinements (Phase 2+):

- Introduce **domain-specific** variants (e.g. finance, legal) using the same
mechanism (`prompts.py`).
- Add simple **A/B flags** to toggle between prompt variants for experiments,
logging which version was used.

