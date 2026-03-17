from __future__ import annotations

"""
Cross-source consensus scoring for retrieved documents (Sprint 5 – TASK 2.2.3).

Goal: if multiple retrieved documents express the same (or very similar) claim,
we slightly boost those documents' scores to reflect higher consensus.

This module operates purely on snippets in the current result set; it does not
consult external stores. It is intentionally lightweight and optional.
"""

import os
import re
from typing import Dict, Iterable, List, Tuple

from .retrieval import RetrievedDocument


CONSENSUS_ENABLED = os.environ.get("SEARCH_CONSENSUS_ENABLED", "0").strip().lower() in (
    "1",
    "true",
    "yes",
)
CONSENSUS_BOOST = float(os.environ.get("SEARCH_CONSENSUS_BOOST", "0.2"))
CONSENSUS_MODE = os.environ.get("SEARCH_CONSENSUS_MODE", "lexical").strip().lower()


def _split_sentences(text: str) -> List[str]:
    """
    Very simple sentence splitter: split on .!? and trim.
    Only keep reasonably long sentences to avoid noise.
    """
    raw = re.split(r"[.!?]+", text or "")
    out: List[str] = []
    for s in raw:
        s_norm = re.sub(r"\s+", " ", s).strip()
        if len(s_norm) >= 30:
            out.append(s_norm)
    return out


def _compute_lexical_consensus(
    docs: List[RetrievedDocument],
) -> Dict[str, Tuple[float, float]]:
    """
    Lexical consensus over normalized sentences.
    Returns: url -> (multiplier, consensus_fraction)
    """
    n = len(docs)
    if n == 0:
        return {}

    sentence_to_docs: Dict[str, set[int]] = {}
    doc_sentences: List[List[str]] = []

    for idx, d in enumerate(docs):
        sentences = _split_sentences(d.snippet or "")
        doc_sentences.append(sentences)
        for s in sentences:
            sentence_to_docs.setdefault(s, set()).add(idx)

    out: Dict[str, Tuple[float, float]] = {}
    for idx, d in enumerate(docs):
        sentences = doc_sentences[idx]
        if not sentences:
            continue
        max_consensus = 0.0
        for s in sentences:
            support = len(sentence_to_docs.get(s, set()))
            if support <= 1:
                continue
            consensus = support / n
            if consensus > max_consensus:
                max_consensus = consensus
        if max_consensus > 0.0:
            mult = 1.0 + CONSENSUS_BOOST * max_consensus
            out[d.url] = (mult, max_consensus)
    return out


def _compute_semantic_consensus(
    docs: List[RetrievedDocument],
) -> Dict[str, Tuple[float, float]]:
    """
    Semantic consensus using embeddings of full snippets.
    Returns: url -> (multiplier, consensus_fraction).
    Falls back to lexical consensus if sentence-transformers is unavailable.
    """
    try:
        from sentence_transformers import SentenceTransformer
        import numpy as np
    except Exception:
        # Semantic mode requested but deps missing; fall back to lexical
        return _compute_lexical_consensus(docs)

    n = len(docs)
    if n == 0:
        return {}

    texts = [(d.snippet or "").strip() for d in docs]
    if not any(texts):
        return {}

    model = SentenceTransformer(os.environ.get("SEARCH_CONSENSUS_MODEL", "all-MiniLM-L6-v2"))
    embs = model.encode(texts)

    # Cosine similarity matrix
    import numpy as np  # type: ignore[no-redef]

    embs = np.asarray(embs)
    norms = np.linalg.norm(embs, axis=1, keepdims=True) + 1e-9
    embs_norm = embs / norms
    sim_matrix = embs_norm @ embs_norm.T

    threshold = float(os.environ.get("SEARCH_CONSENSUS_SIM_THRESHOLD", "0.85"))

    out: Dict[str, Tuple[float, float]] = {}
    for i, d in enumerate(docs):
        # Count docs (including self) with similarity >= threshold
        sims = sim_matrix[i]
        support = int((sims >= threshold).sum())
        if support <= 1:
            continue
        consensus = support / n
        mult = 1.0 + CONSENSUS_BOOST * consensus
        out[d.url] = (mult, consensus)
    return out


def compute_consensus(
    docs: Iterable[RetrievedDocument],
) -> Dict[str, Tuple[float, float]]:
    """
    Compute consensus multiplier and consensus_fraction per document URL.
    Returns: url -> (multiplier, consensus_fraction).
    """
    if not CONSENSUS_ENABLED:
        return {}

    docs_list = list(docs)
    if not docs_list:
        return {}

    mode = CONSENSUS_MODE
    if mode == "semantic":
        return _compute_semantic_consensus(docs_list)
    if mode == "auto":
        # Try semantic; fall back to lexical if model unavailable
        res = _compute_semantic_consensus(docs_list)
        if res:
            return res
        return _compute_lexical_consensus(docs_list)
    # Default: lexical
    return _compute_lexical_consensus(docs_list)


def compute_consensus_multipliers(docs: Iterable[RetrievedDocument]) -> Dict[str, float]:
    """
    Compute a consensus multiplier per document URL.

    Algorithm (lexical, sentence-level):
    - For each doc, split snippet into sentences (normalized).
    - Build a map: sentence -> set of doc indices that contain it.
    - For each doc, compute the max consensus over its sentences:
        consensus = (#docs containing that sentence) / total_docs
    - Multiplier = 1 + CONSENSUS_BOOST * consensus  (in [1, 1+CONSENSUS_BOOST]).

    Returns mapping url -> multiplier. If consensus is disabled or docs empty,
    returns an empty dict.
    """
    details = compute_consensus(docs)
    return {url: mult for url, (mult, _cons) in details.items()}

