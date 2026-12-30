"""Real evaluation over the 50 synthetic cases. No numbers are invented:
every metric is computed by actually running diagnosis on each case.

Definitions:
  * Top1 hit  - any expected_keyword appears in the rank-1 cause text.
  * Top3 hit  - any expected_keyword appears in any of the top-3 cause texts.
  * Citation hit - returned citations share at least one id with
    expected_citations.
  * Failure   - a case that misses Top1 (listed honestly with predictions).
"""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Optional

from .data_loader import Corpus
from .diagnosis import diagnose
from .llm import LLMConfig

CONTRACT_FIELDS = (
    "total_cases",
    "top1_accuracy",
    "top3_accuracy",
    "citation_hit_rate",
    "avg_latency_ms",
    "failures",
)


def _keyword_hit(keywords: list[str], cause_texts: list[str]) -> bool:
    haystack = " ".join(cause_texts).lower()
    return any(keyword.lower() in haystack for keyword in keywords)


def run_evaluation(
    corpus: Corpus, llm_config: Optional[LLMConfig] = None
) -> dict:
    cases = corpus.eval_cases
    failures: list[dict] = []
    per_case: list[dict] = []
    top1_hits = top3_hits = citation_hits = 0
    total_latency_ms = 0.0

    for case in cases:
        start = time.perf_counter()
        result = diagnose(
            corpus, case["symptom"], case.get("equipment_id"), llm_config
        )
        latency_ms = (time.perf_counter() - start) * 1000
        total_latency_ms += latency_ms

        predicted = [c["cause"] for c in result["causes"]]
        top1 = _keyword_hit(case["expected_keywords"], predicted[:1])
        top3 = _keyword_hit(case["expected_keywords"], predicted[:3])
        returned_citations = {c["id"] for c in result["citations"]}
        citation_hit = bool(returned_citations & set(case["expected_citations"]))

        top1_hits += top1
        top3_hits += top3
        citation_hits += citation_hit
        per_case.append(
            {
                "case_id": case["id"],
                "top1_hit": top1,
                "top3_hit": top3,
                "citation_hit": citation_hit,
                "latency_ms": round(latency_ms, 3),
                "predicted_top1": predicted[0] if predicted else "",
            }
        )
        if not top1:
            failures.append(
                {
                    "case_id": case["id"],
                    "symptom": case["symptom"],
                    "expected": case["expected_cause"],
                    "predicted_top3": predicted[:3],
                }
            )

    total = len(cases)
    return {
        "total_cases": total,
        "top1_accuracy": round(top1_hits / total, 4) if total else 0.0,
        "top3_accuracy": round(top3_hits / total, 4) if total else 0.0,
        "citation_hit_rate": round(citation_hits / total, 4) if total else 0.0,
        "avg_latency_ms": round(total_latency_ms / total, 2) if total else 0.0,
        "failures": failures,
        # Extra bookkeeping for eval/results.json; the API strips these.
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "mode": llm_config.mode if llm_config else "local",
        "per_case": per_case,
    }


def contract_summary(results: dict) -> dict:
    """Project full results onto the /api/eval/summary contract fields."""
    return {field: results[field] for field in CONTRACT_FIELDS}
