# Phase 3 – Remaining Week 19 Multimodal Support (Detailed Plan & Todos)

**Scope:** General domain backend only. This doc lists **what’s still missing** from the Week 19 “File Upload & Multimodal Support” spec (TASK 2.9.1–2.9.3) and turns it into a phased plan and todo list. Work is done in the same week-by-week, bit-by-bit style as Sprint 7.

---

## 1. Current State (What Exists)

- **Upload API:** POST /api/v1/upload/file (max 50MB), store to MinIO, enqueue Redis, return 202 + doc_id.
- **Status API:** GET /api/v1/upload/status/{doc_id} (processing/completed/failed).
- **PDF consumer:** Pops from queue, fetches from MinIO, **PyMuPDF** text extraction, chunking, push to `kre-general:crawler:chunks`.
- **Image/audio:** Accepted (doc_type=image|audio) and enqueued; **no consumer** yet.

---

## 2. Gap List by Task

### TASK 2.9.1 – PDF pipeline (remaining)

| # | Item | Priority | Notes |
|---|------|----------|--------|
| 2.9.1.1 | Trafilatura (or equivalent) cleaning of extracted PDF text | P1 | Normalize whitespace, remove control chars; optional trafilatura for structure. |
| 2.9.1.2 | Text-quality measurement (% text per page) + OCR trigger (e.g. &lt;50% → OCR) | P1 | Per-page text length vs page area; threshold env. |
| 2.9.1.3 | OCR pipeline (Tesseract): render page to image, run OCR, merge text | P1 | Add pytesseract; system Tesseract required. |
| 2.9.1.4 | Sanity checks: content &gt;100 chars, page count &lt;1000, valid UTF-8, no null pages | P1 | Fail job or set status with error message. |
| 2.9.1.5 | Structure preservation (headers/paragraphs → Markdown hierarchy) | P2 | Heuristic or model; output Markdown. |
| 2.9.1.6 | Table extraction (Table Transformer / vision → Markdown tables) | P2 | Heavy dependency; optional. |
| 2.9.1.7 | Virus scan (VirusTotal API) | P2 | Security; configurable; can block or flag. |
| 2.9.1.8 | S3 encryption at rest | P2 | Infra/MinIO config. |
| 2.9.1.9 | Dedicated Weaviate “user_documents” collection + per-page metadata | P2 | Indexer change; optional vs existing chunks. |
| 2.9.1.10 | OCR quality checks (confidence &lt;70% → flag), indexing verification | P2 | Metrics and spot-check. |
| 2.9.1.11 | E2E test: Upload → Process → Query → cite page number | P2 | Integration test. |

### TASK 2.9.2 – Image pipeline

| # | Item | Priority | Notes |
|---|------|----------|--------|
| 2.9.2.1 | Image-specific validation (magic bytes, resolution 100–10000, size 50MB) | P1 | In store or dedicated validator. |
| 2.9.2.2 | Image consumer: pop from queue, fetch from MinIO, run vision (e.g. Qwen2-VL) | P1 | New consumer or extend upload_service. |
| 2.9.2.3 | Vision description → embed → index (Weaviate); source=user_image | P1 | Reuse or add collection. |
| 2.9.2.4 | Store image metadata (dimensions, size, description) | P2 | DB or Redis. |
| 2.9.2.5 | VirusTotal for images | P2 | Same as PDF. |
| 2.9.2.6 | Unified search (PDF + image) in gateway | P2 | Query both, merge results. |

### TASK 2.9.3 – Audio pipeline

| # | Item | Priority | Notes |
|---|------|----------|--------|
| 2.9.3.1 | Audio validation (format, duration ≤2h, size 50MB) | P1 | In store or validator. |
| 2.9.3.2 | Audio consumer: pop from queue, fetch, transcribe (Whisper) | P1 | New consumer; Whisper API or local. |
| 2.9.3.3 | Chunk transcript (e.g. 30s) + timestamps, embed, index | P1 | Weaviate or existing chunks with doc_type=audio. |
| 2.9.3.4 | Optional speaker diarization (pyannote) | P2 | Extra step. |
| 2.9.3.5 | Summary generation (LLM) + store | P2 | Optional. |

---

## 3. Todo List (Execution Order)

**Batch 1 – PDF: cleaning + sanity + OCR readiness**

