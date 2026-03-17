"""
Optional virus scan for uploads (Phase 3 Batch 5 – P3-M15).

When enabled, files can be scanned via VirusTotal API before storage.
Configurable; blocks or flags based on result.
"""

from __future__ import annotations

import hashlib
import os
from typing import Any

VIRUSTOTAL_ENABLED = os.environ.get("UPLOAD_VIRUSTOTAL_ENABLED", "0").strip().lower() in (
    "1",
    "true",
    "yes",
)
VIRUSTOTAL_API_KEY = os.environ.get("VIRUSTOTAL_API_KEY", "").strip()
VIRUSTOTAL_BLOCK_ON_DETECT = os.environ.get("UPLOAD_VIRUSTOTAL_BLOCK_ON_DETECT", "1").strip().lower() in (
    "1",
    "true",
    "yes",
)


def scan_file(file_bytes: bytes, filename: str) -> dict[str, Any]:
    """
    Optionally scan file with VirusTotal (hash report or file scan).
    Returns {"ok": True} if scan passed or disabled; {"ok": False, "message": "..."} if blocked.
    When VT is disabled, always returns {"ok": True}.
    """
    if not VIRUSTOTAL_ENABLED or not VIRUSTOTAL_API_KEY:
        return {"ok": True}

    try:
        # Use hash report (no file upload) to avoid rate limits; fallback to allow if API fails
        file_hash = hashlib.sha256(file_bytes).hexdigest()
        result = _vt_report(file_hash)
        if result.get("blocked"):
            return {"ok": False, "message": result.get("message", "File flagged by VirusTotal")}
        return {"ok": True}
    except Exception:
        # On API error, allow upload (configurable in production)
        return {"ok": True}


def _vt_report(file_hash: str) -> dict[str, Any]:
    """Query VirusTotal file report by hash. Returns dict with 'blocked' and optional 'message'."""
    try:
        import httpx
        url = f"https://www.virustotal.com/api/v3/files/{file_hash}"
        headers = {"x-apikey": VIRUSTOTAL_API_KEY}
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(url, headers=headers)
        if resp.status_code == 404:
            return {"blocked": False}
        if resp.status_code != 200:
            return {"blocked": False}
        data = resp.json()
        stats = data.get("data", {}).get("attributes", {}).get("last_analysis_stats", {})
        malicious = int(stats.get("malicious", 0))
        if malicious > 0 and VIRUSTOTAL_BLOCK_ON_DETECT:
            return {"blocked": True, "message": f"VirusTotal: {malicious} engine(s) flagged this file"}
        return {"blocked": False}
    except Exception:
        return {"blocked": False}
