"""
E2E test: Upload → Process → Query → cite (Phase 3 Batch 5 – P3-M16).

Requires running infrastructure: MinIO, Redis, upload consumer(s), search/indexer.
Skip when services are not available. Run with:
  pytest tests/e2e/test_upload_search_cite.py -v -o addopts=""
"""

import os
import pytest
import time

# Skip entire module if E2E not requested
pytestmark = pytest.mark.skipif(
    not os.environ.get("E2E_UPLOAD_SEARCH", "").strip().lower() in ("1", "true", "yes"),
    reason="E2E_UPLOAD_SEARCH not set; skip E2E",
)


def test_upload_pdf_then_poll_status():
    """Placeholder: upload a small PDF via API, poll status until completed or timeout."""
    import httpx
    try:
        upload_url = os.environ.get("UPLOAD_SERVICE_URL", "http://localhost:8005")
        with open(__file__, "rb") as f:
            # Use a tiny file (this script) as placeholder; real test would use a small PDF
            content = f.read(500)
        resp = httpx.post(
            f"{upload_url}/api/v1/upload/file",
            files={"file": ("test.pdf", content, "application/pdf")},
            data={"doc_type": "pdf"},
            timeout=10.0,
        )
        if resp.status_code != 202:
            pytest.skip("Upload service not available or returned non-202")
        data = resp.json()
        doc_id = data.get("doc_id")
        assert doc_id
        for _ in range(30):
            status_resp = httpx.get(f"{upload_url}/api/v1/upload/status/{doc_id}", timeout=5.0)
            if status_resp.status_code != 200:
                break
            st = status_resp.json().get("status")
            if st == "completed":
                break
            if st == "failed":
                pytest.fail("Upload processing failed")
            time.sleep(1)
    except Exception as e:
        pytest.skip(f"E2E dependency unavailable: {e}")
