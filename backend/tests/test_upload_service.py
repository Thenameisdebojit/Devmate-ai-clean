"""Tests for general-domain upload service (Phase 2 Sprint 7 Week 19)."""

import json
from io import BytesIO
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from backend.services.upload_service.app import app

client = TestClient(app)


def test_upload_file_returns_202_and_doc_id():
    """POST /api/v1/upload/file returns 202 with doc_id and status."""
    with patch("backend.services.upload_service.app.store_and_enqueue") as m:
        m.return_value = ("a1b2c3d4-e5f6-7890-abcd-ef1234567890", "a1b2c3d4-e5f6-7890-abcd-ef1234567890/doc.pdf")
        resp = client.post(
            "/api/v1/upload/file",
            files={"file": ("doc.pdf", BytesIO(b"%PDF-1.4 minimal"), "application/pdf")},
            data={"doc_type": "pdf"},
        )
    assert resp.status_code == 202
    data = resp.json()
    assert data["doc_id"] == "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
    assert data["status"] == "processing"
    assert data.get("eta_seconds") == 60


def test_upload_rejects_invalid_doc_type():
    """doc_type must be pdf, image, or audio."""
    resp = client.post(
        "/api/v1/upload/file",
        files={"file": ("x.pdf", BytesIO(b"x"), "application/pdf")},
        data={"doc_type": "video"},
    )
    assert resp.status_code == 400
    assert "doc_type" in resp.json().get("detail", "").lower() or "pdf, image, or audio" in resp.json().get("detail", "")


def test_upload_rejects_empty_file():
    """Empty file returns 400."""
    with patch("backend.services.upload_service.app.store_and_enqueue") as m:
        resp = client.post(
            "/api/v1/upload/file",
            files={"file": ("empty.pdf", BytesIO(b""), "application/pdf")},
            data={"doc_type": "pdf"},
        )
    assert resp.status_code == 400
    m.assert_not_called()


def test_upload_propagates_store_value_error_as_400():
    """ValueError from store (e.g. size/type) becomes 400."""
    with patch("backend.services.upload_service.app.store_and_enqueue") as m:
        m.side_effect = ValueError("File size exceeds 52428800 bytes")
        resp = client.post(
            "/api/v1/upload/file",
            files={"file": ("big.pdf", BytesIO(b"x" * 100), "application/pdf")},
            data={"doc_type": "pdf"},
        )
    assert resp.status_code == 400
    assert "52428800" in resp.json().get("detail", "")


def test_health():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


# --- Upload status API (Week 20) ---


def test_upload_status_404_for_unknown_doc_id():
    with patch("backend.services.upload_service.app.get_upload_status") as m:
        m.return_value = None
        resp = client.get("/api/v1/upload/status/unknown-uuid-here")
    assert resp.status_code == 404
    assert "not found" in resp.json().get("detail", "").lower()


def test_upload_status_200_processing():
    with patch("backend.services.upload_service.app.get_upload_status") as m:
        m.return_value = {"status": "processing", "created_at": "2025-01-01T12:00:00Z"}
        resp = client.get("/api/v1/upload/status/a1b2c3d4-e5f6-7890-abcd-ef1234567890")
    assert resp.status_code == 200
    assert resp.json()["status"] == "processing"
    assert "created_at" in resp.json()


def test_upload_status_200_completed():
    with patch("backend.services.upload_service.app.get_upload_status") as m:
        m.return_value = {
            "status": "completed",
            "created_at": "2025-01-01T12:00:00Z",
            "completed_at": "2025-01-01T12:01:00Z",
            "chunk_count": 3,
        }
        resp = client.get("/api/v1/upload/status/a1b2c3d4-e5f6-7890-abcd-ef1234567890")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "completed"
    assert data["chunk_count"] == 3


def test_upload_status_200_failed():
    with patch("backend.services.upload_service.app.get_upload_status") as m:
        m.return_value = {
            "status": "failed",
            "created_at": "2025-01-01T12:00:00Z",
            "completed_at": "2025-01-01T12:00:05Z",
            "error": "Processing failed",
        }
        resp = client.get("/api/v1/upload/status/a1b2c3d4-e5f6-7890-abcd-ef1234567890")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "failed"
    assert "error" in data


# --- PDF processor (Week 21: real extraction) ---


def test_extract_text_plain_text_decodes():
    from backend.services.upload_service.pdf_processor import extract_text
    text, page_count = extract_text(b"Hello world", content_type="text/plain", doc_type="image")
    assert text == "Hello world"
    assert page_count == 1


