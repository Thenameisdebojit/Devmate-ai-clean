## General Domain File Upload & PDF Pipeline – Phase 2, Sprint 7 (Week 19)

**Scope:** General domain only. This document describes the file upload API, object storage, and minimal PDF processing pipeline for uploaded documents.

### Overview

- Users upload files (PDF first; image/audio accepted for later processing) via `POST /api/v1/upload/file`.
- The service stores the file in S3-compatible storage (MinIO in dev), enqueues a job to Redis, and returns **202 Accepted** with `doc_id` and `status: "processing"`.
- A separate **upload consumer** (PDF processor stub) pops jobs from the queue, fetches the file from object storage, extracts text (stub for PDF), chunks it, and pushes chunk payloads to the existing `kre-general:crawler:chunks` queue so the indexer can index them like crawled content.

### Upload API

- **Service:** `backend/services/upload_service/app.py`
- **Endpoint:** `POST /api/v1/upload/file`
  - **Request:** `multipart/form-data`
    - `file` (required): binary file
    - `doc_type` (optional): `"pdf"` | `"image"` | `"audio"` (default `"pdf"`)
  - **Response:** **202 Accepted**
    - `doc_id`: UUID string
    - `status`: `"processing"`
    - `eta_seconds`: approximate seconds until processing completes (e.g. 60)
  - **Errors:**
    - 400: empty file, invalid `doc_type`, or file type/size validation failure (from store)
    - 502: storage or queue failure

### Store & Queue

- **Module:** `backend/services/upload_service/store.py`
  - **Environment:**
    - `REDIS_URL`, `UPLOAD_QUEUE_KEY` (default `kre-general:upload:queue`)
    - `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET` (default `kre-general-uploads`), `S3_SECURE`
    - `UPLOAD_MAX_FILE_BYTES` (default 50MB)
  - **Flow:**
    1. Validate size and allowed type (PDF, image, audio extensions/content types).
    2. Generate `doc_id` (UUID), object key `{doc_id}/{filename}`.
    3. Create bucket if missing; upload file to MinIO/S3.
    4. Push JSON payload to Redis list `UPLOAD_QUEUE_KEY`: `doc_id`, `bucket`, `object_name`, `doc_type`, `filename`, `content_type`.
  - **Returns:** `(doc_id, object_name)`.

### PDF Processor

- **Module:** `backend/services/upload_service/pdf_processor.py`
  - **Environment:** Same Redis/S3 as store; `CHUNKS_QUEUE_KEY` (default `kre-general:crawler:chunks`).
  - **Flow:**
    1. `LPOP` from `UPLOAD_QUEUE_KEY`.
    2. Fetch object from MinIO by `bucket` and `object_name`.
    3. **Text extraction (Week 21):** For PDF bytes (or `doc_type=pdf`), uses PyMuPDF to extract text from all pages; for non-PDF, decodes as UTF-8. Returns `(text, page_count)`; empty on failure. **Phase 3 Batch 1:** Text is cleaned (`clean_extracted_text`), then sanity checks: min content length (100 chars), max pages (1000); if failed, status `"failed"`. See **phase2-pdf-extraction-general.md** and **phase3-multimodal-remaining-plan.md**.
    4. If extraction returns empty text or sanity checks fail → `process_one_upload` returns `None` → status set to `"failed"`.
    5. If text extracted → chunk text (same semantics as `document_processor` chunker: ~800 chars, 200 overlap).
    6. Push each chunk to `CHUNKS_QUEUE_KEY` with:
       - `doc_id`, `chunk_index`, `total_chunks`, `url` = `upload://{doc_id}`, `title` = filename, `content`, `domain` = `"general"`, `content_hash` = `""`, `doc_type`.
  - **CLI:** `python -m backend.services.upload_service.pdf_processor --limit 50` (run from repo root with `PYTHONPATH=backend` or equivalent).

### Chunk Shape (Uploaded Documents)

Chunks pushed by the upload consumer match the shape expected by the existing indexer:

- `doc_id`, `chunk_index`, `total_chunks`, `url`, `title`, `content`, `domain`, `content_hash`, `doc_type`
- `url` for uploads is `upload://{doc_id}` so they can be distinguished from crawled pages.

### Image & Audio

- The API accepts `doc_type` `image` and `audio`; storage and enqueue are the same.
- Processing for image/audio is **not** implemented in Week 19; they remain in the queue until a future consumer is added.

### Tests

- **Location:** `backend/tests/test_upload_service.py`
- **Coverage:** Upload endpoint (202, 400 for invalid doc_type/empty/size, 502 propagation), health; PDF processor `extract_text_stub`, `_chunk_text`, and `process_one_upload` with mocked MinIO.

### Dependencies

- **Backend:**
  - `minio` (S3-compatible client) added in `backend/pyproject.toml` for Week 19.
  - `pymupdf` (PDF text extraction) added in `backend/pyproject.toml` for Week 21.

### Upload status (Week 20)

- Clients can poll **GET /api/v1/upload/status/{doc_id}** to see when processing is done. Status is stored in Redis and updated by the PDF processor. See **phase2-upload-status-general.md** for details.

### PDF Extraction (Week 21)

- **Real PDF extraction:** Week 21 replaces the Week 19 stub with PyMuPDF-based extraction. Uploaded PDFs now contribute searchable text content to the RAG index. See **phase2-pdf-extraction-general.md** for implementation details.

### Later iterations

- **Image and audio processing:** The API accepts `doc_type` image and audio; storage and enqueue are implemented. Dedicated consumers to extract text (or embeddings) from images and audio will be added in a later iteration.
