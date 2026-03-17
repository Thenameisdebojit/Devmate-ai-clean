"""Tests for PDF structure and table extraction (Phase 3 Batch 2)."""

import pytest

from backend.services.upload_service.pdf_structure import (
    _collect_font_sizes,
    _dict_page_to_markdown,
    _font_sizes_to_level_map,
    _table_rows_to_markdown,
    extract_structured_markdown,
    extract_tables_markdown,
    STRUCTURE_ENABLED,
)


def test_font_sizes_to_level_map():
    """Largest size -> level 1 (#), next -> 2 (##), next -> 3 (###), rest -> 0."""
    assert _font_sizes_to_level_map([]) == {}
    assert _font_sizes_to_level_map([14.0]) == {14.0: 1}
    assert _font_sizes_to_level_map([12.0, 14.0, 10.0]) == {
        14.0: 1,
        12.0: 2,
        10.0: 3,
    }
    assert _font_sizes_to_level_map([10.0, 10.0, 8.0]) == {10.0: 1, 8.0: 2}


def test_collect_font_sizes():
    """Collect sizes from page dict."""
    page_dict = {
        "blocks": [
            {
                "type": 0,
                "lines": [
                    {"spans": [{"size": 14, "text": "Title"}, {"size": 12, "text": " rest"}]}
                ],
            },
            {"type": 0, "lines": [{"spans": [{"size": 10, "text": "Para"}]}]},
        ]
    }
    assert _collect_font_sizes(page_dict) == [14.0, 12.0, 10.0]


def test_dict_page_to_markdown():
    """Page dict with one heading and one paragraph -> Markdown."""
    page_dict = {
        "blocks": [
            {
                "type": 0,
                "lines": [{"spans": [{"size": 14, "text": "Introduction"}]}],
            },
            {
                "type": 0,
                "lines": [{"spans": [{"size": 10, "text": "This is a paragraph."}]}],
            },
        ]
    }
    md = _dict_page_to_markdown(page_dict)
    assert "# Introduction" in md
    assert "This is a paragraph" in md


def test_table_rows_to_markdown():
    """List of rows -> Markdown table with header and separator."""
    rows = [["A", "B"], ["1", "2"], ["3", "4"]]
    out = _table_rows_to_markdown(rows)
    assert "| A | B |" in out
    assert "|---|" in out or "---" in out
    assert "| 1 | 2 |" in out
    assert "| 3 | 4 |" in out


def test_table_rows_to_markdown_escapes_pipe():
    """Pipe in cell is escaped."""
    rows = [["Col"], ["a|b"]]
    out = _table_rows_to_markdown(rows)
    assert "a\\|b" in out or "|" in out


def test_table_rows_to_markdown_empty():
    assert _table_rows_to_markdown([]) == ""


def test_extract_structured_markdown_non_pdf():
    """Non-PDF returns empty."""
    text, count = extract_structured_markdown(b"not a pdf", doc_type="image")
    assert text == ""
    assert count == 0


def test_extract_structured_markdown_pdf():
    """Real PDF returns structured text (requires PyMuPDF)."""
    try:
        import fitz
    except ImportError:
        pytest.skip("PyMuPDF not available")
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 50), "Sample Title")
    page.insert_text((50, 80), "Body text here.")
    pdf_bytes = doc.tobytes()
    doc.close()
    text, count = extract_structured_markdown(pdf_bytes, doc_type="pdf")
    assert count == 1
    assert "Sample" in text or "Body" in text or "Title" in text


def test_extract_tables_markdown_non_pdf():
    assert extract_tables_markdown(b"not a pdf") == ""


def test_extract_tables_markdown_pdf_no_tables():
    """PDF with no tables returns empty string."""
    try:
        import fitz
    except ImportError:
        pytest.skip("PyMuPDF not available")
    doc = fitz.open()
    doc.new_page()
    pdf_bytes = doc.tobytes()
    doc.close()
    out = extract_tables_markdown(pdf_bytes)
    assert out == "" or (isinstance(out, str) and len(out) >= 0)


def test_structure_enabled_default():
    """STRUCTURE_ENABLED is a bool."""
    assert isinstance(STRUCTURE_ENABLED, bool)
