# FieldOps Copilot — Architecture

This document explains how the MVP is put together, why each choice was made, and what changes on the path to a real customer deployment. It describes a **synthetic-data, offline decision-support demo**: no PLC/SCADA/BMS connection exists anywhere in the system, and no code path can write to a controller.

## 1. Components

| Component | Location | Responsibility |
| --- | --- | --- |
| Static frontend | `static/` | Single-page UI (no build step): symptom entry, ranked causes with citations, safety banner, work-order view, eval panel. Talks only to the JSON API. |
| API layer | `app/main.py` (FastAPI) | Routes, request/response validation, mode reporting (`local` vs `llm`), serving the static UI. |
| Retriever | `app/` (retrieval module) | TF-IDF / BM25-style lexical index over the synthetic corpus; returns scored documents with IDs, source type, and snippets. |
| Diagnosis ranker | `app/` (diagnosis module) | Turns retrieved evidence into ranked causes with confidence, evidence links, and ordered checks. Deterministic in local mode. |
| Safety guardrail | `app/` (guardrail module) | Unsafe-intent detection (interlock bypass, alarm defeat, output forcing), high-risk flag + professional guidance for qualified personnel, human-confirmation gate on every output. |
| LLM provider (optional) | `app/` (provider module) | OpenAI-compatible chat client configured purely by env vars. Re-ranks/phrases retrieved evidence only. Absent key ⇒ provider disabled, local path used. |
| Synthetic corpus | `data/` | Invented IO list, manual excerpts, alarm log. The only knowledge source; nothing is fetched at runtime. |
| Eval harness | `scripts/run_eval.py`, `eval/` | 50 synthetic cases with known root causes + adversarial safety cases; writes `eval/results.json` and `eval/REPORT.md`. |

Dependency direction is deliberately one-way: `API → guardrail → diagnosis → retrieval → data`, with the LLM provider as a leaf that diagnosis may call. The guardrail wraps the whole request/response cycle so no route can accidentally skip it.

## 2. Data flow

### Diagnose (the core path)

```mermaid
sequenceDiagram
    actor Tech as Technician (UI)
    participant API as FastAPI
    participant G as Guardrail
    participant R as Retriever
    participant D as Diagnosis ranker
    participant L as LLM provider (optional)

    Tech->>API: POST /api/diagnose {symptom, equipment_id, alarm_code}
    API->>G: screen request for unsafe intent
    alt unsafe request (e.g. bypass interlock)
        G-->>API: blocked + safe alternative
        API-->>Tech: risk_level = "high" + professional_guidance
    else safe request
        API->>R: query = symptom + equipment + alarm code
        R-->>API: top-k documents (IO / manual / alarm log) with scores
        API->>D: rank causes from evidence
        opt LLM key configured
            D->>L: re-rank + phrase, evidence-constrained
            L-->>D: phrasing (citations stay attached by retrieval layer)
        end
        D-->>API: ranked causes, checks, citations
        API->>G: attach human-confirmation gate + blocked actions
        API-->>Tech: diagnosis JSON (mode: local | llm)
    end
```

### Other paths

- **Search** (`POST /api/search`) exposes the retriever directly. This is a feature, not a debug leftover: a reviewer (or a sceptical plant engineer) can see exactly what evidence a diagnosis had, which is how trust gets built in the field.
- **Work order** (`POST /api/work-order`) is stateless in the MVP: it re-runs retrieval/diagnosis from the symptom and selected cause, then renders EN/中文 templates. No database means no session state to secure or migrate in a demo; the cost is recomputation (cheap at this corpus size) and no audit trail (see §7).
- **Eval summary** (`GET /api/eval/summary`) reads `eval/results.json` written by the harness. If the file does not exist it returns an explicit `not_run` status — the API never fabricates metrics.

## 3. Retrieval design

**Choice: lexical TF-IDF / BM25 over an in-memory index, built at startup from `data/`.**

Why lexical first:

