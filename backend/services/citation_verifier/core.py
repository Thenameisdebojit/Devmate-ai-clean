from __future__ import annotations

"""
Core citation verification logic for General Domain.

This is a lightweight, snippet-based verifier:
- Extracts sentences and associated [N] style citations
- Checks whether each claim sentence is approximately present in the cited source snippet(s)

Sprint 7 full: Optional spaCy-based sentence segmentation (Phase A1); semantic + NLI (A2–A4).
"""

import os
import re
from dataclasses import dataclass
from typing import Dict, Iterable, List, Optional

CITATION_PATTERN = re.compile(r"\[(\d+)\]")

# Phase A1: optional spaCy for sentence segmentation
USE_SPACY = os.environ.get("CITATION_VERIFIER_USE_SPACY", "0").strip().lower() in ("1", "true", "yes")
# Phase A2/A3: enhanced verification (semantic + NLI + combined score)
VERIFY_MODE_ENHANCED = os.environ.get("CITATION_VERIFIER_MODE", "lightweight").strip().lower() == "enhanced"
MIN_CONFIDENCE_ENHANCED = float(os.environ.get("CITATION_VERIFIER_MIN_CONFIDENCE", "0.7"))

_nlp = None
_semantic_model = None
_nli_pipeline = None


def _get_nlp():
    """Lazy-load spaCy model (en_core_web_sm). Returns None if unavailable or disabled."""
    global _nlp
    if not USE_SPACY:
        return None
    if _nlp is not None:
        return _nlp
    try:
        import spacy
        _nlp = spacy.load("en_core_web_sm")
        return _nlp
    except Exception:
        return None


@dataclass
class Claim:
    text: str
    citation_ids: List[int]


def extract_claims(response_text: str) -> List[Claim]:
    """
    Lightweight claim extraction (regex):
    - Split on sentence boundaries (.!?)
    - For each sentence, capture any [N] style citations
    - Strip citations from the claim text used for matching
    """
    sentences_raw = re.split(r"(?<=[.!?])\s+", response_text.strip())
    claims: List[Claim] = []

    for sent in sentences_raw:
        if not sent:
            continue
        ids = [int(m.group(1)) for m in CITATION_PATTERN.finditer(sent)]
        if not ids:
            continue
        clean = CITATION_PATTERN.sub("", sent).strip()
        if not clean:
            continue
        claims.append(Claim(text=clean, citation_ids=ids))

    return claims


def extract_claims_enhanced(response_text: str) -> List[Claim]:
    """
    Enhanced claim extraction (Sprint 7 Phase A1): use spaCy for sentence
    segmentation when available and CITATION_VERIFIER_USE_SPACY=1; otherwise
    fall back to regex-based extract_claims. Produces more accurate sentence
    boundaries for compound and complex sentences.
    """
    nlp = _get_nlp()
    if nlp is None:
        return extract_claims(response_text)

    text = response_text.strip()
    if not text:
        return []

    try:
        doc = nlp(text)
        claims: List[Claim] = []
        for sent in doc.sents:
            sent_text = sent.text.strip()
            if not sent_text:
                continue
            ids = [int(m.group(1)) for m in CITATION_PATTERN.finditer(sent_text)]
            if not ids:
                continue
            clean = CITATION_PATTERN.sub("", sent_text).strip()
            if not clean:
                continue
            claims.append(Claim(text=clean, citation_ids=ids))
        return claims
    except Exception:
        return extract_claims(response_text)


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def _snippet_matches_claim(claim_text: str, snippet: str) -> bool:
    """
    Simple heuristic: check if the normalized claim text (or a large portion of it)
    appears in the snippet.
    """
    claim_norm = _normalize(claim_text)
    snippet_norm = _normalize(snippet)

    if not claim_norm or not snippet_norm:
        return False

    # Exact substring
    if claim_norm in snippet_norm:
        return True

    # Token overlap heuristic
    claim_tokens = set(claim_norm.split())
    snippet_tokens = set(snippet_norm.split())
    if not claim_tokens:
        return False

    overlap = claim_tokens & snippet_tokens
    coverage = len(overlap) / len(claim_tokens)
    return coverage >= 0.6


def _score_substring(claim_text: str, snippet: str) -> float:
    """
    Substring/literal score in [0, 1]. 1.0 if claim is exact substring;
    else token overlap ratio (claim tokens covered by snippet). Phase A4.
    """
    claim_norm = _normalize(claim_text)
    snippet_norm = _normalize(snippet)
    if not claim_norm or not snippet_norm:
        return 0.0
    if claim_norm in snippet_norm:
        return 1.0
    claim_tokens = set(claim_norm.split())
    snippet_tokens = set(snippet_norm.split())
    if not claim_tokens:
        return 0.0
    overlap = len(claim_tokens & snippet_tokens) / len(claim_tokens)
    return min(1.0, overlap)


def _get_semantic_model():
    """Lazy-load sentence-transformers model (all-MiniLM-L6-v2). Returns None if unavailable."""
    global _semantic_model
    if _semantic_model is not None:
        return _semantic_model
    if not VERIFY_MODE_ENHANCED:
        return None
    try:
        from sentence_transformers import SentenceTransformer
        _semantic_model = SentenceTransformer("all-MiniLM-L6-v2")
        return _semantic_model
    except Exception:
        return None


