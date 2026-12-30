# FieldOps Copilot — Resume & LinkedIn Copy

> ⚠️ **Metrics below were filled from the actual eval run on 2026-12-29**
> (`eval/results.json` / `eval/REPORT.md`, local mode). Re-run
> `python scripts/run_eval.py` after any ranking/data change and update them.
>
> Honesty constraints that apply to every version below:
> - This is a **personal / portfolio project on synthetic data** — never describe
>   it as a customer deployment, and never claim paying customers, revenue, or
>   production users.
> - Local mode is **deterministic retrieval, not an LLM** — describe it that way.
> - Accuracy figures are **on the synthetic 50-case harness** — say so wherever
>   the number appears.

## Resume bullets (pick 3–5)

- Built **FieldOps Copilot**, an offline AI maintenance-triage web app (Python, FastAPI, Docker) that retrieves synthetic IO lists, manual excerpts, and alarm logs to rank likely equipment-fault causes with citations, safe troubleshooting checks, and bilingual English/Chinese work-order drafts.
- Designed a deterministic TF-IDF/BM25 retrieval and ranking pipeline that runs with **no API key and no network**, with an optional OpenAI-compatible LLM provider (env-configured) constrained to rewriting the summary only, so causes/citations/safety logic cannot be fabricated.
- Implemented code-level **safety guardrails** that flag interlock-bypass / alarm-defeat requests as high risk and answer with structured professional guidance (permit, LOTO, PPE, two-person confirmation, compliant checks, prohibitions, escalation) for qualified personnel — never bypass instructions — gating every recommendation behind human confirmation, reflecting on-site AIoT/PLC deployment practice; covered by unit tests in English and Chinese.
- Created a reproducible evaluation harness of 50 synthetic fault cases with known root causes, achieving 100% (50/50) top-1 and 100% (50/50) top-3 cause accuracy and 100% citation coverage, with per-case failure reporting.
- Packaged the service as a single non-root Docker container with health checks (mean local-mode latency ~0.8 ms) and documented architecture, demo script, and a production path covering real-document ingestion, hybrid retrieval, RBAC/audit, and CMMS integration.

### Shorter variant (one line, for a projects table)

**FieldOps Copilot** — offline, citation-grounded fault-triage copilot for building/factory maintenance (FastAPI + local BM25 retrieval + optional LLM); 100% (50/50) top-3 accuracy on a 50-case synthetic eval; safety guardrails answer interlock-bypass requests with professional guidance for qualified personnel.

## LinkedIn project description

**FieldOps Copilot — offline AI copilot for equipment fault triage (personal project)**

Maintenance technicians lose the first 20 minutes of every fault hunting through IO lists, manuals, and alarm logs — and the risky failure mode is an unsafe shortcut, like defeating an interlock to keep equipment running.

FieldOps Copilot is my forward-deployed-engineering style answer: enter a symptom and alarm code, and it retrieves the relevant IO points, manual sections, and alarm history; ranks likely causes with citations attached by the retrieval layer; proposes safe, read-only checks first; answers high-risk requests with professional guidance for qualified personnel instead of bypass instructions; and drafts the work order in English and Chinese.

Built with Python/FastAPI and a static frontend, packaged in Docker. It runs fully offline in a deterministic local mode (TF-IDF/BM25 retrieval — no API key, no network), with an optional OpenAI-compatible LLM that may only rewrite the summary — ranking, citations, and safety stay local. A built-in harness of 50 synthetic fault cases measures top-1/top-3 cause accuracy (100% (50/50) / 100% (50/50)), and citation hit rate (100%), with failures published in the report; guardrail professional-guidance behaviour is unit-tested separately.

Stated plainly: all data is synthetic, there is no PLC connection and no customer deployment — it's decision support that keeps a human in charge. The repo documents the path to production: real-document ingestion, hybrid retrieval, permissions/audit, and CMMS integration.

*Skills: Python · FastAPI · Information Retrieval (BM25/TF-IDF) · LLM Integration · Docker · AI Safety Guardrails · Technical Documentation*

## Metric provenance

All figures above come from `eval/results.json` generated 2026-12-29 in local mode (50 cases, top-1/top-3/citation hit rate 100%, mean latency ~0.8 ms). Because the synthetic cases and manual share vocabulary, these measure retrieval/ranking consistency — not real-plant diagnostic accuracy. Keep the word "synthetic" attached to every number.