def test_extract_text_pdf_with_pymupdf():
    """Test real PDF extraction using PyMuPDF (Week 21)."""
    from backend.services.upload_service.pdf_processor import extract_text

    # Create a minimal valid PDF using PyMuPDF
    try:
        import fitz  # PyMuPDF
        doc = fitz.open()
        page = doc.new_page()
        page.insert_text((50, 50), "Test PDF content for extraction.")
        pdf_bytes = doc.tobytes()
        doc.close()

        text, page_count = extract_text(pdf_bytes, content_type="application/pdf", doc_type="pdf")
        assert "Test PDF content" in text or len(text) > 0
        assert page_count >= 1
    except ImportError:
        # If PyMuPDF not installed in test env, skip
        import pytest
        pytest.skip("PyMuPDF not available")


def test_extract_text_corrupted_pdf_returns_empty():
    """Corrupted or invalid PDF should return empty string and 0 pages."""
    from backend.services.upload_service.pdf_processor import extract_text
    text, page_count = extract_text(b"%PDF-1.4 invalid garbage", content_type="application/pdf", doc_type="pdf")
    assert isinstance(text, str)
    assert text == "" or page_count == 0


def test_chunk_text_short_returns_single():
    from backend.services.upload_service.pdf_processor import _chunk_text
    assert _chunk_text("Short.") == ["Short."]
    assert _chunk_text("") == []


def test_process_one_upload_returns_chunks_with_upload_url():
    """Test process_one_upload with real PDF extraction (requires PyMuPDF)."""
    try:
        import fitz  # PyMuPDF
    except ImportError:
        import pytest
        pytest.skip("PyMuPDF not available")

    from backend.services.upload_service.pdf_processor import process_one_upload

    # Create a minimal valid PDF with enough text to pass MIN_CONTENT_LENGTH (100 chars)
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 50), "Sample PDF content for testing chunking. " * 4)
    pdf_bytes = doc.tobytes()
    doc.close()

    payload = json.dumps({
        "doc_id": "up-123",
        "bucket": "kre-general-uploads",
        "object_name": "up-123/doc.pdf",
        "doc_type": "pdf",
        "filename": "doc.pdf",
        "content_type": "application/pdf",
    })
    mock_resp = MagicMock()
    mock_resp.read.return_value = pdf_bytes
    mock_resp.close = MagicMock()
    mock_resp.release_conn = MagicMock()

    with patch("backend.services.upload_service.pdf_processor._get_minio_client") as m:
        client_mock = MagicMock()
        client_mock.get_object.return_value = mock_resp
        m.return_value = client_mock
        chunks = process_one_upload(payload)
    assert chunks is not None
    assert len(chunks) >= 1
    assert chunks[0]["doc_id"] == "up-123"
    assert chunks[0]["url"] == "upload://up-123"
    assert chunks[0]["domain"] == "general"
    assert chunks[0]["doc_type"] == "pdf"
    assert chunks[0]["title"] == "doc.pdf"


def test_process_one_upload_returns_none_for_empty_extraction():
    """If PDF extraction returns empty text, process_one_upload should return None."""
    from backend.services.upload_service.pdf_processor import process_one_upload

    payload = json.dumps({
        "doc_id": "up-456",
        "bucket": "kre-general-uploads",
        "object_name": "up-456/corrupted.pdf",
        "doc_type": "pdf",
        "filename": "corrupted.pdf",
        "content_type": "application/pdf",
    })
    mock_resp = MagicMock()
    # Corrupted PDF that will fail extraction
    mock_resp.read.return_value = b"%PDF-1.4 invalid"
    mock_resp.close = MagicMock()
    mock_resp.release_conn = MagicMock()

    with patch("backend.services.upload_service.pdf_processor._get_minio_client") as m:
        client_mock = MagicMock()
        client_mock.get_object.return_value = mock_resp
        m.return_value = client_mock
        chunks = process_one_upload(payload)
    # Should return None when extraction fails (empty text)
    assert chunks is None


# --- Phase 3 Batch 1: cleaning, sanity checks, OCR hook ---


def test_clean_extracted_text_normalizes_whitespace_and_control_chars():
    from backend.services.upload_service.pdf_processor import clean_extracted_text
    # Spaces collapsed; newlines preserved
    assert "a" in clean_extracted_text("  a  \n\n  b  ") and "b" in clean_extracted_text("  a  \n\n  b  ")
    assert clean_extracted_text("a\x00b\x01c") == "a b c"
    assert clean_extracted_text("") == ""


