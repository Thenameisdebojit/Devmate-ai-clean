"""
Tests for General Domain model router (Sprint 6 – TASK 2.4.2).
"""

from __future__ import annotations

from backend.services.model_router.app import QueryType, build_system_prompt, classify_query, select_model


def test_classify_query_simple_vs_coding_vs_reasoning() -> None:
    assert classify_query("What is PageRank?") == "simple"
    assert classify_query("How to fix this Python error?") == "coding"
    assert classify_query("Why is the sky blue?") == "reasoning"


def test_select_model_respects_preferred_model() -> None:
    # Any preferred model name is returned directly.
    assert select_model("simple", "free", preferred="custom-model") == "custom-model"


def test_select_model_by_query_type_and_user_tier() -> None:
    # For simple/free, llama should be selected (per default registry).
    assert select_model("simple", "free", preferred=None) == "llama-3.3-70b"
    # For coding/pro, llama is also valid.
    assert select_model("coding", "pro", preferred=None) == "llama-3.3-70b"
    # For reasoning/pro, deepseek-r1 should be selected.
    assert select_model("reasoning", "pro", preferred=None) == "deepseek-r1"


def test_build_system_prompt_uses_central_prompts() -> None:
    simple_prompt = build_system_prompt("simple")
    coding_prompt = build_system_prompt("coding")
    reasoning_prompt = build_system_prompt("reasoning")

    assert "helpful research assistant" in simple_prompt
    assert "precise coding assistant" in coding_prompt
    assert "careful reasoning assistant" in reasoning_prompt
    # All prompts should contain the shared safety suffix.
    shared_fragment = "avoid guessing"
    assert shared_fragment in simple_prompt
    assert shared_fragment in coding_prompt
    assert shared_fragment in reasoning_prompt

from fastapi.testclient import TestClient

from backend.services.model_router.app import app, classify_query, select_model


client = TestClient(app)


def test_classify_query_coding_and_reasoning():
    assert classify_query("How to fix this Python code?") == "coding"
    assert classify_query("Why is the sky blue?") == "reasoning"
    assert classify_query("What is the capital of France?") == "simple"


def test_select_model_basic():
    # Preferred model wins
    assert select_model("simple", "free", "custom-model") == "custom-model"

    # Default routing for simple/free
    m = select_model("simple", "free", None)
    assert m == "llama-3.3-70b"


def test_generate_endpoint(monkeypatch):
    from backend.services.llm_inference import client as llm_client

    async def fake_chat_complete(messages, model=None, temperature=0.7, max_tokens=512):  # noqa: ARG002
        return "Generated answer"

    monkeypatch.setattr(llm_client, "chat_complete", fake_chat_complete)

    resp = client.post(
        "/api/v1/generate",
        json={"query": "What is AI?", "user_tier": "free"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["output"] == "Generated answer"
    assert data["model_used"]
    assert data["query_type"] in {"simple", "coding", "reasoning"}


def test_generate_stream_endpoint(monkeypatch):
    from backend.services.llm_inference import client as llm_client

    async def fake_chat_complete_stream(messages, model=None, temperature=0.7, max_tokens=512):  # noqa: ARG002
        async def _gen():
            yield "Hello"
            yield " "
            yield "stream"

        return _gen()

    monkeypatch.setattr(llm_client, "chat_complete_stream", fake_chat_complete_stream)

    with client.stream(
        "POST",
        "/api/v1/generate/stream",
        json={"query": "What is AI?", "user_tier": "free"},
    ) as resp:
        assert resp.status_code == 200
        body = b"".join(resp.iter_bytes()).decode("utf-8")
        assert "data: {\"type\": \"token\"" in body
        assert "data: {\"type\": \"done\"}" in body

