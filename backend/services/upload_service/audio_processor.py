"""
Audio upload consumer (Phase 3 Batch 4 – P3-M13, P3-M14; Phase 2 Sprint 3 – diarization + summary).

Pops audio jobs from kre-general:upload:queue, fetches from MinIO,
transcribes with OpenAI Whisper, optionally diarizes (pyannote), chunks by time (~30s)
with speaker labels, generates LLM summary + action items, pushes chunks, sets status.
"""

from __future__ import annotations

import json
import os
from tempfile import NamedTemporaryFile
from typing import Any

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")
UPLOAD_QUEUE_KEY = os.environ.get("UPLOAD_QUEUE_KEY", "kre-general:upload:queue")
CHUNKS_QUEUE_KEY = os.environ.get("CHUNKS_QUEUE_KEY", "kre-general:crawler:chunks")

S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "localhost:9001")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "kre_dev")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "kre_dev_password")
S3_SECURE = os.environ.get("S3_SECURE", "0").lower() in ("1", "true", "yes")

WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "whisper-1")
CHUNK_DURATION_SEC = int(os.environ.get("UPLOAD_AUDIO_CHUNK_DURATION_SEC", "30"))
AUDIO_SUMMARY_ENABLED = os.environ.get("UPLOAD_AUDIO_SUMMARY_ENABLED", "1").lower() not in ("0", "false", "no")


def _get_redis():
    import redis
    return redis.from_url(REDIS_URL)


def _get_minio_client():
    from minio import Minio
    host = S3_ENDPOINT.replace("http://", "").replace("https://", "")
    return Minio(host, access_key=S3_ACCESS_KEY, secret_key=S3_SECRET_KEY, secure=S3_SECURE)


def _transcribe_with_whisper(audio_bytes: bytes, filename: str) -> tuple[str, list[dict[str, Any]]]:
    """
    Call OpenAI Whisper API. Returns (full_text, segments) where segments have start/end/text.
    On failure returns ("", []).
    """
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        return ("", [])

    try:
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
        ext = os.path.splitext(filename)[1].lower() or ".mp3"
        with NamedTemporaryFile(suffix=ext, delete=False) as f:
            f.write(audio_bytes)
            path = f.name
        try:
            return _transcribe_with_whisper_from_path(path, client)
        finally:
            try:
                os.unlink(path)
            except Exception:
                pass
    except Exception:
        return ("", [])


def _transcribe_with_whisper_from_path(
    path: str, client: Any = None
) -> tuple[str, list[dict[str, Any]]]:
    """Transcribe from file path. Used when we keep temp file for diarization."""
    if client is None:
        api_key = os.environ.get("OPENAI_API_KEY", "").strip()
        if not api_key:
            return ("", [])
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
    try:
        with open(path, "rb") as f:
            transcript = client.audio.transcriptions.create(
                model=WHISPER_MODEL,
                file=f,
                response_format="verbose_json",
                timestamp_granularities=["segment"],
            )
        text = getattr(transcript, "text", "") or ""
        segments = getattr(transcript, "segments", None) or []
        return (text, segments)
    except Exception:
        return ("", [])


def _chunk_transcript_by_time(
    text: str, segments: list[dict[str, Any]], chunk_duration_sec: int
) -> list[tuple[str, float, float, str | None]]:
    """
    Split transcript into time-based chunks. Returns list of (chunk_text, start_sec, end_sec, speaker_id).
    speaker_id is optional (e.g. "Speaker 1"); None when no diarization.
    """
    if not segments:
        return [(text.strip(), 0.0, 0.0, None)] if text.strip() else []

    out: list[tuple[str, float, float, str | None]] = []
    current_lines: list[str] = []
    current_speakers: list[str] = []
    current_start: float | None = None
    current_end: float = 0.0

    for seg in segments:
        start = float(seg.get("start", 0))
        end = float(seg.get("end", 0))
        t = (seg.get("text") or "").strip()
        if not t:
            continue
        if current_start is None:
            current_start = start
        current_end = end
        current_lines.append(t)
        sid = seg.get("speaker_id")
        if sid:
            current_speakers.append(sid)
        if chunk_duration_sec > 0 and (current_end - current_start) >= chunk_duration_sec:
            majority = max(set(current_speakers), key=current_speakers.count) if current_speakers else None
            out.append((" ".join(current_lines), current_start, current_end, majority))
            current_lines = []
            current_speakers = []
            current_start = None
    if current_lines and current_start is not None:
        majority = max(set(current_speakers), key=current_speakers.count) if current_speakers else None
        out.append((" ".join(current_lines), current_start, current_end, majority))
    return out