- [x] **P3-M1** – Add text cleaning for PDF output (simple normalize + control chars). **Done:** `clean_extracted_text()` in `pdf_processor.py`.
- [x] **P3-M2** – Add sanity checks in PDF processor (min content length, max pages). **Done:** `MIN_CONTENT_LENGTH` (100), `MAX_PAGES` (1000); job fails if exceeded.
- [x] **P3-M3** – Add per-page text extraction and text-quality ratio; OCR hook. **Done:** `extract_text_per_page()`, `get_pages_needing_ocr(per_page_texts, threshold)`; `extract_text()` returns `(text, page_count)`.
- [x] **P3-M4** – Integrate Tesseract OCR for low-text pages. **Done:** pytesseract + Pillow; `_run_ocr_on_page`, `extract_text_with_ocr`; wired into `process_one_upload`. See §7 and §8.
- [x] **P3-M5** – Tests + doc for PDF pipeline (cleaning, sanity, OCR path). **Done:** tests in `test_upload_service.py`; doc below.

**Batch 2 – PDF: structure + tables (optional)**

- [x] **P3-M6** – Structure preservation (Markdown hierarchy) for PDF text. **Done:** `pdf_structure.py` – `extract_structured_markdown()` using PyMuPDF `get_text("dict")`, font-size → # / ## / ###. See **phase3-batches-2-5-implementation-plan.md** and Batch 2 summary below.
- [x] **P3-M7** – Table extraction → Markdown tables. **Done:** `pdfplumber` + `extract_tables_markdown()`, `_table_rows_to_markdown()`; appended to document text when structure enabled.

**Batch 3 – Image**

- [x] **P3-M8** – Image validation (magic bytes, resolution) in store. **Done:** `validators.validate_image()`, called from store when `doc_type=image`.
- [x] **P3-M9** – Image consumer: fetch from MinIO, call vision API (OpenAI), get description. **Done:** `image_processor.py`, `run_image_consumer()`.
- [x] **P3-M10** – Push description as one chunk to `crawler:chunks`; set status. **Done:** in `process_one_image_upload`.
- [x] **P3-M11** – Tests + doc for image pipeline. **Done:** `test_validators.py`, `test_image_processor.py`; `docs/guides/image-processing-guide.md`.

**Batch 4 – Audio**

- [x] **P3-M12** – Audio validation (format, duration). **Done:** `validators.validate_audio()`, magic bytes; duration via pydub when available.
- [x] **P3-M13** – Audio consumer: fetch, transcribe (Whisper API), chunk by time, push chunks, set status. **Done:** `audio_processor.py`.
- [x] **P3-M14** – Tests + doc for audio pipeline. **Done:** tests in `test_validators.py`, `test_image_processor.py`; `docs/guides/audio-processing-guide.md`.

**Batch 5 – Polish**

- [x] **P3-M15** – VirusTotal (optional) for uploads. **Done:** `virus_scan.py` (hash report); wired in store when `UPLOAD_VIRUSTOTAL_ENABLED=1`.
- [x] **P3-M16** – E2E test placeholder. **Done:** `tests/e2e/test_upload_search_cite.py` (skipped unless `E2E_UPLOAD_SEARCH=1`).
- [x] **P3-M17** – Documentation guides. **Done:** `docs/guides/pdf-processing-guide.md`, `image-processing-guide.md`, `audio-processing-guide.md`.

---

## 4. What We Implement First (This Run)

**Implementing now (Batch 1 – PDF enhancements, general domain only):**

1. **Text cleaning** – After PyMuPDF extraction, normalize whitespace and strip control characters so chunking gets cleaner input. No new dependency (trafilatura is present but used for HTML; we use a simple cleaner for plain text).
2. **Sanity checks** – In the PDF processor: require total extracted text length &gt; 100 chars (else mark failed); require page count &lt; 1000 (else mark failed); ensure we don’t push null/empty pages. Status payload can include a simple `error` or `warning` for sanity failures.
3. **Per-page text and text-quality ratio** – Refactor extraction to return per-page text and a “text density” (e.g. character count / estimated page area or per-page char count). Leave an explicit **OCR hook**: if average text density &lt; threshold (env, e.g. 50%), we will later run OCR; in this batch we only add the threshold check and a clear extension point (no Tesseract yet).
4. **Tests** – Unit tests for cleaning, sanity checks, and per-page extraction; one integration-style test that the processor fails gracefully when content is too short or page count too high.
5. **Docs** – Short update to `phase2-file-upload-general.md` (or phase3-multimodal) describing: cleaning step, sanity rules, per-page text quality and future OCR hook.

