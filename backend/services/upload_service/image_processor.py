"""
Image upload consumer (Phase 3 Batch 3 – P3-M9, P3-M10).

Pops image jobs from kre-general:upload:queue, fetches from MinIO,
calls vision API (OpenAI) for description, pushes one chunk to crawler:chunks, sets status.
"""

from __future__ import annotations

import base64
import json
import os
from typing import Any

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")
UPLOAD_QUEUE_KEY = os.environ.get("UPLOAD_QUEUE_KEY", "kre-general:upload:queue")
CHUNKS_QUEUE_KEY = os.environ.get("CHUNKS_QUEUE_KEY", "kre-general:crawler:chunks")

S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "localhost:9001")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "kre_dev")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "kre_dev_password")
S3_SECURE = os.environ.get("S3_SECURE", "0").lower() in ("1", "true", "yes")

VISION_MODEL = os.environ.get("VISION_MODEL", "gpt-4o-mini")
VISION_PROMPT = (
    "Describe this image in detail for searchability: include any text visible, "
    "objects, layout, and key information. Output plain text only."
)


def _get_redis():
    import redis
    return redis.from_url(REDIS_URL)


def _get_minio_client():
    from minio import Minio
    host = S3_ENDPOINT.replace("http://", "").replace("https://", "")
    return Minio(host, access_key=S3_ACCESS_KEY, secret_key=S3_SECRET_KEY, secure=S3_SECURE)


def _describe_image_with_vision(image_bytes: bytes, content_type: str) -> str:
    """
    Call OpenAI vision API to get a text description of the image.
    Returns description or empty string on failure.
    """
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        return ""

    try:
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
        b64 = base64.b64encode(image_bytes).decode("utf-8")
        mime = content_type or "image/jpeg"
        if mime not in ("image/jpeg", "image/png", "image/gif", "image/webp"):
            mime = "image/jpeg"
        url = f"data:{mime};base64,{b64}"

        response = client.chat.completions.create(
            model=VISION_MODEL,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": VISION_PROMPT},
                        {"type": "image_url", "image_url": {"url": url}},
                    ],
                }
                ],
            max_tokens=1024,
        )
        if response.choices and response.choices[0].message.content:
            return response.choices[0].message.content.strip()
    except Exception:
        pass
    return ""


def process_one_image_upload(payload_json: str) -> list[dict[str, Any]] | None:
    """
    Process one image upload job: fetch from MinIO, get vision description, return one chunk dict.
    Returns None on failure.
    """
    try:
        payload = json.loads(payload_json)
    except Exception:
        return None

    doc_id = payload.get("doc_id")
    bucket = payload.get("bucket")
    object_name = payload.get("object_name")
    filename = payload.get("filename", "image")
    content_type = payload.get("content_type", "image/jpeg")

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

    description = _describe_image_with_vision(data, content_type)
    if not description:
        description = "(Image: no description available)"

    chunk = {
        "doc_id": doc_id,
        "chunk_index": 0,
        "total_chunks": 1,
        "url": f"upload://{doc_id}",
        "title": filename,
        "content": description,
        "domain": "general",
        "content_hash": "",
        "doc_type": "image",
    }
    return [chunk]


def run_image_consumer(limit: int = 50) -> int:
    """
    Pop jobs from upload queue; process only doc_type=image; push chunks and update status.
    Returns number of image jobs processed.
    """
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
            if payload.get("doc_type") != "image":
                r.rpush(UPLOAD_QUEUE_KEY, s)
                continue
            doc_id = payload.get("doc_id")
        except Exception:
            r.rpush(UPLOAD_QUEUE_KEY, s)
            continue

        chunks = process_one_image_upload(s)
        if not chunks:
            set_upload_status(doc_id, "failed", error="Image processing failed")
            processed += 1
            continue
        for ch in chunks:
            r.rpush(CHUNKS_QUEUE_KEY, json.dumps(ch, ensure_ascii=False))
        set_upload_status(doc_id, "completed", chunk_count=len(chunks))
        processed += 1
    return processed


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=50)
    args = ap.parse_args()
    n = run_image_consumer(limit=args.limit)
    print(f"Processed {n} image uploads")
