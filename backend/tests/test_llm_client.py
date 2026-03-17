import asyncio

import httpx

from backend.services.llm_inference.client import (
    LLMConfig,
    _build_chat_payload,
    chat_complete,
    chat_complete_stream,
    load_llm_config,
)


class _FakeResponse:
    def __init__(self, json_data):
        self._json = json_data

    def raise_for_status(self):
        return None

    def json(self):
        return self._json


class _FakeClient:
    def __init__(self, response_json, capture_payload=None):
        self._response_json = response_json
        self.post_called = False
        self.capture_payload = capture_payload  # optional list to store payload

    async def post(self, url, json=None, headers=None):  # noqa: ARG002
        self.post_called = True
        if self.capture_payload is not None and json is not None:
            self.capture_payload.append(dict(json))
        return _FakeResponse(self._response_json)

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):  # noqa: ARG002
        return None


def test_load_llm_config_defaults():
    cfg = load_llm_config()
    assert cfg.api_base
    assert cfg.default_model
    assert cfg.speculative_enabled is False
    assert cfg.draft_model is None


def test_build_chat_payload_no_speculative():
    cfg = LLMConfig(
        api_base="http://localhost:8000",
        api_key=None,
        default_model="test-model",
        speculative_enabled=False,
        draft_model=None,
    )
    payload = _build_chat_payload(cfg, None, [{"role": "user", "content": "Hi"}], 0.7, 512, False)
    assert payload["model"] == "test-model"
    assert payload["stream"] is False
    assert "speculative_model" not in payload


def test_build_chat_payload_with_speculative():
    cfg = LLMConfig(
        api_base="http://localhost:8000",
        api_key=None,
        default_model="target-model",
        speculative_enabled=True,
        draft_model="draft-125m",
    )
    payload = _build_chat_payload(cfg, "target-model", [{"role": "user", "content": "Hi"}], 0.5, 256, True)
    assert payload["model"] == "target-model"
    assert payload["stream"] is True
    assert payload.get("speculative_model") == "draft-125m"


def test_build_chat_payload_speculative_enabled_no_draft():
    cfg = LLMConfig(
        api_base="http://localhost:8000",
        api_key=None,
        default_model="m",
        speculative_enabled=True,
        draft_model=None,
    )
    payload = _build_chat_payload(cfg, None, [], 0.7, 512, False)
    assert "speculative_model" not in payload


def test_chat_complete_uses_response(monkeypatch):
    fake_client = _FakeClient(
        {
            "choices": [
                {
                    "message": {
                        "role": "assistant",
                        "content": "Hello from fake LLM",
                    }
                }
            ]
        }
    )

    async def fake_async_client(*args, **kwargs):  # noqa: ARG002
        return fake_client

    # Patch httpx.AsyncClient to return our fake client via context manager protocol
    monkeypatch.setattr(httpx, "AsyncClient", lambda *a, **k: fake_client)  # type: ignore

    async def _run():
        out = await chat_complete(messages=[{"role": "user", "content": "Hi"}], model="fake-model")
        assert out == "Hello from fake LLM"

    asyncio.run(_run())


def test_chat_complete_stream_yields_tokens(monkeypatch):
    import backend.services.llm_inference.client as client_mod

    async def fake_stream(*args, **kwargs):  # noqa: ARG002
        yield "Hello"
        yield " "
        yield "world"

    monkeypatch.setattr(client_mod, "chat_complete_stream", fake_stream)

    async def _run():
        tokens = []
        async for t in client_mod.chat_complete_stream(
            messages=[{"role": "user", "content": "Hi"}], model="fake-model"
        ):
            tokens.append(t)
        assert "".join(tokens) == "Hello world"

    asyncio.run(_run())


def test_chat_complete_forwards_speculative_when_enabled(monkeypatch):
    import backend.services.llm_inference.client as client_mod

    spec_config = LLMConfig(
        api_base="http://localhost:8000",
        api_key=None,
        default_model="m",
        timeout_seconds=30.0,
        speculative_enabled=True,
        draft_model="draft-125m",
    )

    monkeypatch.setattr(client_mod, "load_llm_config", lambda: spec_config)
    payloads = []
    fake_client = _FakeClient(
        {"choices": [{"message": {"role": "assistant", "content": "Hi"}}]},
        capture_payload=payloads,
    )
    monkeypatch.setattr(httpx, "AsyncClient", lambda *a, **k: fake_client)  # type: ignore

    async def _run():
        await client_mod.chat_complete(messages=[{"role": "user", "content": "Hi"}], model="m")

    asyncio.run(_run())
    assert len(payloads) == 1
    assert payloads[0].get("speculative_model") == "draft-125m"

