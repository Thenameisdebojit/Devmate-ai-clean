"""
Optional speaker diarization using pyannote (Phase 2 Sprint 3).
If pyannote and HUGGINGFACE_TOKEN are available, returns segments with speaker labels.
Otherwise returns empty list (backward compatible).
"""

from __future__ import annotations

import os
from typing import Any

# Env: HUGGINGFACE_TOKEN (optional), UPLOAD_AUDIO_DIARIZATION_ENABLED (default 1)


def diarize_audio(audio_path: str) -> list[dict[str, Any]]:
    """
    Run speaker diarization on an audio file. Returns list of
    {"start": float, "end": float, "speaker": str} (e.g. "SPEAKER_00").
    Returns [] if pyannote unavailable or disabled.
    """
    if os.environ.get("UPLOAD_AUDIO_DIARIZATION_ENABLED", "1").lower() in ("0", "false", "no"):
        return []
    token = os.environ.get("HUGGINGFACE_TOKEN", "").strip()
    if not token:
        return []

    try:
        from pyannote.audio import Pipeline
    except ImportError:
        return []

    try:
        pipeline = Pipeline.from_pretrained(
            "pyannote/speaker-diarization-3.1",
            use_auth_token=token,
        )
        diarization = pipeline(audio_path)
        out: list[dict[str, Any]] = []
        for turn, _, speaker in diarization.itertracks(yield_label=True):
            out.append({
                "start": turn.start,
                "end": turn.end,
                "speaker": str(speaker),
            })
        return out
    except Exception:
        return []


def assign_speakers_to_whisper_segments(
    whisper_segments: list[dict[str, Any]],
    diar_segments: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    For each Whisper segment, assign the speaker from diarization by maximum overlap.
    Returns copies of whisper segments with "speaker_id" added (e.g. "Speaker 1").
    """
    if not diar_segments:
        return list(whisper_segments)

    # Normalize speaker labels to "Speaker 1", "Speaker 2", ...
    seen: dict[str, int] = {}
    speaker_names: list[str] = []

    def norm(s: str) -> str:
        if s not in seen:
            seen[s] = len(seen) + 1
            speaker_names.append(f"Speaker {seen[s]}")
        return speaker_names[seen[s] - 1]

    out = []
    for seg in whisper_segments:
        start = float(seg.get("start", 0))
        end = float(seg.get("end", 0))
        best_speaker: str | None = None
        best_overlap = 0.0
        for d in diar_segments:
            ds, de = d["start"], d["end"]
            overlap = max(0, min(end, de) - max(start, ds))
            if overlap > best_overlap:
                best_overlap = overlap
                best_speaker = d["speaker"]
        new_seg = dict(seg)
        if best_speaker:
            new_seg["speaker_id"] = norm(best_speaker)
        out.append(new_seg)
    return out
