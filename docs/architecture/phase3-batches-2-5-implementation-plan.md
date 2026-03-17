# Phase 3 Batches 2–5 – Production Implementation Plan

**Scope:** General domain backend only. This document specifies production-level implementation for Batches 2 (PDF structure + tables), 3 (image), 4 (audio), and 5 (VirusTotal, E2E, guides). Work is executed batch-by-batch with tests and docs.

---

## Batch 2 – PDF Structure & Tables

### P3-M6: Structure preservation (Markdown hierarchy)

**Goal:** Preserve document structure (headings, paragraphs, lists) in extracted PDF text so chunks retain hierarchy and RAG can use section context.

**Design:**

1. **Source of structure** – Use PyMuPDF `page.get_text("dict")` which returns blocks with lines and spans; each span has `"size"` (font size). Relative sizes indicate heading levels.
2. **Algorithm:**
   - For each PDF page, get `get_text("dict")`. If the page was low-text and we use OCR, we don’t have dict; keep OCR output as a single paragraph block for that page.
   - Normalize font sizes to levels: collect all unique sizes, sort descending; map largest → `#`, next → `##`, next → `###`, rest → paragraph.
   - Emit Markdown: each block’s text prefixed with the appropriate `#`/`##`/`###` or as plain paragraph; separate blocks with `\n\n`.
   - Lists: detect lines starting with `-`, `*`, or digits+`.` and keep or normalize to `- `.
3. **Integration** – New function `extract_structured_markdown(data, content_type, doc_type) -> tuple[str, int]` that:
   - For PDF: open with PyMuPDF; for each page get dict (or OCR text if page is low-text); convert to Markdown; join pages.
   - Return same signature as `extract_text_with_ocr` so we can swap in the pipeline.
   - Env: `UPLOAD_STRUCTURE_ENABLED=1` (default) to use structure when available; else fall back to `extract_text_with_ocr` + clean.
4. **Edge cases** – Empty blocks skipped; single-span blocks treated as one line; very small font (e.g. footnotes) treated as paragraph.

**Deliverables:** `pdf_structure.py` (or in `pdf_processor.py`) with `extract_structured_markdown`, `_dict_to_markdown(page_dict)`, `_font_size_to_heading_level(sizes)`. Wire behind `UPLOAD_STRUCTURE_ENABLED`. Tests: mock dict input → expected Markdown; integration test with a small PDF. Doc update.

---

### P3-M7: Table extraction → Markdown

**Goal:** Detect tables in PDFs and emit them as Markdown tables so table content is searchable and readable.

**Design:**

1. **Library** – `pdfplumber`: well maintained, no heavy ML deps, works with bytes (open from BytesIO).
2. **Algorithm:**
   - Open PDF with pdfplumber from bytes.
   - For each page: `page.find_tables()`; for each table `table.extract()` → list of lists (rows × cells).
   - Convert to Markdown: first row = header, then `|---|...|`, then data rows; escape `|` in cells.
   - If structure is enabled, we need to merge table Markdown with structured text per page (order by vertical position). Simpler MVP: append all table Markdown after the structured text for that page, or after the full document text.
3. **Integration** – `extract_tables_markdown(data) -> str`: returns a single string of all Markdown tables (one per page, with optional `\n\n` separator). Call from the same pipeline that produces full text: `full_text = structured_text + "\n\n" + tables_md` (or interleave per page in a later refinement).
4. **Edge cases** – Empty cells → `""`; single-column tables allowed; very large tables (e.g. >100 rows) optionally truncated or chunked.

**Deliverables:** Add `pdfplumber` to `pyproject.toml`. Function `extract_tables_markdown(data) -> str`; helper `_table_to_markdown(rows: list[list]) -> str`. In pipeline: when structure enabled, append tables to structured Markdown. Tests: PDF with one table → expected Markdown; no-table PDF → empty string. Doc update.

---

### Batch 2 execution order

1. Add `pdfplumber` dependency.
2. Implement P3-M6 (structure): `extract_structured_markdown`, font-size → heading level, wire + env.
3. Implement P3-M7 (tables): `extract_tables_markdown`, wire to append to document text.
4. Tests and docs.

---

## Batch 3 – Image Pipeline

### P3-M8: Image validation (magic bytes, resolution, size)

