#!/usr/bin/env python3
"""
Ensure the Weaviate GeneralDocument schema exists (Sprint 5 – TASK 2.1.2-A).

This script is meant to be:
- **Repeatable**: safe to run multiple times.
- **Environment-aware**: respects WEAVIATE_URL and class name env vars.
- **Minimal-dependency**: uses only the standard library (urllib + json).

Usage:
  PYTHONPATH=<repo_root> python backend/scripts/weaviate_setup_general_schema.py
  WEAVIATE_URL=http://localhost:8081 PYTHONPATH=<repo_root> python backend/scripts/weaviate_setup_general_schema.py
"""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from typing import Any, Dict


WEAVIATE_URL = os.environ.get("WEAVIATE_URL", "http://localhost:8081").rstrip("/")
WEAVIATE_CLASS = os.environ.get("WEAVIATE_CLASS", "GeneralDocument")


@dataclass
class SetupResult:
    """Summary of schema setup operation."""

    url: str
    class_name: str
    created: bool
    skipped: bool
    error: str | None = None


def _http_request(method: str, path: str, body: Dict[str, Any] | None = None) -> tuple[int, Any]:
    """Minimal HTTP helper using urllib."""
    import urllib.request

    url = f"{WEAVIATE_URL}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method=method.upper(),
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            status = resp.getcode()
            raw = resp.read().decode("utf-8")
            try:
                parsed = json.loads(raw) if raw else None
            except json.JSONDecodeError:
                parsed = raw
            return status, parsed
    except Exception as exc:  # pragma: no cover - network failure paths
        raise RuntimeError(f"HTTP {method} {url} failed: {exc}") from exc


def build_general_document_class() -> Dict[str, Any]:
    """
    Return the GeneralDocument class definition matching docs/architecture/weaviate-schema-general.md.
    """
    return {
        "class": WEAVIATE_CLASS,
        "vectorizer": "text2vec-transformers",
        "moduleConfig": {
            "text2vec-transformers": {
                "vectorizeClassName": False,
            }
        },
        "properties": [
            {"name": "content", "dataType": ["text"]},
            {"name": "title", "dataType": ["string"]},
            {"name": "url", "dataType": ["string"]},
            {"name": "domain", "dataType": ["string"]},
            {"name": "publishedDate", "dataType": ["date"]},
            {"name": "authorityScore", "dataType": ["number"]},
            {"name": "documentType", "dataType": ["string"]},
            {"name": "chunk_index", "dataType": ["int"]},
        ],
    }


def ensure_general_document_schema() -> SetupResult:
    """
    Ensure the GeneralDocument class exists in Weaviate.

    - If the class exists: no-op (skipped=True).
    - If missing: creates the class (created=True).
    - On error: error message is populated.
    """
    try:
        status, schema = _http_request("GET", "/v1/schema")
    except Exception as exc:  # pragma: no cover - network/environment issues
        return SetupResult(url=WEAVIATE_URL, class_name=WEAVIATE_CLASS, created=False, skipped=False, error=str(exc))

    if status != 200:
        return SetupResult(
            url=WEAVIATE_URL,
            class_name=WEAVIATE_CLASS,
            created=False,
            skipped=False,
            error=f"Unexpected status from /v1/schema: {status}",
        )

    classes = schema.get("classes", []) if isinstance(schema, dict) else []
    existing = {c.get("class") for c in classes if isinstance(c, dict)}
    if WEAVIATE_CLASS in existing:
        return SetupResult(url=WEAVIATE_URL, class_name=WEAVIATE_CLASS, created=False, skipped=True, error=None)

    class_def = build_general_document_class()

    try:
        status, _ = _http_request("POST", "/v1/schema/classes", body=class_def)
    except Exception as exc:  # pragma: no cover - network/environment issues
        return SetupResult(url=WEAVIATE_URL, class_name=WEAVIATE_CLASS, created=False, skipped=False, error=str(exc))

    if status not in (200, 201):
        return SetupResult(
            url=WEAVIATE_URL,
            class_name=WEAVIATE_CLASS,
            created=False,
            skipped=False,
            error=f"Unexpected status creating class: {status}",
        )

    return SetupResult(url=WEAVIATE_URL, class_name=WEAVIATE_CLASS, created=True, skipped=False, error=None)


def main() -> int:
    result = ensure_general_document_schema()

    if result.error:
        print(
            f"Weaviate schema setup FAILED for class={result.class_name} url={result.url}: {result.error}",
            file=sys.stderr,
        )
        return 1

    if result.created:
        print(f"Weaviate schema CREATED for class={result.class_name} url={result.url}")
    elif result.skipped:
        print(f"Weaviate schema already exists for class={result.class_name} url={result.url} (no-op)")
    else:
        print(f"Weaviate schema UNKNOWN state for class={result.class_name} url={result.url}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())

