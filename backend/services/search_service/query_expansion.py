"""
Query expansion for retrieval augmentation (Sprint 1b – Phase 2 production).

Rule-based expansion: produce 2–4 query variants to improve recall.
No LLM dependency; suitable for search_service. Optional LLM expansion can be added later.
"""

from __future__ import annotations

import os
import re
from typing import List

# Max number of variants to generate (including original)
EXPANSION_MAX_VARIANTS = int(os.environ.get("SEARCH_EXPANSION_MAX_VARIANTS", "4"))
# Min query length (in words) to consider for expansion
EXPANSION_MIN_WORDS = int(os.environ.get("SEARCH_EXPANSION_MIN_WORDS", "3"))


def _normalize(q: str) -> str:
    return " ".join((q or "").strip().split())


def expand_query_lightweight(query: str, max_variants: int = 4) -> List[str]:
    """
    Generate 2–4 query variants for retrieval augmentation.

    Strategy:
    - Original query is always first.
    - Add "overview" / "explain" style variant.
    - Add "what is" / "how does" variant if not already present.
    - Optionally add a variant that focuses on key terms (long queries).

    Returns a list of unique queries, with the original first. No duplicates.
    """
    q = _normalize(query)
    if not q:
        return []

    seen: set[str] = set()
    variants: List[str] = []

    def _add(v: str) -> None:
        n = _normalize(v)
        if n and n not in seen and len(variants) < max_variants:
            seen.add(n)
            variants.append(n)

    _add(q)

    q_lower = q.lower()

    # "Overview of X" / "X overview" (helps with conceptual recall)
    if "overview" not in q_lower and "explain" not in q_lower:
        _add(f"overview of {q}")
    if len(variants) < max_variants and "what is" not in q_lower and "what are" not in q_lower:
        _add(f"what is {q}")

    # For longer queries (e.g. "Python machine learning libraries comparison"), add a shorter focus
    words = q.split()
    if len(words) >= EXPANSION_MIN_WORDS and len(variants) < max_variants:
        # Last few words often carry the main intent (e.g. "libraries comparison" -> "comparison")
        tail = " ".join(words[-2:]) if len(words) >= 2 else words[-1]
        if tail.lower() != q_lower and _normalize(tail) not in seen:
            _add(tail)

    return variants[:max_variants]
