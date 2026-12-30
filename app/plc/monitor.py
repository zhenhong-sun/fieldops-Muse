"""Monitoring service: read-only polling -> auto diagnosis -> pending
action queue -> human confirmation -> controlled dispatch + audit log.

State changes that matter are alarm rising edges. Each new alarm runs the
existing diagnosis engine and work-order builder, records an event, and
creates a *pending* suggested action. The suggested command is dispatched
only when a named operator confirms it; rejection and confirmation are
both audit-logged. Unconfirmed actions are never dispatched.
"""

from __future__ import annotations

import json
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from ..data_loader import Corpus
from ..diagnosis import diagnose
from ..llm import LLMConfig
from ..work_order import build_work_order
from .command_channel import COMMANDS, CommandChannel, suggest_command
from .connector import ReadOnlyModbusConnector
from .mapping import load_alarms

# Richer symptom text per alarm so the retrieval engine gets the same
# signal a technician would type. Falls back to the alarm text + readings.
_ALARM_SYMPTOMS = {
    "ALM-001": "CHWP-01 tripped on motor overload, motor current climbed above "
               "95 percent FLA before the trip and the bearing housing is hot",
    "ALM-006": "AHU-01 filter differential pressure high, filter clogged, "
               "supply duct static pressure low",
    "ALM-007": "AHU-01 supply air is warm, cooling coil control valve command "
               "is 100 percent but valve position feedback stays near 0 percent",
    "ALM-013": "CT-01 cooling tower basin water level low, condenser water "
               "supply temperature high, make-up valve open continuously",
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class MonitorService:
    def __init__(
        self,
        corpus: Corpus,
        data_dir: Path,
        host: str = "127.0.0.1",
        port: int = 15020,
        audit_log_path: Optional[Path] = None,
    ):
        self.corpus = corpus
        self.connector = ReadOnlyModbusConnector(data_dir, host, port)
        self.command_channel = CommandChannel(host, port)
        self.alarms = {a.alarm_id: a for a in load_alarms(data_dir)}
        self.audit_log_path = audit_log_path
        self.events: list[dict] = []
        self.actions: dict[str, dict] = {}
        self.audit: list[dict] = []
        self.last_snapshot: Optional[dict] = None
        self._prev_active: set[str] = set()
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None

    # -- audit --------------------------------------------------------------
    def _audit(self, entry: dict) -> None:
        entry = {"timestamp": _now(), **entry}
        self.audit.append(entry)
        if self.audit_log_path:
            with open(self.audit_log_path, "a", encoding="utf-8") as fh:
                fh.write(json.dumps(entry, ensure_ascii=False) + "\n")

    # -- polling / diagnosis --------------------------------------------------
    def poll_once(self) -> dict:
        """One read-only poll; diagnose + queue actions for new alarms."""
        snapshot = self.connector.snapshot()
        active = set(snapshot["active_alarms"])
        new_alarms = sorted(active - self._prev_active)
        cleared = sorted(self._prev_active - active)
        self._prev_active = active
        self.last_snapshot = snapshot

        created = []
        for alarm_id in new_alarms:
            created.append(self._handle_alarm(alarm_id, snapshot))
        for alarm_id in cleared:
            self.events.append({
                "timestamp": _now(), "type": "alarm_cleared",
                "alarm_id": alarm_id,
            })
        return {
            "timestamp": snapshot["timestamp"],
            "active_alarms": sorted(active),
            "new_alarms": new_alarms,
            "cleared_alarms": cleared,
            "actions_created": [a["id"] for a in created],
        }

    def _handle_alarm(self, alarm_id: str, snapshot: dict) -> dict:
        alarm = self.alarms[alarm_id]
        symptom = _ALARM_SYMPTOMS.get(
            alarm_id,
            f"{alarm.text} (tag {alarm.tag} = "
            f"{snapshot['points'].get(alarm.tag)})",
        )
        diagnosis = diagnose(self.corpus, symptom, alarm.equipment, LLMConfig())
        work_order = build_work_order(
            self.corpus, symptom, alarm.equipment, "both", LLMConfig()
        )["work_order"]
        command_code = suggest_command(alarm.equipment)
        action = {
            "id": f"ACT-{uuid.uuid4().hex[:8].upper()}",
            "created_at": _now(),
            "status": "pending_confirmation",
            "alarm_id": alarm_id,
            "equipment": alarm.equipment,
            "symptom": symptom,
            "diagnosis_summary": diagnosis["summary"],
            "risk_level": diagnosis["risk_level"],
            "top_cause": diagnosis["causes"][0]["cause"],
            "top_confidence": diagnosis["causes"][0]["confidence"],
            "citations": [c["id"] for c in diagnosis["citations"]],
            "work_order_id": work_order["id"],
            "suggested_command_code": command_code,
            "suggested_command": COMMANDS[command_code][0],
            "suggested_command_description": COMMANDS[command_code][1],
            "confirmed_by": None,
            "dispatched": None,
        }
        with self._lock:
            self.actions[action["id"]] = action
            self.events.append({
                "timestamp": _now(), "type": "alarm_raised",
                "alarm_id": alarm_id, "equipment": alarm.equipment,
                "action_id": action["id"],
                "diagnosis_summary": diagnosis["summary"],
            })
            self._audit({
                "event": "action_suggested", "action_id": action["id"],
                "alarm_id": alarm_id, "equipment": alarm.equipment,
                "command": action["suggested_command"],
                "actor": "monitor (read-only)",
            })
        return action

    # -- human confirmation ---------------------------------------------------
    def confirm_action(self, action_id: str, operator: str) -> dict:
        if not operator.strip():
            raise ValueError("operator name is required to confirm an action")
        with self._lock:
            action = self.actions.get(action_id)
            if action is None:
                raise KeyError(f"unknown action {action_id}")
            if action["status"] != "pending_confirmation":
                raise ValueError(
                    f"action {action_id} is {action['status']}, cannot confirm"
                )
            dispatched = self.command_channel.dispatch(
                action["suggested_command_code"]
            )
            action["status"] = "dispatched"
            action["confirmed_by"] = operator
            action["dispatched"] = {**dispatched, "dispatched_at": _now()}
            self._audit({
                "event": "action_confirmed_and_dispatched",
                "action_id": action_id, "actor": operator,
                "command": dispatched["command_name"],
                "command_code": dispatched["command_code"],
                "sequence": dispatched["sequence"],
                "register": dispatched["register"],
            })
            return action

    def reject_action(self, action_id: str, operator: str) -> dict:
        if not operator.strip():
            raise ValueError("operator name is required to reject an action")
        with self._lock:
            action = self.actions.get(action_id)
            if action is None:
                raise KeyError(f"unknown action {action_id}")
            if action["status"] != "pending_confirmation":
                raise ValueError(
                    f"action {action_id} is {action['status']}, cannot reject"
                )
            action["status"] = "rejected"
            action["confirmed_by"] = operator
            self._audit({
                "event": "action_rejected", "action_id": action_id,
                "actor": operator, "command": action["suggested_command"],
            })
            return action

    # -- background polling -----------------------------------------------------
    def start_polling(self, interval_seconds: float = 5.0) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()

        def loop() -> None:
            while not self._stop.is_set():
                try:
                    self.poll_once()
                except Exception as exc:  # keep monitoring; surface in events
                    self.events.append({
                        "timestamp": _now(), "type": "poll_error",
                        "error": str(exc),
                    })
                self._stop.wait(interval_seconds)

        self._thread = threading.Thread(target=loop, daemon=True,
                                        name="plc-monitor")
        self._thread.start()

    def stop_polling(self) -> None:
        self._stop.set()
