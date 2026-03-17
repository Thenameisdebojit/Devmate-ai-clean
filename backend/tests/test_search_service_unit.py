from fastapi.testclient import TestClient

from backend.services.search_service.app import app


client = TestClient(app)


def test_health_endpoint() -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_search_endpoint_rejects_empty_query() -> None:
    resp = client.post("/api/v1/search", json={"query": "   "})
    assert resp.status_code == 400


def test_search_endpoint_basic_shape(monkeypatch) -> None:
    # Patch bm25_search and vector_search to avoid real ES/Weaviate calls
    from backend.services.search_service import retrieval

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
        return [
            retrieval.RetrievedDocument(
                id="vec-1",
                url="https://example.com/b",
                title="Doc B",
                snippet="Content B",
                source="vector",
                score_vector=0.9,
            )
        ]

    monkeypatch.setattr(retrieval, "bm25_search", fake_bm25)
    monkeypatch.setattr(retrieval, "vector_search", fake_vector)

    resp = client.post("/api/v1/search", json={"query": "test query", "top_k": 5})
    assert resp.status_code == 200
    data = resp.json()

    assert "query_id" in data
    assert data["query"] == "test query"
    assert isinstance(data["hits"], list)
    assert len(data["hits"]) > 0


def test_search_endpoint_accepts_expand_query(monkeypatch) -> None:
    """Sprint 1b: expand_query=True uses retrieval augmentation path."""
    from backend.services.search_service import retrieval

    def fake_bm25(query: str, limit: int = 20):
        return [
            retrieval.RetrievedDocument(
                id="ex-1",
                url="https://example.com/x",
                title="Doc X",
                snippet="Content X",
                source="bm25",
                score_bm25=1.0,
            )
        ]

    def fake_vector(query: str, limit: int = 20):
        return []

    monkeypatch.setattr(retrieval, "bm25_search", fake_bm25)
    monkeypatch.setattr(retrieval, "vector_search", fake_vector)

    resp = client.post(
        "/api/v1/search",
        json={"query": "test query", "top_k": 10, "expand_query": True},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["query"] == "test query"
    assert isinstance(data["hits"], list)
    # Effective top_k is at least 30 when expand_query=True
    assert len(data["hits"]) <= 30