**Not in this run (later batches):** Tesseract OCR, VirusTotal, S3 encryption, table extraction, structure preservation, image consumer, audio consumer, dedicated user_documents collection, E2E test.

---

## 5. Success Criteria for Batch 1

- PDF processor runs a cleaning step on extracted text before chunking.
- Sanity checks: fail job (or set status failed) if content &lt; 100 chars or pages ≥ 1000; no null pages in output.
- Per-page text available; text-quality ratio computed and an OCR hook (threshold) documented and callable.
- Tests added and passing; docs updated.
- All scoped to general domain; no change to other domains or Next.js RAG routes.

---

## 6. Phase 3 Batch 1 – Implemented (Summary)

**What was implemented**

1. **Text cleaning** – `clean_extracted_text(text)` in `backend/services/upload_service/pdf_processor.py`: strips control characters, collapses spaces and blank lines, returns stripped string. Applied to extracted text before chunking.
2. **Sanity checks** – Env: `UPLOAD_MIN_CONTENT_LENGTH` (default 100), `UPLOAD_MAX_PAGES` (default 1000). After extraction, if `page_count >= MAX_PAGES` or `len(clean_extracted_text(text)) < MIN_CONTENT_LENGTH`, `process_one_upload` returns `None` (status set to `failed`).
3. **Per-page extraction and OCR hook** – `extract_text_per_page(data, ...)` returns `list[str]` for PDFs (one string per page). `extract_text(data, ...)` now returns `(full_text, page_count)`. `get_pages_needing_ocr(per_page_texts, threshold)` returns 0-based page indices where character count is below `UPLOAD_OCR_CHARS_THRESHOLD_PER_PAGE` (default 50). When Tesseract is added (Batch 2), only those pages need to be run through OCR.
4. **Tests** – `test_clean_extracted_text_normalizes_whitespace_and_control_chars`, `test_get_pages_needing_ocr`, `test_process_one_upload_returns_none_when_content_too_short`, `test_process_one_upload_returns_none_when_too_many_pages`; existing tests updated for `(text, page_count)` return.
5. **Docs** – This plan doc updated with Batch 1 checklist and summary.

**Not in Batch 1** – Tesseract OCR, VirusTotal, S3 encryption, table/structure extraction, image consumer, audio consumer.

---

## 7. Detailed Plan: P3-M4 (Tesseract OCR) and Batches 2–5

### P3-M4 – Tesseract OCR (this run)

**Goal:** For PDF pages with native text below `UPLOAD_OCR_CHARS_THRESHOLD_PER_PAGE`, render page to image and run Tesseract OCR; merge OCR text back into per-page text so scanned/low-text pages become searchable.

**Steps:**

1. **Dependencies** – Add `pytesseract` and `Pillow` to `backend/pyproject.toml`. System requirement: Tesseract binary must be installed (e.g. `apt install tesseract-ocr`, or Windows installer; `TESSDATA_PREFIX` / PATH).
2. **Render PDF page to image** – In `pdf_processor.py`, use PyMuPDF: open doc from bytes, get page by index, `page.get_pixmap()`, then `pix.tobytes("png")` to get PNG bytes.
3. **Run Tesseract** – `_run_ocr_on_page(data: bytes, page_index: int, lang: str) -> str`: convert PNG bytes to PIL Image, `pytesseract.image_to_string(image, lang=lang)`. Return "" on any error (missing Tesseract, bad page) so job continues with native text only.
4. **Merge** – Add `extract_text_with_ocr(data, content_type, doc_type) -> tuple[str, int]`: get `per_page = extract_text_per_page(...)`; `low = get_pages_needing_ocr(per_page)`; for each `i in low`: `per_page[i] = _run_ocr_on_page(data, i) or per_page[i]`; return `("\n\n".join(per_page), len(per_page))`. For non-PDF, delegate to `extract_text`.
5. **Wire** – In `process_one_upload`, use `extract_text_with_ocr` instead of `extract_text` when processing (so PDFs get OCR for low-text pages). Env: `UPLOAD_OCR_ENABLED=1` (default) to enable; `TESSERACT_LANG=eng` (configurable).
6. **Tests** – Unit test `_run_ocr_on_page` (mock or skip if Tesseract missing). Test `extract_text_with_ocr` with mocked OCR returning "OCR text" for a low-text page. Doc: install instructions in phase3 doc or README.

