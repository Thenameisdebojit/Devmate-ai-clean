"""
Tests for query expansion (Sprint 1b – retrieval augmentation).
"""

import pytest

from backend.services.search_service.query_expansion import expand_query_lightweight


def test_expand_query_lightweight_returns_original_first() -> None:
    variants = expand_query_lightweight("machine learning", max_variants=4)
    assert len(variants) >= 1
    assert variants[0] == "machine learning"


def test_expand_query_lightweight_adds_variants() -> None:
    variants = expand_query_lightweight("Python", max_variants=4)
    assert len(variants) >= 1
    assert "Python" in variants
    # May add "overview of Python", "what is Python", etc.
    assert all(isinstance(v, str) and v.strip() for v in variants)


def test_expand_query_lightweight_respects_max_variants() -> None:
    for max_v in (1, 2, 4):
        variants = expand_query_lightweight("quantum computing", max_variants=max_v)
        assert len(variants) <= max_v


def test_expand_query_lightweight_no_duplicates() -> None:
    variants = expand_query_lightweight("test query", max_variants=4)
    assert len(variants) == len(set(variants))


def test_expand_query_lightweight_empty_returns_empty() -> None:
    assert expand_query_lightweight("") == []
    assert expand_query_lightweight("   ") == []
