from __future__ import annotations

"""
General Domain Hallucination Scoring API (Phase 2 – Sprint 7, Week 18).

Consumes citation_verifier-style outputs and returns an overall hallucination score and metrics.
"""

from typing import Any, Dict, List

from fastapi import FastAPI
from pydantic import BaseModel, Field

from .core import compute_hallucination_score, summarize_claims


app = FastAPI(title="General Domain Hallucination Scoring", version="0.1.0")


class ClaimInput(BaseModel):
    text: str
    citation_ids: List[int]
    status: str
    confidence: float


class ScoreRequest(BaseModel):
    claims: List[ClaimInput] = Field(
        ..., description="List of claim verification results from citation_verifier"
    )


class ScoreResponse(BaseModel):
    hallucination_score: float
    total_claims: int
    verified: int
    unverified: int
    no_citation: int
    average_confidence: float
    confidence_level: str = "medium"  # D3: "low" | "medium" | "high" for UI (green/yellow/red)


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/api/v1/hallucination-score", response_model=ScoreResponse)
async def hallucination_score(payload: ScoreRequest) -> Any:
    raw_claims = [c.model_dump() for c in payload.claims]
    summary = summarize_claims(raw_claims)

    return ScoreResponse(
        hallucination_score=float(summary["hallucination_score"]),
        total_claims=int(summary["total_claims"]),
        verified=int(summary["verified"]),
        unverified=int(summary["unverified"]),
        no_citation=int(summary["no_citation"]),
        average_confidence=float(summary["average_confidence"]),
        confidence_level=str(summary.get("confidence_level", "medium")),
    )

