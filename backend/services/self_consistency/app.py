"""
Self-consistency API (Sprint 7 Phase B). POST /api/v1/self-consistency.
"""

from __future__ import annotations

from typing import Any, List

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from .core import self_consistency_run

app = FastAPI(title="General Domain Self-Consistency", version="0.1.0")


class SourceInput(BaseModel):
    id: int = 0
    title: str = ""
    url: str = ""
    snippet: str = ""


class SelfConsistencyRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4096)
    sources: List[SourceInput] = Field(default_factory=list, description="Retrieved hits as sources (id, title, url, snippet)")
    n_samples: int = Field(3, ge=1, le=10, description="Number of generations with varying temperature")
    user_tier: str = Field("free", description="free | pro | enterprise")


class ConsensusClaimOut(BaseModel):
    text: str
    agreement_rate: float
    support_count: int


class SelfConsistencyResponse(BaseModel):
    consensus_claims: List[ConsensusClaimOut]
    agreement_rate: float
    model_used: str
    n_samples: int
    responses: List[str] = Field(default_factory=list, description="Raw response texts from each sample")


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/v1/self-consistency")
async def post_self_consistency(payload: SelfConsistencyRequest) -> Any:
    """Run N generations with varying temperature; return consensus claims and agreement rate."""
    hits = [
        {"id": s.id, "title": s.title, "url": s.url, "snippet": s.snippet}
        for s in payload.sources
    ]
    try:
        out = await self_consistency_run(
            query=payload.query,
            hits=hits,
            n_samples=payload.n_samples,
            user_tier=payload.user_tier,
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Self-consistency failed: {e}") from e

    return SelfConsistencyResponse(
        consensus_claims=[ConsensusClaimOut(**c) for c in out["consensus_claims"]],
        agreement_rate=out["agreement_rate"],
        model_used=out["model_used"],
        n_samples=out["n_samples"],
        responses=out.get("responses") or [],
    )
