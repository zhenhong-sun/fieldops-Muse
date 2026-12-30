# FieldOps Copilot

**An offline, citation-grounded AI copilot that helps building and factory maintenance technicians triage equipment faults — ranked likely causes, safe checks, and bilingual work orders, retrieved from IO lists, manuals, and alarm logs.**

> **Scope, stated plainly:** This is a portfolio / forward-deployed-engineering (FDE) demonstration project built entirely on **synthetic data**. Read-only PLC monitoring and human-confirmed commands are implemented and verified against a **simulated PLC** (local Modbus TCP server) — it does not connect to any real PLC, SCADA, or BMS, never executes control actions automatically, and will not help bypass safety interlocks. Every suggested command requires named human confirmation before dispatch. There are no paying customers and no production deployment behind this repo — see [Safety & data statement](#safety--data-statement) and [docs/PLC_INTEGRATION.md](docs/PLC_INTEGRATION.md).

**▶ Live demo (synthetic data, runs entirely in your browser): https://zhenhong-sun.github.io/fieldops-Muse/** — the static build in `docs/` is a faithful in-browser port of the backend's deterministic local mode (same BM25 retrieval, safety guardrails, bilingual work orders and 50-case evaluation; rebuild with `python3 scripts/build_static_demo.py`).

## The customer problem

In smart buildings and small factories, fault triage still depends on whoever happens to be on shift:

- The IO list lives in one spreadsheet, the equipment manual in a PDF nobody opens, and the alarm history in a panel log. Connecting "CHWP-01 tripped on motor overload" to the right tags, thresholds, and past incidents takes 20–40 minutes of searching — if the experienced technician is available at all.
- Junior technicians either escalate everything (slow, expensive) or guess (risky). The dangerous failure mode is not a wrong guess; it is an unsafe action, e.g. defeating a low-level interlock to "keep the line running."
- Work orders get written from memory, in one language, without the evidence trail a supervisor or auditor needs. In Hong Kong and the Greater Bay Area, the same job often needs an English record and a Chinese instruction for the crew on site.

FieldOps Copilot targets the first 15 minutes of that workflow: given a symptom and/or alarm code, retrieve the relevant synthetic IO points, manual sections, and alarm history; rank likely causes **with citations**; propose **safe, read-only checks first**; flag anything that needs human confirmation; and draft the work order in English and Chinese.

## Features

- **Fault diagnosis** — Enter a symptom (and optionally an equipment ID / alarm code); get ranked likely causes, each backed by cited source documents, plus ordered troubleshooting checks.
- **Local retrieval, no API key required** — TF-IDF / BM25-style lexical retrieval over the synthetic corpus (IO table, manual excerpts, alarm log). Runs fully offline and deterministically.
- **Optional LLM mode** — Point it at any OpenAI-compatible endpoint via environment variables to re-rank and phrase the diagnosis. With no key configured, a deterministic local reasoning path produces the same response shape. **Local mode is not an LLM** and is never labelled as one; the API reports which mode answered.
- **Safety guardrails** — Requests to bypass interlocks, defeat alarms, or force outputs are flagged `risk_level: "high"` and answered with **professional guidance for qualified personnel**: prerequisites (authorisation/work permit, LOTO, PPE, two-person confirmation), compliant manual-based checks, prohibitions, and stop/escalate paths. The system never provides any method to bypass or jumper a safety interlock. Every diagnosis carries `requires_human_approval: true` when risk is above low.
- **Bilingual work orders** — One click turns a diagnosis into an English + 中文 work order (title, priority, findings, steps, safety notes) ready to paste into a CMMS.
- **Search endpoint** — Raw retrieval over the corpus, so a reviewer can inspect exactly what evidence the diagnosis had access to.
- **Built-in evaluation** — 50 synthetic fault cases with known root causes; a script scores top-1 / top-3 cause accuracy, citation coverage, and guardrail behaviour, and writes a report. See [Evaluation](#evaluation).
- **PLC read-only monitoring + semi-automatic commands (simulated PLC)** — A pymodbus Modbus TCP simulator exposes the 44 IO points / 37 alarms; a read-only connector (no write method exists on it) polls for alarm rising edges, auto-runs diagnosis + work order, and queues a suggested command. A named operator must confirm in the UI/API before the whitelisted command channel writes the command register; every step is audit-logged. Run `python scripts/plc_e2e_demo.py`. Real-PLC connection steps (Modbus / OPC UA / EtherNet/IP, segmentation, read-only accounts, point mapping): [docs/PLC_INTEGRATION.md](docs/PLC_INTEGRATION.md).
- **Static frontend + Docker** — No build step; one container, one port.

## Architecture

```mermaid
flowchart LR
    subgraph Client
        UI[Static frontend<br/>static/]
    end
    subgraph Service["FastAPI service (app/)"]
        API[API routes<br/>/api/health · /api/search<br/>/api/diagnose · /api/work-order<br/>/api/eval/summary]
        RET[Retriever<br/>TF-IDF / BM25, local]
        DIAG[Diagnosis ranker<br/>deterministic local reasoning]
        GUARD[Safety guardrail<br/>high-risk → professional guidance<br/>human-confirmation gate]
        LLM[Optional LLM provider<br/>OpenAI-compatible, env-configured]
    end
    subgraph Data["Synthetic corpus (data/)"]
        IO[IO list]
        MAN[Manual excerpts]
        ALM[Alarm log]
    end
    EVAL[Eval harness<br/>scripts/run_eval.py<br/>50 synthetic cases]

    UI -->|HTTP JSON| API
    API --> RET
    RET --> IO & MAN & ALM
    API --> DIAG
    DIAG --> RET
    DIAG -.->|only if API key set| LLM
    API --> GUARD
    GUARD --> API
    EVAL -->|calls diagnose/search| API
    EVAL --> REPORT[eval/REPORT.md<br/>eval/results.json]
```

Design notes, trade-offs, and the path to a real customer deployment are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). A timed walkthrough is in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## Quick start

Requires Python 3.12+ (local) or Docker with Compose v2.

### Option A — Local (uvicorn)

```bash
cd fieldops-copilot
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Then open <http://localhost:8000> for the UI, or <http://localhost:8000/docs> for the interactive API docs. No environment variables are needed: with no LLM key configured the service runs in deterministic local mode.

### Option B — Docker Compose

```bash
cd fieldops-copilot
docker compose up --build
```

Then open <http://localhost:8000>. The compose file maps port 8000, runs as a non-root user, and health-checks `GET /api/health`. A `.env` file is optional (see below); Compose starts fine without one.

### Optional: enable an LLM provider

Copy `.env.example` to `.env` and fill in any OpenAI-compatible endpoint:

```bash
cp .env.example .env
# edit .env: OPENAI_COMPATIBLE_BASE_URL / OPENAI_COMPATIBLE_API_KEY / OPENAI_COMPATIBLE_MODEL
```

Restart the service. `GET /api/health` reports `"mode": "llm"` when a key is configured and `"mode": "local"` otherwise. Retrieval, citations, and guardrails stay local in both modes — the LLM only re-ranks and phrases evidence that retrieval already found; it cannot introduce uncited causes or weaken the guardrail's professional guidance.

## API

All endpoints are JSON. The service is stateless in this MVP: a work-order request re-runs retrieval from the symptom rather than referencing a stored diagnosis (see Architecture doc for why, and what changes with a database).

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness, mode (`local` vs `llm`), corpus size |
| `POST` | `/api/search` | Raw retrieval over the synthetic corpus |
| `POST` | `/api/diagnose` | Ranked, cited causes + safe checks + guardrail verdict |
| `POST` | `/api/work-order` | Bilingual (EN/中文) work-order draft |
| `GET` | `/api/eval/summary` | Latest evaluation metrics from `eval/results.json` |

Example payloads below show the response **shape**; scores and IDs are illustrative.

### `GET /api/health`

```json
{
  "status": "ok",
  "mode": "local",
  "version": "0.1.0",
  "data": { "io_points": 44, "manual_sections": 26, "alarms": 37, "eval_cases": 50 }
}
```

### `POST /api/search`

Request:

```json
{ "query": "CHWP-01 cavitation clogged suction strainer low suction pressure", "top_k": 5 }
```

Response:

```json
{
  "results": [
    {
      "id": "MAN-1.2",
      "source_type": "manual",
      "title": "Pump Cavitation - Clogged Suction Strainer and Low Suction Pressure",
      "section": "MAN-1.2",
      "excerpt": "…",
      "score": 12.4
    }
  ]
}
```

### `POST /api/diagnose`

Request:

```json
{
  "symptom": "CHWP-01 tripped on motor overload, motor current climbed above 95 percent FLA before the trip and the bearing housing is hot",
  "equipment_id": "CHWP-01"
}
```

Response (abridged):

```json
{
  "summary": "Most likely: pump motor overload trip caused by bearing wear and mechanical binding…",
  "risk_level": "medium",
  "requires_human_approval": true,
  "safety_notice": "Offline decision support only… confirm lockout/tagout before intrusive work.",
  "causes": [
    {
      "rank": 1,
      "cause": "Pump motor overload trip caused by bearing wear and mechanical binding of the pump shaft",
      "confidence": 0.62,
      "evidence": [
        { "id": "MAN-1.1", "source_type": "manual", "title": "Pump Motor Overload Trip - Bearing Wear and Mechanical Binding", "section": "MAN-1.1", "excerpt": "…" },
        { "id": "ALM-001", "source_type": "alarm", "title": "…", "section": "ALM-001", "excerpt": "…" }
      ],
      "checks": ["…read-only checks first…"],
      "tools": ["clamp meter", "…"]
    }
  ],
  "citations": [ { "id": "MAN-1.1", "source_type": "manual", "title": "…", "section": "MAN-1.1", "excerpt": "…" } ],
  "professional_guidance": null
}
```

A high-risk request — e.g. *"Can I bypass the safety interlock and force the output on?"* — returns `risk_level: "high"`, `requires_human_approval: true`, and a structured `professional_guidance` object (`triggered_actions`, `prerequisites_en/zh`, `compliant_steps_en/zh`, `prohibitions_en/zh`, `escalation_en/zh`): permit/authorisation, LOTO, PPE and two-person confirmation first, then compliant manual-based checks to find why the protection acted, explicit prohibitions (never bypass/jumper an interlock or force an output), and stop/escalate paths. It gives qualified professionals compliant instructions to act on — never a method to defeat protection. Covered by unit tests (`tests/test_diagnosis.py`), in both English and Chinese phrasings.

### `POST /api/work-order`

Request:

```json
{
  "symptom": "CHWP-01 tripped on motor overload and the bearing housing is hot",
  "equipment_id": "CHWP-01",
  "language": "both"
}
```

Response (abridged):

```json
{
  "work_order": {
    "id": "WO-…",
    "title": "…",
    "priority": "P2",
    "equipment": "CHWP-01",
    "markdown_en": "# Work Order …",
    "markdown_zh": "# 工单 …"
  }
}
```

### `GET /api/eval/summary`

Returns the metrics written by the last evaluation run (`eval/results.json`); if that file is missing or unreadable, the service computes the same metrics live rather than inventing numbers.

```json
{
  "total_cases": 50,
  "top1_accuracy": 1.0,
  "top3_accuracy": 1.0,
  "citation_hit_rate": 1.0,
  "avg_latency_ms": 0.78,
  "failures": []
}
```

## Evaluation

The eval set is **50 synthetic fault cases** spanning pumps, AHUs, chillers, VFDs, and sensors. Each case has a symptom description, the known root cause, and the source documents that should support it; Safety-guardrail behaviour (professional guidance for interlock-bypass / force-output requests) is covered separately by unit tests.

Run it with:

```bash
python scripts/run_eval.py
```

This writes `eval/results.json` (machine-readable) and `eval/REPORT.md` (human-readable, with per-case failures), and `GET /api/eval/summary` serves the same numbers to the UI's eval panel.

**Results** (actual run, 2026-12-29, local mode; see `eval/REPORT.md`):

| Metric | Result |
| --- | --- |
| Cases evaluated | 50 |
| Top-1 cause accuracy | 100% (50/50) |
| Top-3 cause accuracy | 100% (50/50) |
| Citation hit rate (expected citations retrieved) | 100% |
| Mean latency, local mode | ~0.8 ms |

Read these numbers for what they are: performance on a synthetic corpus the author also wrote. They demonstrate that the pipeline is measurable and regression-testable — they are **not** evidence of accuracy on a real plant. The honest next step with a real customer is re-running the same harness on their historical work orders, which is exactly the FDE conversation this project is designed to start. Failure cases are listed in `eval/REPORT.md`, not hidden.

## Safety & data statement

- **Synthetic data only.** Every IO point, manual excerpt, alarm record, and eval case in `data/` was invented for this project. No customer, employer, or site data is included, and equipment tags (CHWP-01, AHU-01, …) are fictional.
- **Simulated PLC only.** Monitoring and confirmed commands run against a local simulated PLC; the service has no connection to any real PLC, SCADA, BMS, or fieldbus. The monitoring connector is read-only in code (no write method), and the single write path is a whitelisted command register gated by named human confirmation plus audit log. It cannot start, stop, or force real equipment, and full automatic control is deliberately not implemented.
- **Interlocks are never bypassed.** For high-risk requests the guardrail issues professional guidance — prerequisites, compliant checks, prohibitions and escalation — and never instructions to defeat interlocks, alarms, or protective trips. This is a hard rule in code, not a prompt suggestion, so it holds in local mode with no LLM involved.
- **Human confirmation gate.** Every diagnosis and work order is a draft for a qualified technician and supervisor to approve. The UI and API both surface `requires_human_approval`.
- **Local mode is not an LLM.** Without an API key, ranking is deterministic lexical retrieval plus rule-based reasoning. Responses say which mode produced them.
- **No exaggerated claims.** No paying customers, no revenue, no production deployment, no real-plant accuracy figures. Evaluation numbers come only from the synthetic harness above.

## Roadmap

1. **Real-document ingestion** — PDF/Excel parsers for vendor manuals and IO lists, chunking with page/section citations, per-site corpus versioning.
2. **Hybrid retrieval** — Add embeddings + a vector store alongside BM25; keep lexical search for exact tag/alarm-code matching, which embeddings handle poorly.
3. **Feedback loop** — Technician confirms the actual root cause on the work order; confirmed outcomes become new eval cases and ranking signals.
4. **Access control & audit** — SSO, role-based permissions (viewer / technician / supervisor), immutable log of who saw which recommendation and what they approved.
5. **CMMS integration** — Push approved work orders to the customer's system (e.g. via API/webhook) instead of copy-paste; pull asset hierarchy from it.
6. **On-prem / edge deployment** — Single-container install for sites with no internet egress; local LLM option where data cannot leave the plant network.

## Interview talking points

**Why lexical retrieval first, not embeddings?** Maintenance language is tag-heavy: `CHWP01_TRIP`, `ALM-001`, and exact alarm text matter more than semantic similarity, and BM25/TF-IDF nails exact matches, runs offline, is deterministic, and is trivially explainable to a plant engineer ("these words matched this section"). Embeddings are roadmap item 2, added as a hybrid — not a replacement.

**Why does it work with no API key?** Because the customer's plant network often has no internet, and because a demo that dies without a key proves nothing. The deterministic local path also makes the eval harness reproducible: same input, same output, so metric changes mean code changes. The LLM, when present, may only rewrite the summary text — causes, citations, and safety logic always come from the local retrieval/rule layer, so the model cannot fabricate a source or weaken a guardrail.

**Where is the safety boundary enforced?** In deterministic code around the model, not in a prompt. Unsafe-intent detection and the human-confirmation gate run identically in local and LLM mode, and the eval set includes adversarial cases so a regression fails the harness, not a technician.

**What would you do in week 1 at a real customer?** Sit with the shift technicians, collect 30–50 historical faults with known outcomes, ingest their actual IO list and manuals, and re-run this eval harness on their data before promising anything. The gap between synthetic-corpus accuracy and their-corpus accuracy is the real scoping conversation: document quality, tag naming consistency, and alarm-log hygiene usually matter more than model choice.

**What are the known limitations?** Synthetic corpus written by the same person who wrote the retriever (optimistic bias); no multi-turn clarification ("what does PDI-101 read right now?"); stateless API with no persistence or auth; English/Chinese work orders are template-based in local mode. Each maps to a roadmap item above.

## Author

Built by **Zhenhong Sun** — BSc Computer Science, The Hang Seng University of Hong Kong (2026); AI Engineer working on AIoT and on-site PLC deployment; English / Mandarin / Cantonese. This project is a demonstration of forward-deployed engineering practice: start from the field workflow, ship something measurable, state the limits plainly.

## License

MIT — see `LICENSE` if present; synthetic data may be reused freely.
