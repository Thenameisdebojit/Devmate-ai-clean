# E2E pipeline test – General Domain RAG (Phase 1)
# Run from backend/: pytest tests/integration/test_crawl_process_index_e2e.py -v
import json
import os
import sys

import pytest

# Ensure backend root and backend/services are on path
_backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if _backend_root not in sys.path:
    sys.path.insert(0, _backend_root)
if os.path.join(_backend_root, "services") not in sys.path:
    sys.path.insert(0, os.path.join(_backend_root, "services"))


@pytest.fixture
def sample_raw_page():
    return json.dumps({
        "url": "https://example.com/page1",
        "title": "Example Page",
        "content": "This is sample content. " * 50,
        "domain": "example.com",
        "content_hash": "abc123",
        "word_count": 100,
        "doc_type": "web",
    })


def test_chunker_produces_chunks():
    """Chunker produces non-empty chunks from long text."""
    from document_processor.chunker import chunk_text
    long_text = "First paragraph.\n\nSecond paragraph. " + "Word " * 200
    chunks = chunk_text(long_text, chunk_size=100, overlap=20)
    assert len(chunks) >= 1
    assert all(isinstance(c, str) and len(c) > 0 for c in chunks)


def test_process_one_produces_chunk_dicts(sample_raw_page):
    """Document processor process_one returns list of chunk dicts."""
    from document_processor.consumer import process_one
    chunks = process_one(sample_raw_page)
    assert isinstance(chunks, list)
    assert len(chunks) >= 1
    for c in chunks:
        assert "doc_id" in c and "content" in c and "url" in c and "domain" in c


def test_chunk_to_es_doc_mapping():
    """Indexer maps chunk dict to ES document shape."""
    from indexer.indexer import chunk_to_es_doc
    ch = {
        "doc_id": "uuid-1",
        "chunk_index": 0,
        "title": "Title",
        "content": "Content",
        "url": "https://example.com",
        "domain": "general",
    }
    doc = chunk_to_es_doc(ch)
    assert doc["chunkId"] == "uuid-1_0"
    assert doc["domain"] == "general"
    assert doc["title"] == "Title"
    assert doc["content"] == "Content"
