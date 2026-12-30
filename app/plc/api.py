"""HTTP API for PLC monitoring (simulated PLC) + semi-automatic actions.

Demo wiring: POST /api/plc/demo/start boots the simulated PLC and the
read-only monitor in-process; scenario endpoints trigger faults on the
simulator only. In a real deployment the simulator is replaced by the
site PLC address and scenario endpoints do not exist.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..config import DATA_DIR
from ..data_loader import Corpus, load_corpus
from .monitor import MonitorService
from .simulator import SCENARIOS, SimulatedPLC

router = APIRouter(prefix="/api/plc", tags=["plc"])

PLC_HOST = os.environ.get("FIELDOPS_PLC_HOST", "127.0.0.1")
PLC_PORT = int(os.environ.get("FIELDOPS_PLC_PORT", "15020"))

_simulator: Optional[SimulatedPLC] = None
_monitor: Optional[MonitorService] = None
_corpus: Optional[Corpus] = None


def _get_monitor() -> MonitorService:
    global _monitor, _corpus
    if _monitor is None:
        _corpus = _corpus or load_corpus(DATA_DIR)
        audit_path = os.environ.get("FIELDOPS_PLC_AUDIT_LOG")
        _monitor = MonitorService(
            _corpus, DATA_DIR, PLC_HOST, PLC_PORT,
            audit_log_path=Path(audit_path) if audit_path else None,
        )
    return _monitor


class ScenarioRequest(BaseModel):
    name: str = Field(min_length=1)


class ConfirmRequest(BaseModel):
    operator: str = Field(min_length=1)


@router.get("/status")
def status() -> dict:
    monitor = _get_monitor()
    return {
        "simulator_running": _simulator is not None,
        "scenario": _simulator.scenario if _simulator else None,
        "plc_address": f"{PLC_HOST}:{PLC_PORT}",
        "mode": "read-only monitoring + human-confirmed commands (simulated PLC)",
        "pending_actions": sum(
            1 for a in monitor.actions.values()
            if a["status"] == "pending_confirmation"
        ),
        "last_snapshot": monitor.last_snapshot,
    }


@router.post("/demo/start")
def demo_start() -> dict:
    """Start the simulated PLC and background read-only polling."""
    global _simulator
    if _simulator is None:
        _simulator = SimulatedPLC(DATA_DIR, PLC_HOST, PLC_PORT)
        _simulator.start()
    monitor = _get_monitor()
    monitor.start_polling(interval_seconds=2.0)
    return {"started": True, "scenario": _simulator.scenario,
            "plc_address": f"{PLC_HOST}:{PLC_PORT}"}


@router.post("/simulator/scenario")
def set_scenario(request: ScenarioRequest) -> dict:
    if _simulator is None:
        raise HTTPException(409, "simulator not started; POST /api/plc/demo/start first")
    if request.name not in SCENARIOS:
        raise HTTPException(422, f"unknown scenario; choose from {sorted(SCENARIOS)}")
    _simulator.set_scenario(request.name)
    poll = _get_monitor().poll_once()
    return {"scenario": request.name, "poll": poll}


@router.post("/poll")
def poll() -> dict:
    return _get_monitor().poll_once()


@router.get("/events")
def events() -> dict:
    return {"events": _get_monitor().events[-100:]}


@router.get("/actions")
def actions() -> dict:
    return {"actions": list(_get_monitor().actions.values())}


@router.post("/actions/{action_id}/confirm")
def confirm(action_id: str, request: ConfirmRequest) -> dict:
    try:
        return _get_monitor().confirm_action(action_id, request.operator)
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.post("/actions/{action_id}/reject")
def reject(action_id: str, request: ConfirmRequest) -> dict:
    try:
        return _get_monitor().reject_action(action_id, request.operator)
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.get("/audit")
def audit() -> dict:
    return {"audit": _get_monitor().audit[-100:]}
