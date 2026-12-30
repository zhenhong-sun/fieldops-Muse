"""BM25 retrieval behaviour, including Chinese queries."""

from app.retrieval import tokenize


def test_tokenize_english_and_chinese():
    tokens = tokenize("Pump 过载跳闸 trip")
    assert "pump" in tokens
    assert "trip" in tokens
    assert "过载" in tokens  # CJK bigram


def test_search_finds_manual_section(corpus):
    results = corpus.index.search("chilled water pump cavitation gravel noise", top_k=5)
    assert results
    assert results[0][0].id == "MAN-1.2"
    assert all(score > 0 for _, score in results)


def test_search_covers_all_source_types(corpus):
    results = corpus.index.search("AHU filter differential pressure", top_k=10)
    source_types = {doc.source_type for doc, _ in results}
    assert "manual" in source_types
    assert "io" in source_types or "alarm" in source_types


def test_search_chinese_query(corpus):
    results = corpus.index.search("水泵过载跳闸轴承发热", top_k=5)
    assert results
    assert results[0][0].id == "MAN-1.1"


def test_search_no_match_returns_empty(corpus):
    assert corpus.index.search("zxqwkj nonexistentterm", top_k=5) == []