**Goal:** Validate image uploads by content (magic bytes), dimensions (100–10000), and size (≤50MB) before storage.

**Design:**

- **Module:** `backend/services/upload_service/validators.py` (or in `store.py`).
- **Magic bytes:** Check first bytes for JPEG (`FF D8 FF`), PNG (`89 50 4E 47`), WEBP (`52 49 46 46 ... 57 45 42 50`), TIFF (`49 49 2A 00` or `4D 4D 00 2A`). Reject if mismatch with declared content_type or extension.
- **Resolution:** Use Pillow: `Image.open(BytesIO(bytes)).size` → (width, height). Env: `UPLOAD_IMAGE_MIN_WIDTH=100`, `UPLOAD_IMAGE_MAX_WIDTH=10000`, same for height. Reject if out of range.
- **Size:** Already enforced in store (50MB). Keep.
- **Call site:** In `store_and_enqueue`, when `doc_type == "image"`, call `validate_image(file_bytes, content_type, filename)` before MinIO upload; raise `ValueError` with message on failure.

**Deliverables:** `validate_image()`, tests (valid/invalid magic, resolution, size), doc.

---

### P3-M9: Image consumer (vision API)

**Goal:** Process image jobs from the same upload queue: fetch from MinIO, call vision API, get description.

**Design:**

- **Consumer:** New script or entrypoint `image_processor.py` in `upload_service`. Same queue `kre-general:upload:queue`; pop only when `doc_type == "image"` (peek or parse payload). Alternatively: single consumer that dispatches by doc_type (current pdf_processor only handles PDF; we add a separate worker that only processes image jobs). Prefer **single consumer** that dispatches: `run_upload_consumer` in pdf_processor becomes the main loop; if payload has doc_type image/audio, call the corresponding processor (image_processor.process_one_upload_image, etc.) so one queue and one worker process can handle all types, or run separate processes per type. Spec says "image consumer" so we can have `image_processor.py` that runs a loop popping from queue and processing only image jobs (skip non-image). So two processes: one runs pdf_processor, one runs image_processor; both pop from same queue; image_processor ignores non-image, pdf_processor ignores non-pdf. That avoids one process handling both and keeps separation. So: **Image consumer** = separate loop in `image_processor.py`, pops from same Redis queue, processes only `doc_type == "image"`, fetches from MinIO, calls vision, then pushes to chunks and sets status.
- **Vision API:** Prefer configurable: env `VISION_API_PROVIDER=openai|openai_compatible|qwen` and `OPENAI_API_KEY` or `VISION_MODEL_URL`. Use OpenAI-compatible endpoint (e.g. vision model) with image URL or base64. For OpenAI: `openai.chat.completions.create` with image URL or base64 content. For local Qwen2-VL we’d need a different client. To keep production and simple: support **OpenAI vision** (e.g. `gpt-4o-mini` or `gpt-4o`) with image as base64. Env: `OPENAI_API_KEY`, `VISION_MODEL=gpt-4o-mini`.
- **Flow:** Fetch bytes from MinIO → encode base64 → send to vision with prompt "Describe this image in detail for searchability: include text, objects, layout, and key information." → get description string → use as "content" for chunking (one chunk per image) and push to `kre-general:crawler:chunks` with doc_type=image, url=upload://{doc_id}, title=filename. Set status completed/failed.

**Deliverables:** `image_processor.py` (consumer loop, `process_one_upload_image(payload_json)`), vision client (OpenAI with base64 image), env vars, tests (mock vision API), doc.

---

### P3-M10: Embed and index image description

**Goal:** Image description must be searchable. Push to same chunks queue with content = description; existing indexer will embed and index. No separate Weaviate collection in MVP unless required; chunks queue accepts any doc_type.

**Design:**

- Chunk payload: `doc_id`, `url`, `title`, `content` (vision description), `domain=general`, `doc_type=image`, `chunk_index=0`, `total_chunks=1`. Push to `CHUNKS_QUEUE_KEY`. Status set to completed. No extra "embed" step if the existing crawler pipeline embeds whatever is in the chunks queue.

**Deliverables:** Already part of P3-M9 (push one chunk per image). Doc.

---

### P3-M11: Tests and doc for image pipeline

**Deliverables:** Unit tests for `validate_image`, `process_one_upload_image` (mocked MinIO + vision); integration-style test if feasible. Doc: image processing guide (formats, limits, vision model, env vars).