def test_get_pages_needing_ocr():
    from backend.services.upload_service.pdf_processor import get_pages_needing_ocr
    # Default threshold 50: pages with < 50 chars need OCR
    pages = get_pages_needing_ocr(["lots of text here " * 10, "short", "x", "enough text here " * 5])
    assert pages == [1, 2]
    # threshold=3: pages with < 3 chars need OCR -> indices 0 ("a") and 1 ("bb")
    pages_custom = get_pages_needing_ocr(["a", "bb", "ccc"], threshold=3)
    assert pages_custom == [0, 1]


def test_process_one_upload_returns_none_when_content_too_short():
    """When extracted text after cleaning is < MIN_CONTENT_LENGTH, job fails."""
    try:
        import fitz  # PyMuPDF
    except ImportError:
        import pytest
        pytest.skip("PyMuPDF not available")

    from backend.services.upload_service.pdf_processor import process_one_upload

    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 50), "Only a few words.")
    pdf_bytes = doc.tobytes()
    doc.close()

    payload = json.dumps({
        "doc_id": "up-short",
        "bucket": "kre-general-uploads",
        "object_name": "up-short/short.pdf",
        "doc_type": "pdf",
        "filename": "short.pdf",
        "content_type": "application/pdf",
    })
    mock_resp = MagicMock()
    mock_resp.read.return_value = pdf_bytes
    mock_resp.close = MagicMock()
    mock_resp.release_conn = MagicMock()

    with patch("backend.services.upload_service.pdf_processor._get_minio_client") as m:
        client_mock = MagicMock()
        client_mock.get_object.return_value = mock_resp
        m.return_value = client_mock
        chunks = process_one_upload(payload)
    assert chunks is None


def test_process_one_upload_returns_none_when_too_many_pages():
    """When page_count >= MAX_PAGES, job fails (sanity check)."""
    from backend.services.upload_service.pdf_processor import process_one_upload, extract_text, MAX_PAGES

    payload = json.dumps({
        "doc_id": "up-big",
        "bucket": "kre-general-uploads",
        "object_name": "up-big/big.pdf",
        "doc_type": "pdf",
        "filename": "big.pdf",
        "content_type": "application/pdf",
    })
    # Use a small PDF but force extract_text to return 1001 pages via patch
    mock_resp = MagicMock()
    mock_resp.read.return_value = b"%PDF-1.4\n minimal"
    mock_resp.close = MagicMock()
    mock_resp.release_conn = MagicMock()

    with patch("backend.services.upload_service.pdf_processor._get_minio_client") as m:
        client_mock = MagicMock()
        client_mock.get_object.return_value = mock_resp
        m.return_value = client_mock
        with patch("backend.services.upload_service.pdf_processor.extract_text_with_ocr") as ex:
            ex.return_value = ("enough content " * 20, MAX_PAGES)
            chunks = process_one_upload(payload)
    assert chunks is None


# --- Phase 3 P3-M4: Tesseract OCR ---


def test_run_ocr_on_page_returns_empty_for_invalid_page():
    """_run_ocr_on_page returns '' for out-of-range page index."""
    from backend.services.upload_service.pdf_processor import _run_ocr_on_page
    try:
        import fitz
        doc = fitz.open()
        doc.new_page()
        pdf_bytes = doc.tobytes()
        doc.close()
    except ImportError:
        import pytest
        pytest.skip("PyMuPDF not available")
    out = _run_ocr_on_page(pdf_bytes, 99)
    assert out == ""


def test_extract_text_with_ocr_delegates_to_extract_text_for_non_pdf():
    """For non-PDF, extract_text_with_ocr returns same as extract_text."""
    from backend.services.upload_service.pdf_processor import extract_text, extract_text_with_ocr
    text, count = extract_text_with_ocr(b"Hello world", content_type="text/plain", doc_type="image")
    assert text == "Hello world"
    assert count == 1


def test_extract_text_with_ocr_merges_ocr_for_low_text_pages():
    """When OCR is enabled and a page has low text, OCR result is merged (mocked)."""
    try:
        import fitz
    except ImportError:
        import pytest
        pytest.skip("PyMuPDF not available")

    from backend.services.upload_service.pdf_processor import (
        extract_text_with_ocr,
        get_pages_needing_ocr,
        extract_text_per_page,
    )

    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 50), "x")  # 1 char -> below default threshold 50
    pdf_bytes = doc.tobytes()
    doc.close()

    per_page = extract_text_per_page(pdf_bytes, doc_type="pdf")
    assert per_page is not None
    assert get_pages_needing_ocr(per_page) == [0]

    with patch("backend.services.upload_service.pdf_processor._run_ocr_on_page") as m_ocr:
        m_ocr.return_value = "OCR text here"
        text, page_count = extract_text_with_ocr(pdf_bytes, doc_type="pdf")
    assert page_count == 1
    assert "OCR text here" in text
