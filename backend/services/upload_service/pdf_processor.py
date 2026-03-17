"""
PDF processor for general-domain uploads (Week 21: real PDF extraction).

Pops jobs from kre-general:upload:queue, fetches file from MinIO,
extracts text using PyMuPDF, chunks, and pushes to kre-general:crawler:chunks.

Phase 3 (Batch 1): Text cleaning, sanity checks, per-page text quality + OCR hook.
Phase 3 (P3-M4): Tesseract OCR for low-text PDF pages.
Phase 3 (Batch 2): Structure preservation + table extraction (Markdown).
"""

from __future__ import annotations

import json
import os
import re
from io import BytesIO
from typing import Any

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")
UPLOAD_QUEUE_KEY = os.environ.get("UPLOAD_QUEUE_KEY", "kre-general:upload:queue")
CHUNKS_QUEUE_KEY = os.environ.get("CHUNKS_QUEUE_KEY", "kre-general:crawler:chunks")

S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "localhost:9001")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "kre_dev")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "kre_dev_password")
S3_SECURE = os.environ.get("S3_SECURE", "0").lower() in ("1", "true", "yes")

# Phase 3 Batch 1: sanity checks and OCR hook
MIN_CONTENT_LENGTH = int(os.environ.get("UPLOAD_MIN_CONTENT_LENGTH", "100"))
MAX_PAGES = int(os.environ.get("UPLOAD_MAX_PAGES", "1000"))
OCR_CHARS_THRESHOLD_PER_PAGE = int(os.environ.get("UPLOAD_OCR_CHARS_THRESHOLD_PER_PAGE", "50"))
# Phase 3 P3-M4: Tesseract OCR
OCR_ENABLED = os.environ.get("UPLOAD_OCR_ENABLED", "1").strip().lower() in ("1", "true", "yes")
TESSERACT_LANG = os.environ.get("TESSERACT_LANG", "eng").strip() or "eng"

# Hard safety limits for large PDFs to avoid MemoryError in chunking.
# MAX_CHARS caps cleaned text length; MAX_CHUNKS caps number of chunks.
# Defaults are conservative but overrideable via env.
MAX_CHARS = int(os.environ.get("UPLOAD_MAX_CHARS", "500000"))  # ~0.5MB of text by default
MAX_CHUNKS = int(os.environ.get("UPLOAD_MAX_CHUNKS", "3000"))


def _get_redis():
    import redis
    return redis.from_url(REDIS_URL)


def _get_minio_client():
    from minio import Minio
    host = S3_ENDPOINT.replace("http://", "").replace("https://", "")
    return Minio(host, access_key=S3_ACCESS_KEY, secret_key=S3_SECRET_KEY, secure=S3_SECURE)


def clean_extracted_text(text: str) -> str:
    """
    Clean PDF-extracted text before chunking (Phase 3 Batch 1).
    Normalizes whitespace, strips control characters, ensures valid line breaks.
    """
    if not text or not isinstance(text, str):
        return ""
    # Replace control chars (except \\n, \\r, \\t) with space
    text = "".join(c if c in "\n\r\t" or (ord(c) >= 32 and ord(c) != 127) else " " for c in text)
    # Collapse multiple spaces/newlines and strip
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s*\n\s*", "\n\n", text)
    return text.strip()


def get_pages_needing_ocr(per_page_texts: list[str], threshold: int | None = None) -> list[int]:
    """
    Return 0-based page indices where text length is below threshold (OCR hook).
    Used when integrating Tesseract: only those pages get OCR. Phase 3 Batch 1.
    """
    th = threshold if threshold is not None else OCR_CHARS_THRESHOLD_PER_PAGE
    return [i for i, t in enumerate(per_page_texts) if len((t or "").strip()) < th]


