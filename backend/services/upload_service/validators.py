"""
Upload validators (Phase 3 Batch 3 & 4).

- P3-M8: Image validation (magic bytes, resolution, size).
- P3-M12: Audio validation (format, duration, size).
"""

from __future__ import annotations

import os
from io import BytesIO

# Image: resolution limits (Phase 3 P3-M8)
IMAGE_MIN_WIDTH = int(os.environ.get("UPLOAD_IMAGE_MIN_WIDTH", "100"))
IMAGE_MAX_WIDTH = int(os.environ.get("UPLOAD_IMAGE_MAX_WIDTH", "10000"))
IMAGE_MIN_HEIGHT = int(os.environ.get("UPLOAD_IMAGE_MIN_HEIGHT", "100"))
IMAGE_MAX_HEIGHT = int(os.environ.get("UPLOAD_IMAGE_MAX_HEIGHT", "10000"))

# Audio: max duration seconds (Phase 3 P3-M12)
AUDIO_MAX_DURATION_SECONDS = int(os.environ.get("UPLOAD_AUDIO_MAX_DURATION_SECONDS", "7200"))  # 2h


# Magic bytes (first few bytes) for image formats
IMAGE_MAGIC = {
    "image/jpeg": ([b"\xff\xd8\xff"], False),
    "image/png": ([b"\x89PNG\r\n\x1a\n"], False),
    "image/webp": ([b"RIFF"], True),  # WEBP: RIFF....WEBP at offset 8
    "image/tiff": ([b"II*\x00", b"MM\x00*"], False),
}

# Magic for audio formats
AUDIO_MAGIC = {
    "audio/mpeg": [b"ID3", b"\xff\xfb", b"\xff\xfa", b"\xff\xf3", b"\xff\xf2"],
    "audio/wav": [b"RIFF"],
    "audio/x-wav": [b"RIFF"],
    "audio/ogg": [b"OggS"],
}


def _check_magic(data: bytes, allowed: list[bytes], webp_only: bool = False) -> bool:
    """Return True if data starts with one of the allowed magic byte sequences."""
    if not data or not allowed:
        return False
    if webp_only and len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return True
    for mag in allowed:
        if len(mag) <= len(data) and data[: len(mag)] == mag:
            return True
    return False


def validate_image(file_bytes: bytes, content_type: str, filename: str) -> None:
    """
    Validate image upload: magic bytes and resolution (Phase 3 P3-M8).
    Raises ValueError with a message if invalid.
    """
    if not file_bytes or len(file_bytes) < 12:
        raise ValueError("Image file is empty or too small")

    content_type = (content_type or "").strip().lower()
    magic_ok = False
    detected_ct = None
    for ct, (magics, webp_only) in IMAGE_MAGIC.items():
        if _check_magic(file_bytes, magics, webp_only=webp_only):
            magic_ok = True
            detected_ct = ct
            if content_type and ct != content_type:
                raise ValueError(f"Declared type {content_type} does not match file content (detected as {ct})")
            break
    if not magic_ok:
        raise ValueError(
            "Image format not recognized (expected JPEG, PNG, WEBP, or TIFF magic bytes)"
        )

    try:
        from PIL import Image
        img = Image.open(BytesIO(file_bytes))
        img.load()
        w, h = img.size
    except Exception as e:
        raise ValueError(f"Image could not be opened: {e}") from e

    if w < IMAGE_MIN_WIDTH or w > IMAGE_MAX_WIDTH:
        raise ValueError(
            f"Image width {w} is outside allowed range {IMAGE_MIN_WIDTH}-{IMAGE_MAX_WIDTH}"
        )
    if h < IMAGE_MIN_HEIGHT or h > IMAGE_MAX_HEIGHT:
        raise ValueError(
            f"Image height {h} is outside allowed range {IMAGE_MIN_HEIGHT}-{IMAGE_MAX_HEIGHT}"
        )


def validate_audio(file_bytes: bytes, content_type: str, filename: str) -> None:
    """
    Validate audio upload: magic bytes and duration (Phase 3 P3-M12).
    Raises ValueError with a message if invalid.
    """
    if not file_bytes or len(file_bytes) < 4:
        raise ValueError("Audio file is empty or too small")

    content_type = (content_type or "").strip().lower()
    magic_ok = False
    for ct, magics in AUDIO_MAGIC.items():
        if _check_magic(file_bytes, magics):
            magic_ok = True
            break
    if not magic_ok:
        raise ValueError(
            "Audio format not recognized (expected MP3, WAV, or OGG magic bytes)"
        )

    duration_sec = _get_audio_duration_sec(file_bytes, content_type)
    if duration_sec is not None and duration_sec > AUDIO_MAX_DURATION_SECONDS:
        raise ValueError(
            f"Audio duration {duration_sec}s exceeds maximum {AUDIO_MAX_DURATION_SECONDS}s"
        )


def _get_audio_duration_sec(file_bytes: bytes, content_type: str) -> float | None:
    """Return duration in seconds or None if unknown."""
    try:
        import io
        with io.BytesIO(file_bytes) as buf:
            try:
                from pydub import AudioSegment
                if "mpeg" in content_type or "mp3" in content_type:
                    seg = AudioSegment.from_mp3(buf)
                elif "wav" in content_type:
                    seg = AudioSegment.from_wav(buf)
                elif "ogg" in content_type:
                    seg = AudioSegment.from_ogg(buf)
                else:
                    seg = AudioSegment.from_file(buf)
                return len(seg) / 1000.0
            except ImportError:
                pass
        return None
    except Exception:
        return None
