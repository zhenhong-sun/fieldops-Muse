"""FastAPI entry point for FieldOps Copilot.

Run from the project root:
    uvicorn app.main:app --host 0.0.0.0 --port 8000

Zero external API keys required: without OPENAI_COMPATIBLE_* env vars the
service runs deterministic local reasoning and reports mode="local".
"""

from __future__ import annotations

import json
from functools import lru_cache

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import DATA_DIR, EVAL_DIR, STATIC_DIR, VERSION
from .data_loader import Corpus, load_corpus
from .diagnosis import diagnose
from .evaluation import contract_summary, run_evaluation
from .llm import LLMConfig
from .models import (
    DiagnoseRequest,
    DiagnoseResponse,
    EvalSummary,
    HealthResponse,
    SearchRequest,
    SearchResponse,
    WorkOrderRequest,
    WorkOrderResponse,
)
from .plc.api import router as plc_router
from .work_order import build_work_order

app = FastAPI(
    title="FieldOps Copilot",
    version=VERSION,
    description=(
        "Maintenance decision support on synthetic data. Read-only PLC "
        "monitoring and human-confirmed commands run against a simulated "
        "PLC only; no real plant connection, no automatic control."
    ),
)
app.include_router(plc_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def get_corpus() -> Corpus:
    return load_corpus(DATA_DIR)


def get_llm_config() -> LLMConfig:
    # Read per-request so env changes are honoured and health stays honest.
    return LLMConfig.from_env()


@app.get("/api/health", response_model=HealthResponse)
def health() -> dict:
    corpus = get_corpus()
    return {
        "status": "ok",
        "mode": get_llm_config().mode,
        "version": VERSION,
        "data": corpus.counts,
    }


@app.post("/api/search", response_model=SearchResponse)
def search(request: SearchRequest) -> dict:
    corpus = get_corpus()
    results = [
        {**doc.evidence(), "score": round(score, 4)}
        for doc, score in corpus.index.search(request.query, top_k=request.top_k)
    ]
    return {"results": results}


@app.post("/api/diagnose", response_model=DiagnoseResponse)
def diagnose_endpoint(request: DiagnoseRequest) -> dict:
    return diagnose(
        get_corpus(), request.symptom, request.equipment_id, get_llm_config()
    )


@app.post("/api/work-order", response_model=WorkOrderResponse)
def work_order_endpoint(request: WorkOrderRequest) -> dict:
    return build_work_order(
        get_corpus(),
        request.symptom,
        request.equipment_id,
        request.language,
        get_llm_config(),
    )


@app.get("/api/eval/summary", response_model=EvalSummary)
def eval_summary() -> dict:
    """Serve eval/results.json when present; otherwise compute for real."""
    results_path = EVAL_DIR / "results.json"
    if results_path.exists():
        try:
            stored = json.loads(results_path.read_text(encoding="utf-8"))
            return contract_summary(stored)
        except (ValueError, KeyError, TypeError):
            pass  # corrupt/partial file: fall through to live computation
    return contract_summary(run_evaluation(get_corpus(), get_llm_config()))


@app.get("/")
def index():
    """Serve the frontend when present; never crash when static/ is absent."""
    index_file = STATIC_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return JSONResponse(
        {
            "service": "FieldOps Copilot API",
            "version": VERSION,
            "mode": get_llm_config().mode,
            "health": "/api/health",
            "docs": "/docs",
            "note": "static/index.html not present yet; API is fully available.",
        }
    )


# check_dir=False: mounting must not crash before the frontend lands.
app.mount("/static", StaticFiles(directory=STATIC_DIR, check_dir=False), name="static")
