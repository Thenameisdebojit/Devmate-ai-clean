"""Tests for image upload consumer (Phase 3 Batch 3)."""

import json
from io import BytesIO
from unittest.mock import MagicMock, patch

from backend.services.upload_service.image_processor import (
    process_one_image_upload,
    _describe_image_with_vision,
)


def test_describe_image_returns_empty_without_api_key():
    with patch.dict("os.environ", {}, clear=False):
        # Ensure no key
        import os
        orig = os.environ.pop("OPENAI_API_KEY", None)
        try:
            out = _describe_image_with_vision(b"\xff\xd8\xff fake jpeg", "image/jpeg")
            assert out == ""
        finally:
            if orig is not None:
                os.environ["OPENAI_API_KEY"] = orig


def test_process_one_image_upload_returns_none_for_invalid_payload():
    assert process_one_image_upload("") is None
    assert process_one_image_upload("{}") is None
    assert process_one_image_upload('{"doc_id":"x"}') is None


def test_process_one_image_upload_returns_chunk_with_mocked_vision():
    payload = json.dumps({
        "doc_id": "img-123",
        "bucket": "kre-general-uploads",
        "object_name": "img-123/photo.jpg",
        "filename": "photo.jpg",
        "content_type": "image/jpeg",
    })
    mock_resp = MagicMock()
    mock_resp.read.return_value = b"\xff\xd8\xff fake jpeg content"
    mock_resp.close = MagicMock()
    mock_resp.release_conn = MagicMock()

    with patch("backend.services.upload_service.image_processor._get_minio_client") as m_client:
        client_mock = MagicMock()
        client_mock.get_object.return_value = mock_resp
        m_client.return_value = client_mock
        with patch("backend.services.upload_service.image_processor._describe_image_with_vision") as m_vision:
            m_vision.return_value = "A red landscape with mountains."
            chunks = process_one_image_upload(payload)
    assert chunks is not None
    assert len(chunks) == 1
    assert chunks[0]["doc_id"] == "img-123"
    assert chunks[0]["doc_type"] == "image"
    assert chunks[0]["url"] == "upload://img-123"
    assert "A red landscape" in chunks[0]["content"]


def test_process_one_image_upload_uses_fallback_when_vision_returns_empty():
    payload = json.dumps({
        "doc_id": "img-456",
        "bucket": "kre-general-uploads",
        "object_name": "img-456/pic.png",
        "filename": "pic.png",
        "content_type": "image/png",
    })
    mock_resp = MagicMock()
    mock_resp.read.return_value = b"\x89PNG\r\n\x1a\n"
    mock_resp.close = MagicMock()
    mock_resp.release_conn = MagicMock()

    with patch("backend.services.upload_service.image_processor._get_minio_client") as m_client:
        client_mock = MagicMock()
        client_mock.get_object.return_value = mock_resp
        m_client.return_value = client_mock
        with patch("backend.services.upload_service.image_processor._describe_image_with_vision") as m_vision:
            m_vision.return_value = ""
            chunks = process_one_image_upload(payload)
    assert chunks is not None
    assert len(chunks) == 1
    assert "no description available" in chunks[0]["content"]


# --- Audio processor (Batch 4) ---


def test_process_one_audio_upload_returns_none_for_invalid_payload():
    from backend.services.upload_service.audio_processor import process_one_audio_upload
    assert process_one_audio_upload("") is None
    assert process_one_audio_upload('{"doc_id":"x"}') is None


def test_process_one_audio_upload_returns_chunks_with_mocked_whisper():
    from backend.services.upload_service.audio_processor import (
        process_one_audio_upload,
        _chunk_transcript_by_time,
    )
    payload = json.dumps({
        "doc_id": "aud-123",
        "bucket": "kre-general-uploads",
        "object_name": "aud-123/rec.mp3",
        "filename": "rec.mp3",
    })
    mock_resp = MagicMock()
    mock_resp.read.return_value = b"ID3\x04\x00\x00" + b"\x00" * 200
    mock_resp.close = MagicMock()
    mock_resp.release_conn = MagicMock()

    with patch.dict("os.environ", {"OPENAI_API_KEY": "test-key"}, clear=False):
        with patch("backend.services.upload_service.audio_processor._get_minio_client") as m_client:
            client_mock = MagicMock()
            client_mock.get_object.return_value = mock_resp
            m_client.return_value = client_mock
            with patch("backend.services.upload_service.audio_processor._transcribe_with_whisper_from_path") as m_whisper:
                m_whisper.return_value = (
                    "Hello world. This is a test.",
                    [{"start": 0, "end": 2, "text": "Hello world."}, {"start": 2, "end": 4, "text": "This is a test."}],
                )
                with patch("backend.services.upload_service.diarization.diarize_audio", return_value=[]):
                    result = process_one_audio_upload(payload)
    assert result is not None
    chunks, status_extra = result
    assert len(chunks) >= 1
    assert chunks[0]["doc_id"] == "aud-123"
    assert chunks[0]["doc_type"] == "audio"
    assert "upload://aud-123" in chunks[0]["url"]
    assert "summary" in status_extra
    assert "diarized_segments" in status_extra