def _score_semantic(claim_text: str, snippet: str) -> float:
    """
    Cosine similarity between claim and snippet embeddings. [0, 1].
    Returns -1.0 if model unavailable (caller should skip). Phase A2.
    """
    model = _get_semantic_model()
    if model is None:
        return -1.0
    try:
        import numpy as np
        embs = model.encode([claim_text, snippet])
        a, b = embs[0], embs[1]
        cos = float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))
        return max(0.0, min(1.0, (cos + 1) / 2.0))
    except Exception:
        return -1.0


def _get_nli_pipeline():
    """
    Lazy-load NLI cross-encoder (premise, hypothesis) -> entailment score.
    Returns None if unavailable. Phase A3.
    """
    global _nli_pipeline
    if _nli_pipeline is not None:
        return _nli_pipeline
    if not VERIFY_MODE_ENHANCED:
        return None
    try:
        from sentence_transformers import CrossEncoder
        _nli_pipeline = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")
        return _nli_pipeline
    except Exception:
        try:
            from sentence_transformers import CrossEncoder
            _nli_pipeline = CrossEncoder("cross-encoder/nli-deberta-v3-base")
            return _nli_pipeline
        except Exception:
            return None


def _score_entailment(claim_text: str, snippet: str) -> float:
    """
    NLI-style relevance: (snippet, claim) score from cross-encoder. [0, 1].
    Returns -1.0 if model unavailable. Phase A3.
    """
    pipe = _get_nli_pipeline()
    if pipe is None:
        return -1.0
    try:
        prem = (snippet or "")[:512]
        hyp = (claim_text or "")[:256]
        if not prem or not hyp:
            return 0.0
        score = pipe.predict([(prem, hyp)])
        if hasattr(score, "__len__") and len(score) > 0:
            s = float(score[0])
            return max(0.0, min(1.0, (s + 1) / 2.0))
        return 0.0
    except Exception:
        return -1.0


def _combined_confidence(
    claim_text: str, snippet: str, sim: float, sub: float, ent: float
) -> float:
    """
    Combined score: 0.3*similarity + 0.3*substring + 0.4*entailment.
    When sim or ent unavailable (-1), use available components and reweight. Phase A4.
    """
    has_sim = sim >= 0
    has_ent = ent >= 0
    if has_sim and has_ent:
        return 0.3 * sim + 0.3 * sub + 0.4 * ent
    if has_sim:
        return 0.5 * sim + 0.5 * sub
    if has_ent:
        return 0.4 * ent + 0.6 * sub
    return sub


def verify_claims_enhanced(
    claims: Iterable[Claim],
    sources_by_id: Dict[int, str],
    min_confidence: float | None = None,
) -> List[Dict[str, object]]:
    """
    Enhanced verification (Sprint 7 Phase A2–A4): semantic similarity + substring
    + NLI entailment, combined score 0.3/0.3/0.4, threshold 0.7. Falls back to
    verify_claims when enhanced models unavailable.
    """
    th = min_confidence if min_confidence is not None else MIN_CONFIDENCE_ENHANCED
    results: List[Dict[str, object]] = []

    for claim in claims:
        snippets: List[str] = []
        for cid in claim.citation_ids:
            s = sources_by_id.get(cid)
            if s:
                snippets.append(s)

        if not snippets:
            results.append(
                {
                    "text": claim.text,
                    "citation_ids": claim.citation_ids,
                    "status": "no_citation",
                    "confidence": 0.0,
                }
            )
            continue

        best_conf = 0.0
        for snip in snippets:
            sub = _score_substring(claim.text, snip)
            sim = _score_semantic(claim.text, snip)
            ent = _score_entailment(claim.text, snip)
            conf = _combined_confidence(claim.text, snip, sim, sub, ent)
            best_conf = max(best_conf, conf)

        status = "verified" if best_conf >= th else "unverified"
        results.append(
            {
                "text": claim.text,
                "citation_ids": claim.citation_ids,
                "status": status,
                "confidence": round(best_conf, 4),
            }
        )

    return results


def verify_claims(
    claims: Iterable[Claim],
    sources_by_id: Dict[int, str],
    min_confidence: float = 0.5,
) -> List[Dict[str, object]]:
    """
    Verify each claim against provided source snippets.

    Returns list of dicts:
      {
        "text": str,
        "citation_ids": [int],
        "status": "verified" | "unverified" | "no_citation",
        "confidence": float
      }
    """
    results: List[Dict[str, object]] = []

    for claim in claims:
        snippets: List[str] = []
        for cid in claim.citation_ids:
            snippet = sources_by_id.get(cid)
            if snippet:
                snippets.append(snippet)

        if not snippets:
            results.append(
                {
                    "text": claim.text,
                    "citation_ids": claim.citation_ids,
                    "status": "no_citation",
                    "confidence": 0.0,
                }
            )
            continue

        # Evaluate matches across all snippets
        matches = 0
        for snip in snippets:
            if _snippet_matches_claim(claim.text, snip):
                matches += 1

        if matches == 0:
            confidence = 0.0
            status = "unverified"
        else:
            # Simple confidence: fraction of cited sources that contain the claim
            confidence = matches / len(snippets)
            status = "verified" if confidence >= min_confidence else "unverified"

        results.append(
            {
                "text": claim.text,
                "citation_ids": claim.citation_ids,
                "status": status,
                "confidence": float(confidence),
            }
        )

    return results

