from __future__ import annotations

"""
General Domain Model Router API (Phase 2 – Sprint 6).

- POST /api/v1/generate: non-streaming generation
- POST /api/v1/generate/stream: SSE streaming generation
"""

from dataclasses import dataclass
from typing import Any, AsyncGenerator, List, Literal, Optional

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from backend.services.llm_inference.client import chat_complete, chat_complete_stream
from .config import QueryType, load_model_registry
from .prompts import get_system_prompt


app = FastAPI(title="General Domain Model Router", version="0.2.0")


ROUTES = load_model_registry()


class GenerateRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4096)
    sources: Optional[list[dict[str, Any]]] = Field(
        default=None,
        description="Optional retrieved sources; not yet used in Week 14 MVP.",
    )
    user_tier: str = Field("free", description="free | pro | enterprise")
    preferred_model: Optional[str] = None
    temperature: Optional[float] = Field(None, ge=0.0, le=2.0, description="Override sampling temperature (e.g. for self-consistency).")
    seed: Optional[int] = Field(None, description="Optional seed for reproducibility.")


class GenerateResponse(BaseModel):
    model_used: str
    query_type: QueryType
    output: str


def build_system_prompt(query_type: QueryType) -> str:
    return get_system_prompt(query_type)


def classify_query(query: str) -> QueryType:
    q = query.lower()
    if any(word in q for word in ["code", "python", "javascript", "api", "error", "stack trace"]):
        return "coding"
    if any(word in q for word in ["why", "how", "prove", "derive"]):
        return "reasoning"
    return "simple"


def select_model(query_type: QueryType, user_tier: str, preferred: Optional[str]) -> str:
    if preferred:
        return preferred

    for route in ROUTES:
        if query_type in route.query_types and user_tier in route.user_tiers:
            return route.name
    # Fallback to first configured model
    return ROUTES[0].name


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/v1/generate", response_model=GenerateResponse)
async def generate(payload: GenerateRequest) -> GenerateResponse:
    """
    Non-streaming text generation endpoint for General domain.
    """
    qtype = classify_query(payload.query)
    model_name = select_model(qtype, payload.user_tier, payload.preferred_model)

    messages = [
        {
            "role": "system",
            "content": build_system_prompt(qtype),
        },
        {"role": "user", "content": payload.query},
    ]

    temperature = payload.temperature if payload.temperature is not None else 0.7
    output = await chat_complete(messages=messages, model=model_name, temperature=temperature)

    return GenerateResponse(model_used=model_name, query_type=qtype, output=output)


@app.post("/api/v1/generate/stream")
async def generate_stream(payload: GenerateRequest):
    """
    Streaming text generation endpoint for General domain (SSE).
    """
    qtype = classify_query(payload.query)
    model_name = select_model(qtype, payload.user_tier, payload.preferred_model)

    messages = [
        {
            "role": "system",
            "content": build_system_prompt(qtype),
        },
        {"role": "user", "content": payload.query},
    ]

    temperature = payload.temperature if payload.temperature is not None else 0.7
    async def event_generator() -> AsyncGenerator[str, None]:
        async for token in chat_complete_stream(messages=messages, model=model_name, temperature=temperature):
            yield f'data: {{"type": "token", "content": {token!r}}}\n\n'
        yield 'data: {"type": "done"}\n\n'

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )

