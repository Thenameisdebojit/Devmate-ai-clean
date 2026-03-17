"""
LLM-generated summary and action items for audio transcripts (Phase 2 Sprint 3).
Uses OpenAI if OPENAI_API_KEY is set; otherwise returns empty summary (backward compatible).
"""

from __future__ import annotations

import os
from typing import Any


def summarize_transcript(transcript: str, diarized_text: str | None = None) -> dict[str, Any]:
    """
    Generate 2–3 paragraph summary and optional action items from transcript.
    Returns {"summary": str, "action_items": list[str]}.
    If LLM unavailable, returns summary="", action_items=[].
    """
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key or not transcript.strip():
        return {"summary": "", "action_items": []}

    text_for_llm = transcript
    if diarized_text and diarized_text.strip():
        text_for_llm = diarized_text

    try:
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
        prompt = """You are summarizing an audio transcript. Provide:
1. A concise summary in 2-3 paragraphs (main topics, decisions, outcomes).
2. A short bullet list of action items or next steps, if any (otherwise say "None").

Format your response exactly as:
SUMMARY:
<your summary paragraphs>

ACTION ITEMS:
- item 1
- item 2
(or "None" if no action items)
"""
        response = client.chat.completions.create(
            model=os.environ.get("AUDIO_SUMMARY_MODEL", "gpt-4o-mini"),
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": text_for_llm[:12000]},  # cap length
            ],
            max_tokens=1024,
        )
        content = (response.choices[0].message.content or "").strip()
        summary = ""
        action_items: list[str] = []
        if "ACTION ITEMS:" in content:
            parts = content.split("ACTION ITEMS:", 1)
            summary = parts[0].replace("SUMMARY:", "").strip()
            rest = parts[1].strip()
            if rest.lower() != "none":
                for line in rest.split("\n"):
                    line = line.strip()
                    if line.startswith("-"):
                        line = line[1:].strip()
                    if line:
                        action_items.append(line)
        else:
            summary = content.replace("SUMMARY:", "").strip()
        return {"summary": summary, "action_items": action_items}
    except Exception:
        return {"summary": "", "action_items": []}
