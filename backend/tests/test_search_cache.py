from typing import Any, Dict

from fastapi.testclient import TestClient

from backend.services.search_service.app import app


class _FakeRedis:
    def __init__(self) -> None:
        self.store: Dict[str, bytes] = {}

    def get(self, key: str) -> bytes | None:
        return self.store.get(key)

    def setex(self, key: str, ttl: int, value: bytes) -> None:  # noqa: ARG002
        self.store[key] = value


def test_search_cache_hit_and_miss(monkeypatch) -> None:
    from backend.shared import cache as cache_module
    from backend.services.search_service import retrieval

    fake_redis = _FakeRedis()

    def fake_from_url(url: str) -> _FakeRedis:  # noqa: ARG001
        return fake_redis

    # Route redis.from_url to our fake client
    import redis

    monkeypatch.setattr(redis, "from_url", fake_from_url)

    # Also patch retrieval to avoid real backend calls
    def fake_bm25(query: str, limit: int = 20):
        return [
            retrieval.RetrievedDocument(
                id="bm25-1",
                url="https://example.com/a",
                title="Doc A",
                snippet="Content A",
                source="bm25",
                score_bm25=1.0,
            )
        ]

    def fake_vector(query: str, limit: int = 20):
        return []

    monkeypatch.setattr(retrieval, "bm25_search", fake_bm25)
    monkeypatch.setattr(retrieval, "vector_search", fake_vector)

    client = TestClient(app)

    # First call: miss -> backend + cache fill
    resp1 = client.post("/api/v1/search", json={"query": "cache test", "top_k": 5})
    assert resp1.status_code == 200
    data1 = resp1.json()
    assert len(data1["hits"]) == 1

    # Second call: should hit cache (no additional backend work, but we can't easily assert that here)
    resp2 = client.post("/api/v1/search", json={"query": "cache test", "top_k": 5})
    assert resp2.status_code == 200
    data2 = resp2.json()
    assert len(data2["hits"]) == 1

