from __future__ import annotations

"""
LLM inference client for General Domain (Phase 2 – Sprint 6, Week 14).

Talks to an OpenAI-compatible /v1/chat/completions endpoint (vLLM or external).
"""

import os
from dataclasses import dataclass
from typing import Any, List, Mapping, Optional

import httpx


def _env_bool(key: str, default: bool = False) -> bool:
    raw = os.environ.get(key, "").strip().lower()
    return raw in ("1", "true", "yes")


@dataclass
class LLMConfig:
    api_base: str
    api_key: Optional[str]
    default_model: str
    timeout_seconds: float = 30.0
    # Option C: speculative decoding (opt-in; backend may ignore)
    speculative_enabled: bool = False
    draft_model: Optional[str] = None


def load_llm_config() -> LLMConfig:
    speculative = _env_bool("SPECULATIVE_ENABLED", False)
    draft = os.environ.get("SPECULATIVE_DRAFT_MODEL", "").strip() or None
    return LLMConfig(
        api_base=os.environ.get("LLM_API_BASE", "http://localhost:8000"),
        api_key=os.environ.get("LLM_API_KEY"),
        default_model=os.environ.get("LLM_MODEL", "llama-3.3-70b"),
        timeout_seconds=float(os.environ.get("LLM_TIMEOUT_SECONDS", "30")),
        speculative_enabled=speculative,
        draft_model=draft,
    )


def _build_chat_payload(
    cfg: LLMConfig,
    model: Optional[str],
    messages: List[Mapping[str, str]],
    temperature: float,
    max_tokens: int,
    stream: bool,
) -> dict[str, Any]:
    """Build chat completions payload; add speculative_model when enabled (Option C)."""
    payload: dict[str, Any] = {
        "model": model or cfg.default_model,
        "messages": list(messages),
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": stream,
    }
    if cfg.speculative_enabled and cfg.draft_model:
        payload["speculative_model"] = cfg.draft_model
    return payload


async def chat_complete(
    messages: List[Mapping[str, str]],
    model: Optional[str] = None,
    temperature: float = 0.7,
    max_tokens: int = 512,
) -> str:
    """
    Call the configured LLM and return the assistant's message content.

    Non-streaming call used for initial Phase 2 implementation.
    """
    cfg = load_llm_config()
    url = f"{cfg.api_base.rstrip('/')}/v1/chat/completions"

    headers: dict[str, str] = {"Content-Type": "application/json"}
    if cfg.api_key:
        headers["Authorization"] = f"Bearer {cfg.api_key}"

    payload = _build_chat_payload(cfg, model, messages, temperature, max_tokens, stream=False)

    async with httpx.AsyncClient(timeout=cfg.timeout_seconds) as client:
        resp = await client.post(url, json=payload, headers=headers)
        resp.raise_for_status()
        data = resp.json()

    choices = data.get("choices") or []
    if not choices:
        return ""
    message = choices[0].get("message") or {}
    return str(message.get("content") or "")


async def chat_complete_stream(
    messages: List[Mapping[str, str]],
    model: Optional[str] = None,
    temperature: float = 0.7,
    max_tokens: int = 512,
):
    """
    Streaming variant of chat_complete.

    Yields content fragments (strings) as they arrive from the LLM.
    Compatible with OpenAI/vLLM style streaming chat completions.
    """
    cfg = load_llm_config()
    url = f"{cfg.api_base.rstrip('/')}/v1/chat/completions"

    headers: dict[str, str] = {"Content-Type": "application/json"}
    if cfg.api_key:
        headers["Authorization"] = f"Bearer {cfg.api_key}"

    payload = _build_chat_payload(cfg, model, messages, temperature, max_tokens, stream=True)

    async with httpx.AsyncClient(timeout=None) as client:
        async with client.stream("POST", url, json=payload, headers=headers) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line:
                    continue
                # OpenAI-style streams use 'data: {json}' lines
                if line.startswith("data:"):
                    line = line[len("data:") :].strip()
                if line == "[DONE]":
                    break
                import json as _json

                try:
                    chunk = _json.loads(line)
                except Exception:
                    continue

                choices = chunk.get("choices") or []
                if not choices:
                    continue
                delta = choices[0].get("delta") or {}
                content = delta.get("content")
                if content:
                    yield str(content)

