from __future__ import annotations

"""
Hallucination scoring helpers for General Domain.

These functions operate on citation_verifier outputs to derive:
- Overall hallucination score
- Basic metrics for monitoring and analysis
"""

from dataclasses import dataclass
from typing import Iterable, List, Mapping


@dataclass
class ClaimResult:
    text: str
    citation_ids: List[int]
    status: str  # "verified" | "unverified" | "no_citation"
    confidence: float


def compute_hallucination_score(claims: Iterable[Mapping[str, object]]) -> float:
    """
    Compute a simple hallucination score in [0,1]:
    - 0.0 = all claims verified
    - 1.0 = all claims unverified or without citations
    """
    claims_list = list(claims)
    if not claims_list:
        return 0.0

    hallucinated = 0
    total = 0
    for c in claims_list:
        status = str(c.get("status", "unverified"))
        if status in ("unverified", "no_citation"):
            hallucinated += 1
        total += 1

    if total == 0:
        return 0.0
    return hallucinated / total


def summarize_claims(claims: Iterable[Mapping[str, object]]) -> Mapping[str, object]:
    """
    Produce a small metrics summary from citation_verifier-style outputs.
    """
    total = 0
    verified = 0
    unverified = 0
    no_citation = 0
    confidence_sum = 0.0

    for c in claims:
        total += 1
        status = str(c.get("status", "unverified"))
        conf = float(c.get("confidence", 0.0) or 0.0)
        confidence_sum += conf

        if status == "verified":
            verified += 1
        elif status == "unverified":
            unverified += 1
        elif status == "no_citation":
            no_citation += 1
        else:
            unverified += 1

    avg_conf = confidence_sum / total if total > 0 else 0.0
    hallucination_score = compute_hallucination_score(claims)

    # D3: confidence_level for UI (green/yellow/red). Bands: 0–0.3 high, 0.3–0.6 medium, >0.6 low
    if hallucination_score <= 0.3:
        confidence_level = "high"
    elif hallucination_score <= 0.6:
        confidence_level = "medium"
    else:
        confidence_level = "low"

    return {
        "total_claims": total,
        "verified": verified,
        "unverified": unverified,
        "no_citation": no_citation,
        "average_confidence": avg_conf,
        "hallucination_score": hallucination_score,
        "confidence_level": confidence_level,
    }