def _run_ocr_on_page(data: bytes, page_index: int, lang: str | None = None) -> str:
    """
    Render a single PDF page to image and run Tesseract OCR (Phase 3 P3-M4).
    Returns extracted text or empty string on failure (e.g. Tesseract not installed).
    """
    lang = lang or TESSERACT_LANG
    try:
        import fitz  # PyMuPDF
        from PIL import Image
        import pytesseract

        doc = fitz.open(stream=data, filetype="pdf")
        if page_index < 0 or page_index >= len(doc):
            doc.close()
            return ""
        page = doc[page_index]
        pix = page.get_pixmap()
        png_bytes = pix.tobytes("png")
        doc.close()
        img = Image.open(BytesIO(png_bytes))
        text = pytesseract.image_to_string(img, lang=lang)
        return (text or "").strip()
    except Exception:
        return ""


def extract_text_with_ocr(
    data: bytes, content_type: str = "", doc_type: str = "pdf"
) -> tuple[str, int]:
    """
    Extract text from PDF with OCR for low-text pages (Phase 3 P3-M4).
    For non-PDF, delegates to extract_text. Returns (full_text, page_count).
    """
    is_pdf = (
        data.startswith(b"%PDF")
        or (content_type or "").startswith("application/pdf")
        or doc_type == "pdf"
    )
    if not is_pdf:
        return extract_text(data, content_type=content_type, doc_type=doc_type)

    per_page = extract_text_per_page(data, content_type=content_type, doc_type=doc_type)
    if not per_page:
        return "", 0

    if OCR_ENABLED:
        low = get_pages_needing_ocr(per_page)
        for i in low:
            ocr_text = _run_ocr_on_page(data, i)
            if ocr_text:
                per_page[i] = ocr_text
    text = "\n\n".join(p or "" for p in per_page).strip()
    return (text, len(per_page))


def _chunk_text(text: str, chunk_size: int = 800, overlap: int = 200) -> list[str]:
    """Split text into overlapping chunks (same logic as document_processor)."""
    if not text or not text.strip():
        return []
    text = text.strip()
    if len(text) <= chunk_size:
        return [text] if text else []
    chunks = []
    separators = ["\n\n", "\n", ". ", " "]
    start = 0
    try:
        while start < len(text) and len(chunks) < MAX_CHUNKS:
            end = min(start + chunk_size, len(text))
            slice_ = text[start:end]
            if end < len(text):
                best_sep = -1
                for sep in separators:
                    idx = slice_.rfind(sep)
                    if idx > chunk_size // 2:
                        best_sep = idx
                        break
                if best_sep > 0:
                    slice_ = slice_[: best_sep + len(sep)].rstrip()
                    end = start + len(slice_)
            if slice_.strip():
                chunks.append(slice_.strip())
            start = end - overlap
            if start >= len(text):
                break
            if start < 0:
                start = end
    except MemoryError:
        # Return chunks built so far; caller can decide how to treat partial context.
        return chunks
    return chunks


def extract_text_per_page(data: bytes, content_type: str = "", doc_type: str = "pdf") -> list[str] | None:
    """
    Extract text per page for PDFs (for text-quality and OCR hook). Returns None for non-PDF.
    Phase 3 Batch 1.
    """
    is_pdf = (
        data.startswith(b"%PDF")
        or (content_type or "").startswith("application/pdf")
        or doc_type == "pdf"
    )
    if not is_pdf:
        return None
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(stream=data, filetype="pdf")
        text_parts = [doc[i].get_text() for i in range(len(doc))]
        doc.close()
        return text_parts
    except Exception:
        return []


def extract_text(data: bytes, content_type: str = "", doc_type: str = "pdf") -> tuple[str, int]:
    """
    Extract text from uploaded file. For PDFs uses PyMuPDF; for plain text decodes UTF-8.
    Returns (full_text, page_count). Empty text and 0 pages on failure.
    """
    is_pdf = (
        data.startswith(b"%PDF")
        or (content_type or "").startswith("application/pdf")
        or doc_type == "pdf"
    )

    if is_pdf:
        per_page = extract_text_per_page(data, content_type=content_type, doc_type=doc_type)
        if not per_page:
            return "", 0
        text = "\n\n".join(p or "" for p in per_page).strip()
        return (text, len(per_page))
    # Plain text or other formats
    try:
        decoded = data.decode("utf-8", errors="replace").strip() or ""
        return (decoded, 1)
    except Exception:
        return ("", 0)


