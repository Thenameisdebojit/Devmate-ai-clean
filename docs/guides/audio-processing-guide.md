# General Domain – Audio Processing Guide (Phase 3 Batch 4, Phase 2 Sprint 3)

**Scope:** General domain backend and frontend. This guide describes audio upload validation, the processing pipeline (transcription, optional diarization, LLM summary), and how to run and use it end-to-end.

## Supported formats

- **MP3** (`.mp3`) – `audio/mpeg`
- **WAV** – `audio/wav`, `audio/x-wav`
- **OGG** – `audio/ogg`

Max file size: **50MB**. Max duration: **2 hours** (configurable via `UPLOAD_AUDIO_MAX_DURATION_SECONDS`, default 7200).

## Validation (P3-M12)

When `doc_type=audio`, uploads are validated before storage:

1. **Magic bytes** – MP3 (ID3 or frame magic), WAV (RIFF), OGG (OggS).
2. **Duration** – If `pydub` is available, duration is checked against the max (default 2h). If duration cannot be determined, the upload is allowed.

Validation runs in `store_and_enqueue`; on failure the client receives **400**.

## Processing pipeline (P3-M13 + Phase 2 Sprint 3)

1. File is stored in MinIO and a job is pushed to `kre-general:upload:queue` with `doc_type=audio`.
2. The **audio consumer** (`backend/services/upload_service/audio_processor.py`) pops audio jobs only.
3. Audio bytes are sent to **OpenAI Whisper API** for transcription (with segment timestamps).
4. **Optional speaker diarization** (Phase 2 Sprint 3): If `HUGGINGFACE_TOKEN` is set and `pyannote.audio` is installed, speaker diarization runs (e.g. `pyannote/speaker-diarization-3.1`). Whisper segments are then labeled with "Speaker 1", "Speaker 2", etc. Chunks carry `speaker_id` when available.
5. **Optional LLM summary** (Phase 2 Sprint 3): If `UPLOAD_AUDIO_SUMMARY_ENABLED` is not disabled, the transcript is sent to an LLM (default `gpt-4o-mini` via `AUDIO_SUMMARY_MODEL`) to produce a 2–3 paragraph summary and a bullet list of action items. Stored in upload status.
6. The transcript is split into time-based chunks (default **30 seconds**). Each chunk includes `start_sec`, `end_sec`, and optional `speaker_id`; the chunk URL is `upload://{doc_id}#t={start_sec}`.
7. Chunks are pushed to `kre-general:crawler:chunks` with `doc_type=audio`. Status is set to **completed** or **failed** and includes `summary`, `action_items`, and `diarized_segments` (for display in the UI).

## Environment

- `OPENAI_API_KEY` – Required for Whisper; also used for LLM summary when enabled.
- `WHISPER_MODEL` – Default `whisper-1`.
- `UPLOAD_AUDIO_CHUNK_DURATION_SEC` – Target chunk length in seconds (default 30).
- `UPLOAD_AUDIO_DIARIZATION_ENABLED` – Set to `0` or `false` to disable diarization (default enabled when token/model available).
- `HUGGINGFACE_TOKEN` – Optional. Required for pyannote speaker diarization; accept conditions for `pyannote/speaker-diarization-3.1` (and segmentation model) on Hugging Face.
- `UPLOAD_AUDIO_SUMMARY_ENABLED` – Set to `0` or `false` to disable LLM summary (default enabled).
- `AUDIO_SUMMARY_MODEL` – LLM model for summary (default `gpt-4o-mini`).

## Optional: pyannote for diarization

To enable speaker diarization, install and configure:

```bash
pip install pyannote.audio
```

Create a Hugging Face token at [hf.co/settings/tokens](https://hf.co/settings/tokens) and accept the user conditions for the diarization and segmentation models. Set `HUGGINGFACE_TOKEN` in the environment. If the token is missing or diarization fails, the pipeline continues without speaker labels (backward compatible).

## Running the audio consumer

```bash
python -m backend.services.upload_service.audio_processor --limit 50
```

Run as a separate process alongside the PDF and image consumers.

## API and frontend (Phase 2 Sprint 3)

- **Next.js**
  - `POST /api/kre/upload/file` – Proxies to the Python upload service (requires `UPLOAD_SERVICE_URL`). Send `multipart/form-data` with `file` and `doc_type=audio`. Returns `202` with `doc_id`.
  - `GET /api/kre/upload/status/[docId]` – Returns Redis-backed status for the upload, including `summary`, `action_items`, and `diarized_segments` when processing is complete.
- **Frontend**
  - In the General domain, uploading an audio file (e.g. via the file/connectors menu) uses the KRE upload flow: proxy upload → poll status → when completed, a panel shows **Summary**, **Action items**, and **Transcript (by speaker)**. Ensure `UPLOAD_SERVICE_URL` points to the Python upload service and Redis is shared so that status is visible to the Next.js app.

## One-command start (Windows)

Running `start.bat` from the repo root will:

1. Install Node and (if missing) backend Python dependencies, including **pyannote-audio** (`backend/requirements.txt`).
2. Start Docker Compose (Redis, MinIO, etc.) if Docker is available.
3. Start the **Upload API** (port 8000) and **Audio Consumer** (polling loop) in separate windows.
4. Start the Next.js app (port 5000) with `REDIS_URL` and `UPLOAD_SERVICE_URL` set for General domain.

So all services required for audio upload, diarization, and summary are started from a single batch file.
