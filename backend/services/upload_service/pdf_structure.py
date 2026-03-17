"""
PDF structure preservation and table extraction (Phase 3 Batch 2).

- P3-M6: Convert PDF text to structured Markdown using PyMuPDF get_text("dict").
- P3-M7: Extract tables with pdfplumber and convert to Markdown tables.
"""

from __future__ import annotations

import os
from io import BytesIO
from typing import Any

# Env: enable structure preservation in pipeline (default on)
STRUCTURE_ENABLED = os.environ.get("UPLOAD_STRUCTURE_ENABLED", "1").strip().lower() in (
    "1",
    "true",
    "yes",
)


def _collect_font_sizes(page_dict: dict[str, Any]) -> list[float]:
    """Collect all font sizes from a page dict (PyMuPDF get_text('dict'))."""
    sizes: list[float] = []
    blocks = page_dict.get("blocks") or []
    for block in blocks:
        if block.get("type") != 0:
            continue
        for line in block.get("lines") or []:
            for span in line.get("spans") or []:
                s = span.get("size")
                if s is not None and isinstance(s, (int, float)):
                    sizes.append(float(s))
    return sizes


def _font_sizes_to_level_map(sizes: list[float]) -> dict[float, int]:
    """
    Map font sizes to heading levels (1=#, 2=##, 3=###, 0=paragraph).
    Largest size -> 1, next -> 2, next -> 3, rest -> 0.
    """
    if not sizes:
        return {}
    unique = sorted(set(sizes), reverse=True)
    level_by_size: dict[float, int] = {}
    for i, s in enumerate(unique):
        level_by_size[s] = min(i + 1, 3) if i < 3 else 0
    return level_by_size


def _block_to_markdown(block: dict[str, Any], size_to_level: dict[float, int]) -> str:
    """Convert one block (paragraph/heading) to Markdown lines."""
    lines_out: list[str] = []
    for line in block.get("lines") or []:
        line_parts: list[str] = []
        level = 0
        for span in line.get("spans") or []:
            text = (span.get("text") or "").strip()
            if not text:
                continue
            size = span.get("size")
            if size is not None:
                level = size_to_level.get(float(size), 0)
            line_parts.append(text)
        line_text = " ".join(line_parts).strip()
        if not line_text:
            continue
        if level == 1:
            lines_out.append("# " + line_text)
        elif level == 2:
            lines_out.append("## " + line_text)
        elif level == 3:
            lines_out.append("### " + line_text)
        else:
            lines_out.append(line_text)
    return "\n".join(lines_out) if lines_out else ""


def _dict_page_to_markdown(page_dict: dict[str, Any]) -> str:
    """Convert a single page dict from PyMuPDF get_text('dict') to Markdown."""
    sizes = _collect_font_sizes(page_dict)
    size_to_level = _font_sizes_to_level_map(sizes)
    parts: list[str] = []
    for block in page_dict.get("blocks") or []:
        if block.get("type") != 0:
            continue
        md = _block_to_markdown(block, size_to_level)
        if md:
            parts.append(md)
    return "\n\n".join(parts) if parts else ""


def extract_structured_markdown(
    data: bytes,
    content_type: str = "",
    doc_type: str = "pdf",
) -> tuple[str, int]:
    """
    Extract PDF to structured Markdown (headings + paragraphs) using font sizes.
    Returns (markdown_text, page_count). For non-PDF or on error, returns ("", 0).
    """
    is_pdf = (
        data.startswith(b"%PDF")
        or (content_type or "").startswith("application/pdf")
        or doc_type == "pdf"
    )
    if not is_pdf:
        return ("", 0)
    try:
        import fitz  # PyMuPDF

        doc = fitz.open(stream=data, filetype="pdf")
        page_parts: list[str] = []
        for i in range(len(doc)):
            page = doc[i]
            page_dict = page.get_text("dict")
            md = _dict_page_to_markdown(page_dict)
            if not md.strip():
                md = page.get_text().strip() or ""
            if md:
                page_parts.append(md)
            else:
                page_parts.append("")
        doc.close()
        full = "\n\n".join(p for p in page_parts if p).strip()
        return (full, len(page_parts))
    except Exception:
        return ("", 0)


def _table_rows_to_markdown(rows: list[list[str]]) -> str:
    """Convert table rows (list of list of cell strings) to a Markdown table."""
    if not rows:
        return ""
    # Escape pipe in cells
    def esc(s: str) -> str:
        return (s or "").replace("|", "\\|").replace("\n", " ").strip()

    rows_esc = [[esc(cell) for cell in row] for row in rows]
    if not rows_esc:
        return ""
    col_count = max(len(r) for r in rows_esc)
    for r in rows_esc:
        while len(r) < col_count:
            r.append("")
    lines: list[str] = []
    for i, row in enumerate(rows_esc):
        lines.append("| " + " | ".join(row) + " |")
        if i == 0:
            lines.append("| " + " | ".join("---" for _ in row) + " |")
    return "\n".join(lines)


def extract_tables_markdown(data: bytes) -> str:
    """
    Extract all tables from a PDF and return as a single Markdown string.
    Returns "" if not a PDF or no tables. Phase 3 P3-M7.
    """
    if not data.startswith(b"%PDF"):
        return ""
    try:
        import pdfplumber

        parts: list[str] = []
        with pdfplumber.open(BytesIO(data)) as pdf:
            for page in pdf.pages:
                tables = page.find_tables()
                for table in tables:
                    rows = table.extract()
                    if rows:
                        parts.append(_table_rows_to_markdown(rows))
        return "\n\n".join(parts).strip() if parts else ""
    except Exception:
        return ""