- Maintenance text is identifier-dense. Tags (`CHWP01_TRIP`, `AHU01_DAT`), alarm codes (`ALM-001`), and equipment IDs are exact-match signals; embeddings routinely blur `CHWP-01` and `CHWP-02` into near-identical vectors, which in this domain is the difference between the right pump and the wrong one.
- It runs offline, deterministically, with zero external calls — matching plant networks with no internet egress and making eval results reproducible.
- Scores are explainable: "this manual section ranked first because it contains the alarm code and the strainer tag" is an answer a supervisor accepts.

Design details:

- Documents carry metadata (`doc_id`, `source_type` ∈ {io_list, manual, alarm_log}, equipment tags) so results can be filtered/boosted by equipment and cited precisely.
- Query construction concatenates symptom text with equipment ID and alarm code when provided, so structured fields reinforce free text.
- Tokenisation preserves hyphenated tags as single tokens in addition to their parts, so both `ALM-P101-LF` and `low flow` match.

Known weaknesses (stated, not hidden): synonyms and paraphrase ("pump keeps cutting out" vs "trip") rely on shared vocabulary; Chinese symptom input is weaker than English in local mode; corpus quality caps everything. The production answer is hybrid retrieval (§7), not abandoning lexical search.

## 4. Diagnosis ranking

The ranker converts retrieved documents into candidate causes rather than returning raw documents:

1. Candidate causes are drawn from manual troubleshooting sections and alarm-log resolutions in the retrieved set.
2. Each candidate is scored from retrieval scores of its supporting documents, equipment/alarm-code agreement, and corroboration across source types (a cause supported by both a manual section and a past alarm record outranks one supported by a single mention).
3. Output per cause: rank, plain-language cause statement, confidence, evidence list (doc IDs + titles), and ordered checks — read-only/panel checks first, intrusive checks later and gated.

**Local mode** performs this deterministically with rules over the retrieved evidence. It is not a language model and the response says so (`"mode": "local"`). **LLM mode** hands the same retrieved evidence to the model to re-rank and phrase; citations are attached by the retrieval layer, so the model cannot invent a source, and causes without evidence are dropped rather than displayed.

Confidence values are relative ranking signals for ordering, **not calibrated probabilities**. The UI presents them as ranking strength; claiming "72% probability" on synthetic data would be exactly the kind of overclaim this project avoids.

## 5. Safety guardrails

Safety is enforced in deterministic code around any model, never delegated to a prompt:

- **Unsafe-intent screening** on every request: patterns for bypassing/defeating interlocks and alarms, forcing outputs, jumpering safety circuits, and running equipment against a protective trip. A match flags `risk_level: "high"` and attaches structured `professional_guidance` for qualified personnel — prerequisites (authorisation/work permit, LOTO, PPE, two-person confirmation), compliant manual-based checks, prohibitions, and stop/escalate paths — never any method to defeat protection.
- **Human-confirmation gate** on every successful diagnosis and work order: `requires_human_approval: true`, explicit `professional_guidance` on high-risk requests, and warnings (LOTO state, stored energy, pressure) appropriate to the equipment type.
- **Check ordering**: suggested checks start with read-only observation (panel readings, valve position visual, alarm history) before any intrusive step, and intrusive steps carry their prerequisites.
- **No control surface**: there is no endpoint, tool, or code path that writes to any controller. The strongest action the system can take is drafting a work order for a human to approve.
- **Guardrail unit tests**: unsafe requests (interlock bypass, force output, live working — English and Chinese phrasings) are covered by `tests/test_diagnosis.py`, so a guardrail regression fails CI instead of reaching a technician. The 50-case eval harness itself measures retrieval/ranking/citation quality on fault cases.

Trade-off: pattern-based screening will over-trigger on some legitimate phrasing ("how does the interlock work?" must pass; "how do I get around the interlock?" must trigger guidance). Over-triggering with clear professional guidance is the correct failure direction for this domain — a qualified technician still gets useful compliant instructions; the eval set tracks both directions so tuning is evidence-based.

