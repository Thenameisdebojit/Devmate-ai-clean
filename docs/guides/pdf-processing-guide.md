# General Domain – PDF Processing Guide (Phase 2 & Phase 3)

**Scope:** General domain backend only. This guide summarizes the PDF upload and processing pipeline.

## Supported formats and limits

- **PDF** (`.pdf`), max **50MB**, max **1000 pages** (configurable).
- Text extraction: **PyMuPDF**. Optional **OCR** (Tesseract) for low-text pages.
- Optional **structure preservation** (headings → Markdown) and **table extraction** (Markdown tables).

## Pipeline overview

1. **Upload** – `POST /api/v1/upload/file` with `doc_type=pdf`. File stored in MinIO, job enqueued, status `processing`.
2. **PDF consumer** – Pops PDF jobs from `kre-general:upload:queue`, fetches from MinIO.
3. **Extraction** – If structure is enabled: structured Markdown (from font sizes) + table Markdown (pdfplumber). Otherwise: PyMuPDF text + OCR for pages with &lt; threshold characters.
4. **Cleaning** – Normalize whitespace, strip control characters.
5. **Sanity** – Reject if total content &lt; 100 chars or page count ≥ 1000.
6. **Chunking** – ~800 chars, 200 overlap; push to `kre-general:crawler:chunks` with `url=upload://{doc_id}`.
7. **Status** – Set `completed` (with `chunk_count`) or `failed` (with `error`).

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `UPLOAD_STRUCTURE_ENABLED` | `1` | Use structure + tables when available |
| `UPLOAD_OCR_ENABLED` | `1` | Run Tesseract on low-text pages |
| `UPLOAD_OCR_CHARS_THRESHOLD_PER_PAGE` | `50` | Below this → OCR |
| `TESSERACT_LANG` | `eng` | Tesseract language |
| `UPLOAD_MIN_CONTENT_LENGTH` | `100` | Min chars after extraction |
| `UPLOAD_MAX_PAGES` | `1000` | Max pages per document |

## Running the PDF consumer

```bash
python -m backend.services.upload_service.pdf_processor --limit 50
```

## References

- **phase2-file-upload-general.md** – Upload API, store, queue.
- **phase2-pdf-extraction-general.md** – PyMuPDF extraction, OCR (P3-M4).
- **phase3-multimodal-remaining-plan.md** – Batch 2 (structure, tables), Batch 1 (cleaning, sanity).
