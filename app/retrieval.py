"""Pure-Python BM25 retrieval over the synthetic corpus.

No sklearn / external service needed: the corpus is ~100 documents, so a
small inverted index is plenty and keeps the demo runnable anywhere.
The tokenizer handles English words/numbers plus CJK unigrams+bigrams so
Chinese symptom descriptions still retrieve relevant sections.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass, field
from typing import Any

_STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "were", "to", "of", "in", "on",
    "at", "for", "with", "and", "or", "it", "this", "that", "when", "while",
    "be", "been", "by", "as", "from", "has", "have", "had", "will", "would",
}

_WORD_RE = re.compile(r"[a-z0-9]+")
_CJK_RE = re.compile(r"[\u4e00-\u9fff]+")


def tokenize(text: str) -> list[str]:
    """Lowercase word tokens + CJK unigrams and bigrams, minus stopwords."""
    text = text.lower()
    tokens = [t for t in _WORD_RE.findall(text) if t not in _STOPWORDS]
    for run in _CJK_RE.findall(text):
        tokens.extend(run)  # unigrams
        tokens.extend(run[i : i + 2] for i in range(len(run) - 1))  # bigrams
    return tokens


@dataclass
class Document:
    id: str
    source_type: str  # "io" | "manual" | "alarm"
    title: str
    section: str
    text: str  # full text used for indexing
    excerpt: str  # short human-readable snippet returned to clients
    metadata: dict[str, Any] = field(default_factory=dict)

    def evidence(self) -> dict[str, str]:
        return {
            "id": self.id,
            "source_type": self.source_type,
            "title": self.title,
            "section": self.section,
            "excerpt": self.excerpt,
        }


class BM25Index:
    """Okapi BM25 with title terms boosted by repetition."""

    def __init__(self, documents: list[Document], k1: float = 1.5, b: float = 0.75):
        self.documents = documents
        self.k1 = k1
        self.b = b
        self._doc_tokens: list[Counter[str]] = []
        self._doc_len: list[int] = []
        doc_freq: Counter[str] = Counter()
        for doc in documents:
            # Title terms x3: headings are the strongest relevance signal here.
            tokens = tokenize(doc.title) * 3 + tokenize(doc.text)
            counts = Counter(tokens)
            self._doc_tokens.append(counts)
            self._doc_len.append(len(tokens))
            doc_freq.update(counts.keys())
        n = len(documents)
        self._avg_len = (sum(self._doc_len) / n) if n else 0.0
        self._idf = {
            term: math.log(1 + (n - df + 0.5) / (df + 0.5))
            for term, df in doc_freq.items()
        }

    def search(self, query: str, top_k: int = 5) -> list[tuple[Document, float]]:
        """Return up to top_k (document, score) pairs with score > 0."""
        query_terms = tokenize(query)
        if not query_terms or not self.documents:
            return []
        scores: list[tuple[Document, float]] = []
        for doc, counts, length in zip(self.documents, self._doc_tokens, self._doc_len):
            score = 0.0
            norm = 1 - self.b + self.b * (length / self._avg_len if self._avg_len else 1)
            for term in query_terms:
                tf = counts.get(term, 0)
                if tf:
                    score += self._idf.get(term, 0.0) * (tf * (self.k1 + 1)) / (
                        tf + self.k1 * norm
                    )
            if score > 0:
                scores.append((doc, score))
        scores.sort(key=lambda pair: pair[1], reverse=True)
        return scores[:top_k]

    def score_map(self, query: str) -> dict[str, float]:
        """All positive scores keyed by document id (used by diagnosis)."""
        return {doc.id: score for doc, score in self.search(query, top_k=len(self.documents))}
