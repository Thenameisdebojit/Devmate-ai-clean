from __future__ import annotations

"""
General Domain Citation Verifier API (Phase 2 – Sprint 7, Week 17).

Non-streaming verification service:
- POST /api/v1/verify-citations
"""

from typing import Any, Dict, List, Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field

from .core import (
    Claim,
    VERIFY_MODE_ENHANCED,
    extract_claims_enhanced,
    verify_claims,
    verify_claims_enhanced,
)


app = FastAPI(title="General Domain Citation Verifier", version="0.1.0")


class SourceInput(BaseModel):
    id: int
    title: Optional[str] = None
    url: Optional[str] = None
    snippet: str


class VerifyRequest(BaseModel):
    response_text: str = Field(..., description="LLM response text with [N] citations")
    sources: List[SourceInput]
    min_confidence: float = Field(
        0.5,
        ge=0.0,
        le=1.0,
        description="Threshold for marking a claim as verified",
    )


class ClaimVerification(BaseModel):
    text: str
    citation_ids: List[int]
    status: str
    confidence: float


class VerifyResponse(BaseModel):
    claims: List[ClaimVerification]


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/api/v1/verify-citations", response_model=VerifyResponse)
async def verify_citations(payload: VerifyRequest) -> Any:
    claims: List[Claim] = extract_claims_enhanced(payload.response_text)

    sources_by_id = {s.id: s.snippet for s in payload.sources}

    if VERIFY_MODE_ENHANCED:
        verified = verify_claims_enhanced(
            claims=claims,
            sources_by_id=sources_by_id,
            min_confidence=payload.min_confidence,
        )
    else:
        verified = verify_claims(
            claims=claims,
            sources_by_id=sources_by_id,
            min_confidence=payload.min_confidence,
        )

    return VerifyResponse(
        claims=[ClaimVerification(**c) for c in verified],  # type: ignore[arg-type]
    )

