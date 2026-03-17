# General Domain – Image Processing Guide (Phase 3 Batch 3)

**Scope:** General domain backend only. This guide describes image upload validation and the image processing pipeline.

## Supported formats

- **JPEG** (`.jpg`, `.jpeg`) – `image/jpeg`
- **PNG** (`.png`) – `image/png`
- **WEBP** (`.webp`) – `image/webp`
- **TIFF** (`.tiff`, `.tif`) – `image/tiff`

Max file size: **50MB** (same as upload limit).

## Validation (P3-M8)

Before storage, image uploads are validated when `doc_type=image`:

1. **Magic bytes** – File content is checked against known image signatures. Declared `content_type` must match.
2. **Resolution** – Width and height must be within configured bounds (default **100–10000** pixels each). Environment variables:
   - `UPLOAD_IMAGE_MIN_WIDTH`, `UPLOAD_IMAGE_MAX_WIDTH`
   - `UPLOAD_IMAGE_MIN_HEIGHT`, `UPLOAD_IMAGE_MAX_HEIGHT`

Validation runs in `store_and_enqueue`; on failure a `ValueError` is raised and the client receives **400**.

## Processing pipeline (P3-M9, P3-M10)

1. File is stored in MinIO and a job is pushed to `kre-general:upload:queue` with `doc_type=image`.
2. The **image consumer** (`backend/services/upload_service/image_processor.py`) pops image jobs only (non-image jobs are re-queued).
3. Image bytes are fetched from MinIO and sent to the **vision API** (OpenAI) with a fixed prompt asking for a detailed, searchable description.
4. The description is pushed as a single chunk to `kre-general:crawler:chunks` with `doc_type=image`, `url=upload://{doc_id}`. The existing indexer embeds and indexes it like other chunks.
5. Upload status is set to **completed** (with `chunk_count=1`) or **failed** (with `error`).

## Vision API

- **Provider:** OpenAI (vision-capable model).
- **Environment:** `OPENAI_API_KEY` (required for description); `VISION_MODEL` (default `gpt-4o-mini`).
- If the API key is missing or the call fails, the chunk content is set to a fallback message and the job still completes so the upload is not lost.

## Running the image consumer

From repo root with `PYTHONPATH` set to the backend root:

```bash
python -m backend.services.upload_service.image_processor --limit 50
```

Run this as a separate process (or worker) alongside the PDF consumer. Both consume from the same queue and only process their own `doc_type`.

## Tests

- **Validators:** `tests/test_validators.py` – empty file, JPEG/PNG acceptance, resolution rejection, unknown magic.
- **Image processor:** `tests/test_image_processor.py` – invalid payload, mocked MinIO + vision (chunk shape, fallback when vision returns empty).
