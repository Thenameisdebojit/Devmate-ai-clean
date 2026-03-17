"""
Self-consistency core: N samples with varying temperature, claim extraction, consensus (Sprint 7 Phase B).
"""

from __future__ import annotations

import os
import re
from typing import Any, Dict, List

import httpx

from backend.services.citation_verifier.core import extract_claims

MODEL_ROUTER_URL = os.environ.get("MODEL_ROUTER_URL", "http://localhost:8002").rstrip("/")
TIMEOUT_GENERATE = float(os.environ.get("RAG_GATEWAY_TIMEOUT_GENERATE", "60"))


def _build_rag_prompt(query: str, hits: list[dict[str, Any]]) -> str:
    """Build context + question prompt (mirrors rag_gateway.clients.build_rag_prompt)."""
    context_parts = []
    for i, h in enumerate(hits[:15], start=1):
        title = (h.get("title") or "").strip() or "Source"
        snippet = (h.get("snippet") or "").strip()[:500]
        context_parts.append(f"[{i}] {title}: {snippet}")
    context = "\n\n".join(context_parts)
    return (
        "Use the following sources to answer the question. Cite with [1], [2], etc.\n\n"
        f"{context}\n\nQuestion: {query}"
    )


def _normalize_claim(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


async def run_n_samples(
    query: str,
    hits: list[dict[str, Any]],
    n_samples: int = 3,
    user_tier: str = "free",
) -> tuple[list[str], str]:
    """
    Call model_router N times with varying temperature. Returns (list of response texts, model_used).
    """
    prompt = _build_rag_prompt(query, hits)
    # Spread temperatures in [0.2, 0.9] so responses differ
    temperatures = [0.2 + (0.7 * i / max(1, n_samples - 1)) for i in range(n_samples)] if n_samples > 1 else [0.5]
    responses: list[str] = []
    model_used = "unknown"

    async with httpx.AsyncClient(timeout=TIMEOUT_GENERATE) as client:
        for temp in temperatures[:n_samples]:
            r = await client.post(
                f"{MODEL_ROUTER_URL}/api/v1/generate",
                json={"query": prompt, "user_tier": user_tier, "temperature": temp},
            )
            r.raise_for_status()
            data = r.json()
            output = (data.get("output") or "").strip()
            responses.append(output)
            if data.get("model_used"):
                model_used = data["model_used"]

    return responses, model_used


def consensus_from_responses(response_texts: list[str], n: int | None = None) -> tuple[list[dict[str, Any]], float]:
    """
    Extract claims from each response; deduplicate by normalized text; compute agreement rate per claim.
    Returns (consensus_claims, overall_agreement_rate).
    consensus_claims: list of { "text": str, "agreement_rate": float, "support_count": int }.
    overall_agreement_rate: mean of agreement_rates, or 0.0 if no claims.
    """
    n = n or len(response_texts)
    if n == 0:
        return [], 0.0

    # claim_normalized -> (original_text, set of response indices where it appeared)
    claim_to_indices: Dict[str, tuple[str, set[int]]] = {}

    for idx, text in enumerate(response_texts):
        claims = extract_claims(text)
        for c in claims:
            norm = _normalize_claim(c.text)
            if not norm:
                continue
            if norm not in claim_to_indices:
                claim_to_indices[norm] = (c.text, set())
            claim_to_indices[norm][1].add(idx)

    consensus_claims: List[Dict[str, Any]] = []
    for norm, (original, indices) in claim_to_indices.items():
        support_count = len(indices)
        agreement_rate = support_count / n
        consensus_claims.append({
            "text": original,
            "agreement_rate": round(agreement_rate, 4),
            "support_count": support_count,
        })

    # Sort by agreement_rate descending
    consensus_claims.sort(key=lambda x: (x["agreement_rate"], x["text"]), reverse=True)

    if not consensus_claims:
        return consensus_claims, 0.0
    overall = sum(c["agreement_rate"] for c in consensus_claims) / len(consensus_claims)
    return consensus_claims, round(overall, 4)


async def self_consistency_run(
    query: str,
    hits: list[dict[str, Any]],
    n_samples: int = 3,
    user_tier: str = "free",
) -> dict[str, Any]:
    """
    Full self-consistency pipeline: N samples, then consensus. Returns dict with
    consensus_claims, agreement_rate, responses (optional), model_used.
    """
    responses, model_used = await run_n_samples(query, hits, n_samples=n_samples, user_tier=user_tier)
    consensus_claims, agreement_rate = consensus_from_responses(responses, n=len(responses))
    return {
        "consensus_claims": consensus_claims,
        "agreement_rate": agreement_rate,
        "responses": responses,
        "model_used": model_used,
        "n_samples": len(responses),
    }
