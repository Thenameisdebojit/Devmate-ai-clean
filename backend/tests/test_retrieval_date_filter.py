"""
Tests for ES date-range filter (Sprint 5 Week 11 – TASK 2.1.1-A).
"""

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest

from backend.services.search_service.retrieval import bm25_search


def test_bm25_search_without_date_filter_when_disabled(monkeypatch):
    """When ES_ENABLE_DATE_FILTER=0, no date filter is applied."""
    monkeypatch.setenv("ES_ENABLE_DATE_FILTER", "0")

    mock_client = MagicMock()
    mock_client.search.return_value = {
        "hits": {
            "hits": [
                {
                    "_id": "doc1",
                    "_score": 1.0,
                    "_source": {
                        "url": "https://example.com/1",
                        "title": "Doc 1",
                        "content": "Content 1",
                        "domain": "general",
                    },
                }
            ]
        }
    }

    with patch("backend.services.search_service.retrieval._get_es_client", return_value=mock_client):
        results = bm25_search("test query", limit=10)

    assert len(results) == 1
    call_args = mock_client.search.call_args
    query_dict = call_args.kwargs["query"]
    assert "filter" not in query_dict.get("bool", {})


def test_bm25_search_with_date_filter_when_enabled(monkeypatch):
    """When ES_ENABLE_DATE_FILTER=1, date filter is applied using ES_DATE_RANGE_DAYS."""
    monkeypatch.setenv("ES_ENABLE_DATE_FILTER", "1")
    monkeypatch.setenv("ES_DATE_RANGE_DAYS", "365")

    mock_client = MagicMock()
    mock_client.search.return_value = {
        "hits": {
            "hits": [
                {
                    "_id": "doc1",
                    "_score": 1.0,
                    "_source": {
                        "url": "https://example.com/1",
                        "title": "Doc 1",
                        "content": "Content 1",
                        "domain": "general",
                    },
                }
            ]
        }
    }

    with patch("backend.services.search_service.retrieval._get_es_client", return_value=mock_client):
        results = bm25_search("test query", limit=10)

    assert len(results) == 1
    call_args = mock_client.search.call_args
    query_dict = call_args.kwargs["query"]
    bool_clause = query_dict.get("bool", {})
    assert "filter" in bool_clause
    filter_clauses = bool_clause["filter"]
    assert len(filter_clauses) == 1
    assert "range" in filter_clauses[0]
    assert "published_date" in filter_clauses[0]["range"]
    assert "gte" in filter_clauses[0]["range"]["published_date"]


def test_bm25_search_date_range_days_parameter_overrides_env(monkeypatch):
    """date_range_days parameter overrides ES_DATE_RANGE_DAYS env var."""
    monkeypatch.setenv("ES_ENABLE_DATE_FILTER", "1")
    monkeypatch.setenv("ES_DATE_RANGE_DAYS", "365")

    mock_client = MagicMock()
    mock_client.search.return_value = {"hits": {"hits": []}}

    with patch("backend.services.search_service.retrieval._get_es_client", return_value=mock_client):
        bm25_search("test query", limit=10, date_range_days=180)

    call_args = mock_client.search.call_args
    query_dict = call_args.kwargs["query"]
    filter_clauses = query_dict["bool"]["filter"]
    range_clause = filter_clauses[0]["range"]["published_date"]
    cutoff_date_str = range_clause["gte"]

    # Parse the cutoff date and verify it's ~180 days ago
    cutoff_date = datetime.fromisoformat(cutoff_date_str.replace("Z", "+00:00"))
    now = datetime.now(timezone.utc)
    days_diff = (now - cutoff_date).days
    assert 179 <= days_diff <= 181  # Allow 1-day tolerance


def test_bm25_search_date_filter_disabled_ignores_date_range_days(monkeypatch):
    """If ES_ENABLE_DATE_FILTER=0, date_range_days parameter is ignored."""
    monkeypatch.setenv("ES_ENABLE_DATE_FILTER", "0")

    mock_client = MagicMock()
    mock_client.search.return_value = {"hits": {"hits": []}}

    with patch("backend.services.search_service.retrieval._get_es_client", return_value=mock_client):
        bm25_search("test query", limit=10, date_range_days=180)

    call_args = mock_client.search.call_args
    query_dict = call_args.kwargs["query"]
    assert "filter" not in query_dict.get("bool", {})
