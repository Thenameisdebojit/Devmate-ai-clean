"""
Tests for the citation verifier evaluation script (Sprint 7 Phase A4).
"""

from pathlib import Path

# Import the module under test (script lives in backend/scripts/)
# run_evaluation and load_jsonl are used; we need repo root or backend in path for backend.services
from backend.scripts.evaluate_citation_verifier import load_jsonl, run_evaluation


FIXTURE_PATH = Path(__file__).resolve().parent / "fixtures" / "citation_verifier_eval.jsonl"


def test_load_jsonl_loads_fixture():
    assert FIXTURE_PATH.is_file(), f"Fixture missing: {FIXTURE_PATH}"
    rows = load_jsonl(FIXTURE_PATH)
    assert len(rows) >= 8
    for row in rows:
        assert "response_text" in row
        assert "sources" in row
        assert "claim_labels" in row


def test_run_evaluation_returns_metrics():
    result = run_evaluation(
        input_path=FIXTURE_PATH,
        mode="lightweight",
        min_confidence=0.5,
    )
    assert result["mode"] == "lightweight"
    assert result["rows"] >= 8
    assert result["total_claims"] >= 10
    assert "tp" in result and "fp" in result and "fn" in result
    assert "precision" in result and "recall" in result and "f1" in result
    assert 0 <= result["precision"] <= 1
    assert 0 <= result["recall"] <= 1
    assert 0 <= result["f1"] <= 1
    assert result["per_row"] is not None
    assert len(result["per_row"]) == result["rows"]


def test_run_evaluation_lightweight_f1_reasonable():
    """On the seed fixture, lightweight mode should achieve F1 above 0.8."""
    result = run_evaluation(
        input_path=FIXTURE_PATH,
        mode="lightweight",
        min_confidence=0.5,
    )
    assert result["f1"] >= 0.8, f"Expected F1 >= 0.8 on fixture, got {result['f1']}"
