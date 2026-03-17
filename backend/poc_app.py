"""
Phase 1 PoC: FastAPI mock search service + SSE streaming.
Scope: General domain only. Validates async handling, mock latency, SSE.
Run: poetry run uvicorn poc_app:app --reload --port 8001
"""

from __future__ import annotations

import asyncio
import json
import uuid
from typing import Any

from fastapi import FastAPI
from fastapi.responses import StreamingResponse

app = FastAPI(title="General Domain RAG PoC", version="0.1.0")


@app.get("/health")
async def health() -> dict[str, str]:
    """Health check (k8s liveness)."""
    return {"status": "ok"}


@app.post("/search")
async def search_mock() -> dict[str, Any]:
    """
    Mock search: fixed response, ~1s latency (simulates DB + cache + LLM).
    Validates: async request handling, response shape.
    """
    await asyncio.sleep(1.0)
    return {
        "query_id": str(uuid.uuid4()),
        "response": "This is a **mock** response with [1] citation. (PoC)",
        "citations": [
            {
                "id": 1,
                "title": "Example Source",
                "url": "https://example.com",
                "snippet": "Example snippet.",
                "confidence": 0.85,
                "domain": "example.com",
                "published_date": "2026-02-01",
            }
        ],
        "hallucination_score": 0.15,
        "latency_ms": 1000,
        "model_used": "mock",
        "cache_hit": False,
    }


@app.get("/search/stream")
async def search_stream_mock(q: str = "") -> StreamingResponse:
    """
    Mock SSE stream: tokens every 50ms, then citation, then done.
    Validates: SSE streaming, time-to-first-token.
    """

    async def event_stream() -> Any:
        tokens = ["The ", "mock ", "streaming ", "response ", "with ", "[1] ", "citation."]
        for t in tokens:
            yield f"data: {json.dumps({'type': 'token', 'content': t})}\n\n"
            await asyncio.sleep(0.05)
        yield f"data: {json.dumps({'type': 'citation', 'id': 1, 'title': 'Example'})}\n\n"
        yield "data: {\"type\": \"done\"}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