### Batch 2 – Structure + tables (later)

- **P3-M6** – Structure preservation: detect headings/paragraphs in extracted text, output Markdown (e.g. # ##, lists). Heuristic or small model.
- **P3-M7** – Table extraction: detect table regions (vision or table-transformer), convert to Markdown tables. Optional; can stub.

### Batch 3 – Image (later)

- **P3-M8** – Image validation in store (magic bytes, resolution 100–10000, size 50MB).
- **P3-M9** – Image consumer: pop from same queue, fetch from MinIO, call vision API (Qwen2-VL or OpenAI), get description.
- **P3-M10** – Embed description, push to chunks with `doc_type=image`, set status.
- **P3-M11** – Tests + doc.

### Batch 4 – Audio (later)

- **P3-M12** – Audio validation (format, duration ≤2h, size 50MB).
- **P3-M13** – Audio consumer: fetch, transcribe (Whisper), chunk with timestamps, push chunks, set status.
- **P3-M14** – Tests + doc.

### Batch 5 – Polish (later)

- **P3-M15** – VirusTotal (optional) for uploads.
- **P3-M16** – E2E test: upload → process → query → cite.
- **P3-M17** – PDF / image / audio processing guides.

---

## 8. Phase 3 P3-M4 – Implemented (Tesseract OCR)

**What was implemented**

1. **Dependencies** – `pytesseract = "^0.3.10"` and `Pillow = "^10.0"` in `backend/pyproject.toml`.
2. **System requirement** – The **Tesseract OCR engine** must be installed on the host (pytesseract is only a wrapper):
   - **Linux:** `sudo apt install tesseract-ocr tesseract-ocr-eng` (or other `tesseract-ocr-<lang>`).
   - **Windows:** Install from [GitHub tesseract](https://github.com/UB-Mannheim/tesseract/wiki) and add the install directory to PATH (or set `TESSDATA_PREFIX` if needed).
   - **macOS:** `brew install tesseract`.
3. **Code** – In `backend/services/upload_service/pdf_processor.py`:
   - `_run_ocr_on_page(data, page_index, lang)` – Renders PDF page to PNG via PyMuPDF `get_pixmap().tobytes("png")`, runs `pytesseract.image_to_string(image, lang=lang)`. Returns `""` on any exception (e.g. Tesseract not installed).
   - `extract_text_with_ocr(data, content_type, doc_type)` – For PDFs: gets per-page text, computes `get_pages_needing_ocr(per_page)`, runs OCR for those pages and merges result back; returns `(full_text, page_count)`. For non-PDF, delegates to `extract_text`.
   - `process_one_upload` now uses `extract_text_with_ocr` so low-text PDF pages get OCR when enabled.
4. **Env** – `UPLOAD_OCR_ENABLED=1` (default) to enable; `TESSERACT_LANG=eng` (default) for language.
5. **Tests** – `test_run_ocr_on_page_returns_empty_for_invalid_page`, `test_extract_text_with_ocr_delegates_to_extract_text_for_non_pdf`, `test_extract_text_with_ocr_merges_ocr_for_low_text_pages` (mock OCR). The “too many pages” test now patches `extract_text_with_ocr`.

---

## 9. Phase 3 Batch 2 – Implemented (Structure + Tables)

**What was implemented**

1. **P3-M6 Structure** – `backend/services/upload_service/pdf_structure.py`: `extract_structured_markdown()` using PyMuPDF `get_text("dict")`, font-size → # / ## / ###; `_dict_page_to_markdown`, `_font_sizes_to_level_map`. Env: `UPLOAD_STRUCTURE_ENABLED=1` (default).
2. **P3-M7 Tables** – Same module: `extract_tables_markdown()` with pdfplumber, `_table_rows_to_markdown()`; tables appended to document text when structure enabled.
3. **Pipeline** – In `pdf_processor.process_one_upload`: when structure enabled and doc_type PDF, use structure + tables; else `extract_text_with_ocr`; fallback to OCR path if structure returns empty.
4. **Dependency** – `pdfplumber = "^0.11"` in `pyproject.toml`.
5. **Tests** – `tests/test_pdf_structure.py`: font level map, dict→markdown, table→markdown, extract (non-PDF, PDF). All passing.
