"""Synthetic corpus integrity: counts, coverage, citation resolvability."""


def test_corpus_counts(corpus):
    counts = corpus.counts
    assert counts["io_points"] >= 30
    assert counts["manual_sections"] >= 20
    assert counts["alarms"] >= 30
    assert counts["eval_cases"] == 50


def test_equipment_coverage(corpus):
    equipment = {section.equipment for section in corpus.sections}
    for expected in ("CHWP-01", "AHU-01", "CT-01", "VAV-3F-12",
                     "VFD-AHU-01", "MCC-01", "PLC-01"):
        assert expected in equipment


def test_eval_cases_well_formed(corpus):
    ids = [case["id"] for case in corpus.eval_cases]
    assert len(set(ids)) == 50
    for case in corpus.eval_cases:
        assert case["symptom"]
        assert case["expected_cause"]
        assert case["expected_keywords"]
        assert case["expected_citations"]
        # Every expected citation must resolve to a real corpus document.
        for citation_id in case["expected_citations"]:
            assert citation_id in corpus.by_id, citation_id
        # Expected keywords must literally appear in the expected cause,
        # otherwise the eval definition could never hit.
        cause = case["expected_cause"].lower()
        assert any(kw.lower() in cause for kw in case["expected_keywords"])


def test_manual_sections_complete(corpus):
    for section in corpus.sections:
        assert section.cause
        assert section.cause_zh
        assert section.keywords
        assert section.checks
        assert section.tools
        for doc_id in section.related_io + section.related_alarms:
            assert doc_id in corpus.by_id, doc_id
