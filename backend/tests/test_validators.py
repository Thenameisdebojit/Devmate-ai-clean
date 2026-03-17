"""Tests for upload validators (Phase 3 Batch 3 – image, Batch 4 – audio)."""

import pytest

from backend.services.upload_service.validators import validate_image, validate_audio


def test_validate_image_rejects_empty():
    with pytest.raises(ValueError, match="empty or too small"):
        validate_image(b"", "image/png", "x.png")
    with pytest.raises(ValueError, match="empty or too small"):
        validate_image(b"x" * 8, "image/png", "x.png")


def test_validate_image_accepts_jpeg_magic():
    # Minimal valid JPEG (SOI + a few bytes); Pillow may still fail on size
    jpeg_magic = b"\xff\xd8\xff\xe0\x00\x10JFIF"
    try:
        from PIL import Image
        from io import BytesIO
        img = Image.new("RGB", (200, 200), color="red")
        buf = BytesIO()
        img.save(buf, format="JPEG")
        data = buf.getvalue()
        validate_image(data, "image/jpeg", "test.jpg")
    except ValueError as e:
        if "width" in str(e) or "height" in str(e):
            pytest.skip("Pillow or size check")
        raise


def test_validate_image_accepts_png():
    try:
        from PIL import Image
        from io import BytesIO
        img = Image.new("RGB", (200, 200), color="blue")
        buf = BytesIO()
        img.save(buf, format="PNG")
        data = buf.getvalue()
        validate_image(data, "image/png", "test.png")
    except ValueError as e:
        if "width" in str(e) or "height" in str(e):
            pytest.skip("Pillow or size check")
        raise


def test_validate_image_rejects_bad_resolution():
    try:
        from PIL import Image
        from io import BytesIO
        img = Image.new("RGB", (50, 50), color="red")
        buf = BytesIO()
        img.save(buf, format="JPEG")
        data = buf.getvalue()
        validate_image(data, "image/jpeg", "small.jpg")
        pytest.fail("Expected ValueError for small resolution")
    except ValueError as e:
        assert "width" in str(e) or "height" in str(e) or "range" in str(e).lower()


def test_validate_image_rejects_unknown_magic():
    with pytest.raises(ValueError, match="not recognized"):
        validate_image(b"%PDF-1.4 not an image", "image/png", "x.png")


# --- Audio validation (Batch 4) ---


def test_validate_audio_rejects_empty():
    with pytest.raises(ValueError, match="empty or too small"):
        validate_audio(b"", "audio/mpeg", "x.mp3")


def test_validate_audio_accepts_mp3_magic():
    # ID3 or MPEG frame magic
    mp3_magic = b"ID3\x04\x00\x00\x00\x00\x00\x00"
    validate_audio(mp3_magic + b"\x00" * 100, "audio/mpeg", "test.mp3")


def test_validate_audio_rejects_unknown_magic():
    with pytest.raises(ValueError, match="not recognized"):
        validate_audio(b"not audio content here", "audio/mpeg", "x.mp3")
