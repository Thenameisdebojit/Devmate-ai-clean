"""
General Domain File Upload API (Phase 2 – Sprint 7, Week 19).

POST /api/v1/upload/file – multipart, returns 202 with doc_id and status.
"""

from __future__ import annotations

from typing import Any, Dict

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from starlette.responses import JSONResponse

from .status import get_upload_status
from .store import store_and_enqueue

app = FastAPI(title="General Domain Upload Service", version="0.1.0")


@app.get("/")
async def root() -> Dict[str, str]:
    """Root route so GET / returns 200 and service info (avoids 404)."""
    return {
        "service": "DevMate Upload API",
        "health": "/health",
        "upload": "POST /api/v1/upload/file",
        "status": "GET /api/v1/upload/status/{doc_id}",
    }


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/api/v1/upload/status/{doc_id}")
async def upload_status(doc_id: str) -> Any:
    """
    Return processing status for an uploaded document.
    Returns 200 with status payload (processing | completed | failed) or 404 if unknown.
    """
    data = get_upload_status(doc_id)
    if data is None:
        raise HTTPException(status_code=404, detail="Upload not found")
    return data


@app.post("/api/v1/upload/file")
async def upload_file(
    file: UploadFile = File(...),
    doc_type: str = Form("pdf"),
) -> Any:
    """
    Accept a file upload (PDF, image, or audio), store to object storage,
    and enqueue for processing. Returns 202 Accepted.
    """
    if doc_type not in ("pdf", "image", "audio"):
        raise HTTPException(status_code=400, detail="doc_type must be pdf, image, or audio")

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty file")

    content_type = file.content_type or "application/octet-stream"
    filename = file.filename or "upload"

    try:
        doc_id, _ = store_and_enqueue(
            file_bytes=contents,
            filename=filename,
            content_type=content_type,
            doc_type=doc_type,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Storage or queue failed: {e}") from e

    return JSONResponse(
        status_code=202,
        content={
            "doc_id": doc_id,
            "status": "processing",
            "eta_seconds": 60,
        },
    )
