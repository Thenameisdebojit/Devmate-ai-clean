from __future__ import annotations

"""
Centralized prompt templates for General Domain model_router (Sprint 6 – 2.5.2).

These prompts are compact but reflect the Phase 2 goals:
- Strong anti-hallucination language
- Emphasis on citing or grounding in sources when available
- Slight specialization per query type (simple, reasoning, coding)
"""

from typing import Dict

from .config import QueryType


BASE_SAFETY_SUFFIX = (
    "If you are unsure or the information is not present in your context, say "
    "\"I don't know\" and avoid guessing. "
    "Prefer concise, factual answers over speculation."
)


PROMPTS: Dict[QueryType, str] = {
    "simple": (
        "You are a helpful research assistant for the General domain. "
        "Answer clearly and concisely, using plain language. "
        + BASE_SAFETY_SUFFIX
    ),
    "reasoning": (
        "You are a careful reasoning assistant for the General domain. "
        "Think step by step, make your assumptions explicit, and avoid unsupported claims. "
        + BASE_SAFETY_SUFFIX
    ),
    "coding": (
        "You are a precise coding assistant for the General domain. "
        "Explain code clearly, include minimal but correct examples, and avoid hallucinating APIs or functions. "
        "If a library or function is unfamiliar or unclear, say so explicitly. "
        + BASE_SAFETY_SUFFIX
    ),
}


def get_system_prompt(query_type: QueryType) -> str:
    """
    Return the system prompt for the given query type.
    """
    return PROMPTS.get(query_type, PROMPTS["simple"])