def process_one_audio_upload(payload_json: str) -> tuple[list[dict[str, Any]], dict[str, Any]] | None:
    """
    Process one audio upload: fetch from MinIO, transcribe, optional diarization + summary,
    chunk, return (chunk dicts, status_extra) for status (summary, action_items, diarized_segments).
    Returns None on failure.
    """
    try:
        payload = json.loads(payload_json)
    except Exception:
        return None

    doc_id = payload.get("doc_id")
    bucket = payload.get("bucket")
    object_name = payload.get("object_name")
    filename = payload.get("filename", "audio")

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

    ext = os.path.splitext(filename)[1].lower() or ".mp3"
    temp_path: str | None = None
    try:
        with NamedTemporaryFile(suffix=ext, delete=False) as f:
            f.write(data)
            temp_path = f.name
        from openai import OpenAI
        api_key = os.environ.get("OPENAI_API_KEY", "").strip()
        if not api_key:
            return None
        client_openai = OpenAI(api_key=api_key)
        text, segments = _transcribe_with_whisper_from_path(temp_path, client_openai)
        if not text and not segments:
            return None

        # Optional diarization (Phase 2 Sprint 3)
        from .diarization import diarize_audio, assign_speakers_to_whisper_segments
        diar_segments = diarize_audio(temp_path)
        if diar_segments:
            segments = assign_speakers_to_whisper_segments(segments, diar_segments)

        # Build diarized_segments for status (Speaker 1: ... Speaker 2: ...)
        diarized_segments: list[dict[str, Any]] = []
        for seg in segments:
            diarized_segments.append({
                "start_sec": round(float(seg.get("start", 0)), 2),
                "end_sec": round(float(seg.get("end", 0)), 2),
                "speaker_id": seg.get("speaker_id") or "Speaker",
                "text": (seg.get("text") or "").strip(),
            })
        diarized_text = "\n".join(
            f'{s["speaker_id"]}: {s["text"]}' for s in diarized_segments if s["text"]
        ) if diarized_segments else None

        # Optional LLM summary (Phase 2 Sprint 3)
        status_extra: dict[str, Any] = {"diarized_segments": diarized_segments}
        if AUDIO_SUMMARY_ENABLED:
            from .audio_summary import summarize_transcript
            summary_result = summarize_transcript(text, diarized_text)
            status_extra["summary"] = summary_result.get("summary", "")
            status_extra["action_items"] = summary_result.get("action_items", [])
        else:
            status_extra["summary"] = ""
            status_extra["action_items"] = []

        chunks_data = _chunk_transcript_by_time(text, segments, CHUNK_DURATION_SEC)
        if not chunks_data:
            chunks_data = [(text, 0.0, 0.0, None)]

        out = []
        for i, item in enumerate(chunks_data):
            content, start_sec, end_sec, speaker_id = item
            url = f"upload://{doc_id}#t={int(start_sec)}"
            ch = {
                "doc_id": doc_id,
                "chunk_index": i,
                "total_chunks": len(chunks_data),
                "url": url,
                "title": filename,
                "content": content,
                "domain": "general",
                "content_hash": "",
                "doc_type": "audio",
                "start_sec": start_sec,
                "end_sec": end_sec,
            }
            if speaker_id:
                ch["speaker_id"] = speaker_id
            out.append(ch)
        return (out, status_extra)
    finally:
        if temp_path and os.path.exists(temp_path):
            try:
                os.unlink(temp_path)
            except Exception:
                pass


def run_audio_consumer(limit: int = 50) -> int:
    """Pop audio jobs from upload queue, process, push chunks, update status. Returns number processed."""
    import redis
    from .status import set_upload_status

    try:
        r = _get_redis()
    except redis.exceptions.ConnectionError as e:
        print(f"[AudioConsumer] Redis not available ({e}), skipping this cycle.")
        return 0

    processed = 0
    for _ in range(limit):
        try:
            raw = r.lpop(UPLOAD_QUEUE_KEY)
        except redis.exceptions.ConnectionError as e:
            print(f"[AudioConsumer] Redis connection lost ({e}), skipping remainder of cycle.")
            return processed
        if raw is None:
            break
        s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        doc_id = None
        try:
            payload = json.loads(s)
            if payload.get("doc_type") != "audio":
                r.rpush(UPLOAD_QUEUE_KEY, s)
                continue
            doc_id = payload.get("doc_id")
        except Exception:
            r.rpush(UPLOAD_QUEUE_KEY, s)
            continue

        result = process_one_audio_upload(s)
        if not result:
            set_upload_status(doc_id, "failed", error="Audio processing failed")
            processed += 1
            continue
        chunks, status_extra = result
        for ch in chunks:
            r.rpush(CHUNKS_QUEUE_KEY, json.dumps(ch, ensure_ascii=False))
        set_upload_status(doc_id, "completed", chunk_count=len(chunks), **status_extra)
        processed += 1
    return processed


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=50)
    args = ap.parse_args()
    n = run_audio_consumer(limit=args.limit)
    print(f"Processed {n} audio uploads")
