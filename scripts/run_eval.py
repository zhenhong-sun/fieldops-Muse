#!/usr/bin/env python3
"""Run the 50-case synthetic evaluation and write eval/results.json + REPORT.md.

Usage (from project root):
    python scripts/run_eval.py

Metrics are computed by actually running diagnosis on every case:
Top1/Top3 keyword hit on predicted causes, citation hit rate, mean latency.
Failures (Top1 misses) are listed honestly in both outputs.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from app.config import DATA_DIR, EVAL_DIR  # noqa: E402
from app.data_loader import load_corpus  # noqa: E402
from app.evaluation import run_evaluation  # noqa: E402
from app.llm import LLMConfig  # noqa: E402


def render_report(results: dict) -> str:
    lines = [
        "# FieldOps Copilot - Evaluation Report",
        "",
        "> Synthetic data only. Metrics below were computed by running the "
        "diagnosis pipeline on every case; nothing is estimated or invented.",
        "",
        f"- Generated at: {results['generated_at']}",
        f"- Reasoning mode: {results['mode']}",
        f"- Total cases: {results['total_cases']}",
        "",
        "## Metrics",
        "",
        "| Metric | Value | Definition |",
        "|---|---|---|",
        f"| Top1 accuracy | {results['top1_accuracy']:.1%} | expected keyword in rank-1 cause |",
        f"| Top3 accuracy | {results['top3_accuracy']:.1%} | expected keyword in any top-3 cause |",
        f"| Citation hit rate | {results['citation_hit_rate']:.1%} | returned citations intersect expected citations |",
        f"| Avg latency | {results['avg_latency_ms']:.2f} ms | mean diagnose() time per case, local CPU |",
        "",
        f"## Failures (Top1 misses): {len(results['failures'])}",
        "",
    ]
    if not results["failures"]:
        lines.append("No Top1 failures in this run.")
    for failure in results["failures"]:
        lines += [
            f"### {failure['case_id']}",
            "",
            f"- Symptom: {failure['symptom']}",
            f"- Expected: {failure['expected']}",
            "- Predicted top 3:",
        ]
        lines += [f"  {i}. {cause}" for i, cause in enumerate(failure["predicted_top3"], 1)]
        lines.append("")
    lines += [
        "## Notes / limitations",
        "",
        "- Cases are synthetic and share vocabulary with the synthetic manual,",
        "  so these numbers measure retrieval/ranking consistency, not",
        "  real-world diagnostic accuracy on live plant data.",
        "- Every 5th case omits equipment_id to test retrieval-only ranking.",
        "- Re-run any time with `python scripts/run_eval.py`; results are",
        "  deterministic in local mode apart from latency.",
        "",
    ]
    return "\n".join(lines)


def main() -> int:
    corpus = load_corpus(DATA_DIR)
    results = run_evaluation(corpus, LLMConfig.from_env())
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    (EVAL_DIR / "results.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (EVAL_DIR / "REPORT.md").write_text(render_report(results), encoding="utf-8")
    print(
        f"cases={results['total_cases']} "
        f"top1={results['top1_accuracy']:.1%} "
        f"top3={results['top3_accuracy']:.1%} "
        f"citation_hit={results['citation_hit_rate']:.1%} "
        f"avg_latency_ms={results['avg_latency_ms']:.2f} "
        f"failures={len(results['failures'])}"
    )
    print(f"Wrote {EVAL_DIR / 'results.json'} and {EVAL_DIR / 'REPORT.md'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
