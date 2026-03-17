## General Domain Upload Status API – Phase 2, Sprint 7 (Week 20)

**Scope:** General domain only. This document describes the upload status API so clients can poll by `doc_id` to see when processing is done.

### Overview

- After uploading a file via `POST /api/v1/upload/file`, the client receives a `doc_id`. Status is stored in Redis and updated by the upload consumer (PDF processor).
- **GET /api/v1/upload/status/{doc_id}** returns the current status payload or **404** if the `doc_id` is unknown or the key has expired.

### Status values

- **processing** – File is stored and queued; consumer has not yet finished (or has not picked it up).
- **completed** – Consumer has processed the file and pushed chunks to the indexer pipeline. Payload may include `chunk_count`.
- **failed** – Processing failed (e.g. MinIO fetch error, invalid payload). Payload includes `error` (string).

### Implementation

- **Module:** `backend/services/upload_service/status.py`
  - **Redis key:** `{UPLOAD_STATUS_KEY_PREFIX}{doc_id}` (default `kre-general:upload:status:{doc_id}`).
  - **Value:** JSON object: `status`, optional `created_at`, `completed_at`, `chunk_count`, `error`.
  - **TTL:** `UPLOAD_STATUS_TTL_SECONDS` (default 604800 = 7 days).
  - **Helpers:**
    - `set_upload_status(doc_id, status, **extra)` – Write status and set TTL.
    - `get_upload_status(doc_id)` – Return parsed payload or `None`.

### Who sets status

1. **Upload service** (`store.py`): After enqueueing, calls `set_upload_status(doc_id, "processing")`.
2. **PDF processor** (`pdf_processor.run_upload_consumer`): After successfully pushing all chunks, calls `set_upload_status(doc_id, "completed", chunk_count=len(chunks))`. If `process_one_upload` returns `None`, calls `set_upload_status(doc_id, "failed", error="Processing failed")`.

### API

- **GET /api/v1/upload/status/{doc_id}**
  - **Response 200:** JSON body with at least `status`; may include `created_at`, `completed_at`, `chunk_count`, `error`.
  - **Response 404:** `{"detail": "Upload not found"}` when the key is missing or expired.

### Tests

- **Location:** `backend/tests/test_upload_service.py`
- **Coverage:** Status endpoint returns 404 when `get_upload_status` returns `None`; returns 200 with `processing`, `completed` (with `chunk_count`), and `failed` (with `error`) when status is present.