---

## Batch 4 – Audio Pipeline

### P3-M12: Audio validation (format, duration, size)

**Goal:** Validate audio uploads: format (magic bytes + extension), duration ≤2h, size ≤50MB.

**Design:**

- **Magic bytes:** MP3 (`FF FB`, `FF FA`, `49 44 33`), WAV (`52 49 46 46`), M4A/MP4 (`....ftyp`), OGG (`4F 67 67 53`). Validate against declared type.
- **Duration:** Use `librosa` or `pydub` to get duration; require ≤ 2 hours (7200 s). Env: `UPLOAD_AUDIO_MAX_DURATION_SECONDS=7200`.
- **Size:** Already 50MB in store.
- **Call site:** In `store_and_enqueue`, when `doc_type == "audio"`, call `validate_audio(file_bytes, content_type, filename)`; raise `ValueError` on failure.

**Deliverables:** `validate_audio()`, tests, doc.

---

### P3-M13: Audio consumer (Whisper, chunk, index)

**Goal:** Process audio jobs: fetch from MinIO, transcribe with Whisper, chunk by time (e.g. 30s), push chunks with timestamps, set status.

**Design:**

- **Consumer:** `audio_processor.py` in upload_service; loop pop from queue, process only `doc_type == "audio"`.
- **Transcription:** OpenAI Whisper API or local `whisper` (openai-whisper). Prefer **OpenAI Whisper API** for production (reliable, no GPU needed). Env: `OPENAI_API_KEY`, `WHISPER_MODEL=whisper-1`. Input: file bytes (or temp file). Output: transcript with segments (start/end/time).
- **Chunking:** Segment transcript into ~30s chunks (by segment boundaries); each chunk payload: `content` = text, metadata `start_sec`, `end_sec` (or in chunk dict). Push each chunk to `CHUNKS_QUEUE_KEY` with doc_type=audio, url=upload://{doc_id}#t=start_sec.
- **Status:** Set completed with chunk_count, or failed on error.

**Deliverables:** `audio_processor.py`, Whisper client, chunking logic, tests (mock Whisper), doc.

---

### P3-M14: Tests and doc for audio pipeline

**Deliverables:** Unit tests for `validate_audio`, `process_one_upload_audio` (mocked MinIO + Whisper). Doc: audio processing guide.

---

## Batch 5 – Polish

### P3-M15: VirusTotal (optional)

**Goal:** Optional virus scan of uploaded files before storage. Configurable; can block or flag.

**Design:**

- Env: `UPLOAD_VIRUSTOTAL_ENABLED=0`, `VIRUSTOTAL_API_KEY`. If enabled, before storing to MinIO, POST file (or hash) to VirusTotal API; if result indicates malware, raise ValueError (block upload) or add warning to status. Use public API or private (file scan). Rate limits apply.
- **Deliverables:** `virus_scan.py` (optional check), call from store when enabled, tests (mock VT), doc.

---

### P3-M16: E2E test (upload → process → query → cite)

**Goal:** Integration test: upload a PDF, run consumer, trigger search, assert response cites the document (or contains expected content).

**Design:**

- Requires running services (MinIO, Redis, consumer, search/indexer). E2E test can be a separate pytest fixture that starts services or assumes they are up; upload file via API, poll status until completed, call search API with a query that should hit the uploaded doc, assert response contains citation or snippet from the doc.
- **Deliverables:** `tests/e2e/test_upload_search_cite.py` (or in integration folder), doc (how to run E2E).

---

### P3-M17: Documentation guides

**Deliverables:**

- **PDF processing guide:** Supported formats, structure/table extraction, OCR, limits, env vars (in `docs/` or `docs/architecture/`).
- **Image processing guide:** Formats, resolution, vision model, env vars.
- **Audio processing guide:** Formats, duration, Whisper, chunking, env vars.

---

## Execution order (high level)

1. **Batch 2** – P3-M6, P3-M7, tests, doc.
2. **Batch 3** – P3-M8, P3-M9, P3-M10, P3-M11.
3. **Batch 4** – P3-M12, P3-M13, P3-M14.
4. **Batch 5** – P3-M15, P3-M16, P3-M17.

Each batch is implemented completely (code + tests + doc) before moving to the next.
