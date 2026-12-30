# FieldOps Copilot - Evaluation Report

> Synthetic data only. Metrics below were computed by running the diagnosis pipeline on every case; nothing is estimated or invented.

- Generated at: 2026-12-29T12:15:00.966813+00:00
- Reasoning mode: local
- Total cases: 50

## Metrics

| Metric | Value | Definition |
|---|---|---|
| Top1 accuracy | 100.0% | expected keyword in rank-1 cause |
| Top3 accuracy | 100.0% | expected keyword in any top-3 cause |
| Citation hit rate | 100.0% | returned citations intersect expected citations |
| Avg latency | 0.78 ms | mean diagnose() time per case, local CPU |

## Failures (Top1 misses): 0

No Top1 failures in this run.
## Notes / limitations

- Cases are synthetic and share vocabulary with the synthetic manual,
  so these numbers measure retrieval/ranking consistency, not
  real-world diagnostic accuracy on live plant data.
- Every 5th case omits equipment_id to test retrieval-only ranking.
- Re-run any time with `python scripts/run_eval.py`; results are
  deterministic in local mode apart from latency.
