"""
Store uploaded files to MinIO and enqueue for processing (General Domain).
"""

from __future__ import annotations

import json
import os
import uuid
from typing import Any

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")
UPLOAD_QUEUE_KEY = os.environ.get("UPLOAD_QUEUE_KEY", "kre-general:upload:queue")

# MinIO / S3-compatible
S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "localhost:9001")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "kre_dev")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "kre_dev_password")
S3_BUCKET = os.environ.get("S3_BUCKET", "kre-general-uploads")
S3_SECURE = os.environ.get("S3_SECURE", "0").lower() in ("1", "true", "yes")

MAX_FILE_BYTES = int(os.environ.get("UPLOAD_MAX_FILE_BYTES", "52428800"))  # 50MB

ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/tiff",
    "audio/mpeg",
}
ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tiff", ".tif", ".mp3"}


def _get_redis():
    import redis
    return redis.from_url(REDIS_URL)


def _get_minio_client():
    from minio import Minio
    secure = S3_SECURE
    # Support endpoint with or without scheme
    host = S3_ENDPOINT.replace("http://", "").replace("https://", "")
    return Minio(
        host,
        access_key=S3_ACCESS_KEY,
        secret_key=S3_SECRET_KEY,
        secure=secure,
    )


def ensure_bucket(client) -> None:
    if not client.bucket_exists(S3_BUCKET):
        client.make_bucket(S3_BUCKET)


def store_and_enqueue(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    doc_type: str = "pdf",
) -> tuple[str, str]:
    """
    Store file in MinIO and push job to Redis queue.
    Returns (doc_id, object_name).
    """
    if len(file_bytes) > MAX_FILE_BYTES:
        raise ValueError(f"File size exceeds {MAX_FILE_BYTES} bytes")

    ext = os.path.splitext(filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS and content_type not in ALLOWED_CONTENT_TYPES:
        raise ValueError("File type not allowed")

    if doc_type == "image":
        from .validators import validate_image
        validate_image(file_bytes, content_type, filename)
    if doc_type == "audio":
        from .validators import validate_audio
        validate_audio(file_bytes, content_type, filename)

    try:
        from .virus_scan import VIRUSTOTAL_ENABLED, scan_file
        if VIRUSTOTAL_ENABLED:
            scan_result = scan_file(file_bytes, filename)
            if not scan_result.get("ok"):
                raise ValueError(scan_result.get("message", "File scan failed"))
    except ImportError:
        pass

    doc_id = str(uuid.uuid4())
    object_name = f"{doc_id}/{filename}"

    client = _get_minio_client()
    ensure_bucket(client)

    from io import BytesIO
    client.put_object(
        S3_BUCKET,
        object_name,
        BytesIO(file_bytes),
        length=len(file_bytes),
        content_type=content_type or "application/octet-stream",
    )

    payload: dict[str, Any] = {
        "doc_id": doc_id,
        "bucket": S3_BUCKET,
        "object_name": object_name,
        "doc_type": doc_type,
        "filename": filename,
        "content_type": content_type,
    }
    r = _get_redis()
    r.rpush(UPLOAD_QUEUE_KEY, json.dumps(payload, ensure_ascii=False))

    from .status import set_upload_status
    set_upload_status(doc_id, "processing")

    return doc_id, object_name