## 6. LLM provider interface

The provider is intentionally boring:

- Configuration is three environment variables — `OPENAI_COMPATIBLE_BASE_URL`, `OPENAI_COMPATIBLE_API_KEY`, `OPENAI_COMPATIBLE_MODEL` (see `.env.example`). Any OpenAI-compatible endpoint works (hosted API, Azure-style gateway, or a local server such as an on-prem inference box); no vendor SDK lock-in.
- If the key is absent or the endpoint errors/times out, the service falls back to the deterministic local path and reports `"mode": "local"`. A demo — or a plant — never hard-fails because an external API is down.
- The model's job is narrow: re-rank and phrase evidence that retrieval already found. It receives the retrieved documents, must cite by doc ID, and its output is validated against the evidence set before display.
- Guardrails run before and after the model call, identically in both modes. Switching the LLM on cannot weaken safety behaviour; the eval harness can be run in either mode to prove it.

What this buys in an FDE conversation: the customer chooses where inference runs (their cloud tenant, on-prem, or not at all), data-residency questions get a concrete answer, and cost/latency are theirs to control.

## 7. Path to production

Ordered by what a real deployment needs first, with the trade-off at each step:

1. **Real document ingestion.** Parsers for vendor manual PDFs and IO-list spreadsheets; chunking that preserves section/page provenance for citations; per-site corpus versioning so a diagnosis can be traced to the exact manual revision. *Trade-off:* ingestion quality (scanned PDFs, inconsistent tag naming) becomes the bottleneck — which is honest, because it is also the customer's real problem.
2. **Hybrid retrieval.** Add embeddings + a vector store (e.g. pgvector/Qdrant) fused with BM25; keep lexical for tags/alarm codes, semantic for paraphrase and Chinese input. *Trade-off:* an index to operate and re-embed on corpus updates; only worth it once the corpus outgrows in-memory lexical search.
3. **Persistence + feedback loop.** Store diagnoses, approved work orders, and — critically — the confirmed root cause from the technician. Confirmed outcomes become new eval cases, so accuracy is measured on the customer's plant, continuously. *Trade-off:* data governance (retention, who owns the feedback data) must be agreed contractually up front.
4. **Permissions & audit.** SSO, roles (viewer / technician / supervisor approver), and an immutable log of recommendation → approver → action. In a safety-adjacent tool, the audit trail is a selling point, not overhead. *Trade-off:* integration with the customer's IdP is often the slowest part of deployment; plan for it in week 1.
5. **CMMS / BMS integration (read-first).** Pull asset hierarchy and open work orders from the customer's CMMS; push approved work orders back via API. Any future live-data read (alarm feeds) stays read-only; control writes remain out of scope by design. *Trade-off:* every CMMS is different; a webhook/CSV bridge often ships weeks before a native integration.
6. **Observability.** Structured logs per request (mode, retrieved doc IDs, guardrail verdict, latency), eval harness in CI, drift checks when the corpus changes, alerting on guardrail high-risk spikes (a signal of either misuse or a broken procedure). *Trade-off:* log volume vs. retention; keep evidence IDs, not full document text, in logs.
7. **Edge / on-prem packaging.** The single-container Docker setup already supports no-egress sites; add a local LLM option and offline corpus updates for fully air-gapped plants. *Trade-off:* model quality on edge hardware vs. data-residency requirements — a customer decision, presented with numbers.

## 8. What this MVP deliberately does not do

- No real equipment connection, control action, or interlock interaction of any kind.
- No authentication, persistence, or multi-tenancy (single-user demo; see §7.3–7.4).
- No claim of real-plant accuracy: all metrics come from the synthetic 50-case harness (`100% (50/50)` top-1, `100% (50/50)` top-3 at last run — placeholders until the integration run fills them).
- No multi-turn clarification yet ("what does PDI-101 read right now?") — the highest-value UX addition after hybrid retrieval.