def process_one_upload(payload_json: str) -> list[dict[str, Any]] | None:
    """
    Process one upload job: fetch from MinIO, extract text, chunk, return chunk dicts.
    Returns None on failure.
    """
    try:
        payload = json.loads(payload_json)
    except Exception:
        return None

    doc_id = payload.get("doc_id")
    bucket = payload.get("bucket")
    object_name = payload.get("object_name")
    doc_type = payload.get("doc_type", "pdf")
    filename = payload.get("filename", "upload")
    content_type = payload.get("content_type", "")

    if not doc_id or not bucket or not object_name:
        return None

    try:
        client = _get_minio_client()
        resp = client.get_object(bucket, object_name)
        data = resp.read()
        resp.close()
        resp.release_conn()
    except Exception:
        return None

    # Phase 3 Batch 2: optional structure + tables; else OCR path
    try:
        from .pdf_structure import (
            STRUCTURE_ENABLED,
            extract_structured_markdown,
            extract_tables_markdown,
        )
        if STRUCTURE_ENABLED and doc_type == "pdf":
            text, page_count = extract_structured_markdown(
                data, content_type=content_type, doc_type=doc_type
            )
            if text and page_count > 0:
                tables_md = extract_tables_markdown(data)
                if tables_md:
                    text = text + "\n\n" + tables_md
            if not text or page_count == 0:
                text, page_count = extract_text_with_ocr(
                    data, content_type=content_type, doc_type=doc_type
                )
        else:
            text, page_count = extract_text_with_ocr(
                data, content_type=content_type, doc_type=doc_type
            )
    except Exception:
        text, page_count = extract_text_with_ocr(
            data, content_type=content_type, doc_type=doc_type
        )
    if page_count >= MAX_PAGES:
        return None
    cleaned = clean_extracted_text(text)
    if len(cleaned) < MIN_CONTENT_LENGTH:
        return None
    if not cleaned:
        return None

    # Guard against very large PDFs by truncating cleaned text before chunking.
    truncated = False
    if len(cleaned) > MAX_CHARS:
        cleaned = cleaned[:MAX_CHARS]
        truncated = True

    chunks = _chunk_text(cleaned, chunk_size=800, overlap=200)
    if not chunks:
        # If chunking produced no chunks, return None
        return None

    out = []
    for i, c in enumerate(chunks):
        out.append({
            "doc_id": doc_id,
            "chunk_index": i,
            "total_chunks": len(chunks),
            "url": f"upload://{doc_id}",
            "title": filename,
            "content": c,
            "domain": "general",
            "content_hash": "",
            "doc_type": doc_type,
        })
    return out


def run_upload_consumer(limit: int = 50) -> int:
    """Pop from upload queue, process PDFs only, push chunks, update status. Returns number processed."""
    from .status import set_upload_status

    r = _get_redis()
    processed = 0
    for _ in range(limit):
        raw = r.lpop(UPLOAD_QUEUE_KEY)
        if raw is None:
            break
        s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        doc_id = None
        try:
            payload = json.loads(s)
            if payload.get("doc_type") != "pdf":
                r.rpush(UPLOAD_QUEUE_KEY, s)
                continue
            doc_id = payload.get("doc_id")
        except Exception:
            r.rpush(UPLOAD_QUEUE_KEY, s)
            continue

        try:
            chunks = process_one_upload(s)
        except MemoryError:
            if doc_id:
                set_upload_status(doc_id, "failed", error="PDF too large to process (out of memory)")
            continue
        except Exception as e:
            if doc_id:
                set_upload_status(doc_id, "failed", error=f"PDF processing error: {type(e).__name__}")
            continue

        if not chunks:
            if doc_id:
                set_upload_status(doc_id, "failed", error="Processing failed")
            continue
        for ch in chunks:
            r.rpush(CHUNKS_QUEUE_KEY, json.dumps(ch, ensure_ascii=False))
        if doc_id:
            set_upload_status(doc_id, "completed", chunk_count=len(chunks))
        processed += 1
    return processed


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=50)
    args = ap.parse_args()
    n = run_upload_consumer(limit=args.limit)
    print(f"Processed {n} uploads")
