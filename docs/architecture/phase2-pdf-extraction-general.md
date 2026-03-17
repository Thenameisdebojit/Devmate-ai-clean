## General Domain Real PDF Extraction – Phase 2, Sprint 7 (Week 21)

**Scope:** General domain only. This document describes the real PDF text extraction implementation that replaces the Week 19 stub.

### Overview

- **Week 19** implemented a stub that returned placeholder text for PDFs.
- **Week 21** replaces the stub with **PyMuPDF**-based extraction so uploaded PDFs contribute searchable content to the RAG index.

### Implementation

- **Module:** `backend/services/upload_service/pdf_processor.py`
- **Function:** `extract_text(data: bytes, content_type: str = "", doc_type: str = "pdf") -> tuple[str, int]`
  - Returns `(full_text, page_count)` (Phase 3 Batch 1).
  - **PDF detection:** Checks if `data.startswith(b"%PDF")`, `content_type` starts with `"application/pdf"`, or `doc_type == "pdf"`.
  - **PDF extraction:** Uses PyMuPDF (`fitz`) to:
    1. Open PDF from bytes stream: `fitz.open(stream=data, filetype="pdf")`.
    2. Iterate pages and extract text: `page.get_text()` for each page (see also `extract_text_per_page()` for per-page list).
    3. Join pages with `"\n\n"` separator.
    4. Return `(text, page_count)` (empty string and 0 on failure).
  - **Non-PDF:** For plain text or other formats, decodes as UTF-8 with error replacement; returns `(decoded, 1)` or `("", 0)`.
  - **Error handling:** Returns `("", 0)` on extraction failure. Empty text or failed sanity checks cause `process_one_upload` to return `None` (status `failed`).
- **Phase 3 Batch 1:** `clean_extracted_text(text)`; sanity checks; `get_pages_needing_ocr(per_page_texts, threshold)`.
- **Phase 3 P3-M4:** Tesseract OCR for low-text pages. `extract_text_with_ocr()` uses `extract_text_per_page`, runs `_run_ocr_on_page` (render page to image, pytesseract) for pages below `UPLOAD_OCR_CHARS_THRESHOLD_PER_PAGE`, merges OCR text. Env: `UPLOAD_OCR_ENABLED`, `TESSERACT_LANG`. Requires system Tesseract installed. See **phase3-multimodal-remaining-plan.md** §8.

### Dependencies

- **Backend:** `pymupdf = "^1.24"` added in `backend/pyproject.toml` for Week 21.

### Processing Flow

1. **Upload** → file stored in MinIO, job enqueued, status set to `"processing"`.
2. **PDF processor** (`run_upload_consumer`):
   - Pops job from `kre-general:upload:queue`.
   - Fetches file bytes from MinIO.
   - Calls `extract_text()` → PyMuPDF extracts text from all pages.
   - If text is empty → returns `None` → status set to `"failed"`.
   - If text extracted → chunks text → pushes chunks to `kre-general:crawler:chunks` → status set to `"completed"` with `chunk_count`.

### Tests

- **Location:** `backend/tests/test_upload_service.py`
- **Coverage:**
  - `test_extract_text_plain_text_decodes` – non-PDF text decoding.
  - `test_extract_text_pdf_with_pymupdf` – real PDF extraction (skipped if PyMuPDF not installed).
  - `test_extract_text_corrupted_pdf_returns_empty` – corrupted PDF returns empty string (no exception).
  - `test_process_one_upload_returns_chunks_with_upload_url` – end-to-end with real PDF (skipped if PyMuPDF not installed).
  - `test_process_one_upload_returns_none_for_empty_extraction` – empty extraction → `None` → failed status.

### Migration from Week 19 Stub

- **Before:** `extract_text_stub()` returned `"Uploaded PDF document. Full text extraction will be added in a later iteration."` for all PDFs.
- **After:** `extract_text()` uses PyMuPDF to extract actual text content from PDF pages.
- **Backward compatibility:** Non-PDF handling unchanged; error handling improved (empty string instead of placeholder).

### Performance Considerations

- PyMuPDF is fast and memory-efficient for text extraction.
- Large PDFs (100+ pages) may take a few seconds; consider async processing or worker pools for production scale.
- Memory usage scales with PDF size; monitor in production.
