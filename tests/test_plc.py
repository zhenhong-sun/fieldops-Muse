"""PLC integration: simulated PLC, read-only monitor, human confirmation."""

from __future__ import annotations

import inspect
import itertools

import pytest

from app.config import DATA_DIR
from app.plc import connector as connector_module
from app.plc.command_channel import CommandChannel
from app.plc.connector import ReadOnlyModbusConnector
from app.plc.monitor import MonitorService
from app.plc.simulator import SimulatedPLC

_port_counter = itertools.count(15100)


@pytest.fixture()
def plc():
    sim = SimulatedPLC(DATA_DIR, port=next(_port_counter))
    sim.start()
    return sim


@pytest.fixture()
def monitor(corpus, plc):
    return MonitorService(corpus, DATA_DIR, port=plc.port)


def test_readonly_connector_has_no_write_path():
    """The monitoring connector must not expose any write operation."""
    public = [n for n in dir(ReadOnlyModbusConnector) if not n.startswith("_")]
    assert not any("write" in n.lower() for n in public)
    source = inspect.getsource(connector_module)
    assert "write_register" not in source
    assert "write_coil" not in source


def test_snapshot_reads_points_and_alarms(plc):
    conn = ReadOnlyModbusConnector(DATA_DIR, port=plc.port)
    snap = conn.snapshot()
    assert snap["points"]["CHWP01_CURR"] == 70.0
    assert snap["active_alarms"] == []
    plc.set_scenario("pump_overload")
    snap = conn.snapshot()
    assert snap["points"]["CHWP01_CURR"] == 98.0
    assert snap["points"]["CHWP01_TRIP"] == 1.0
    assert snap["active_alarms"] == ["ALM-001"]


def test_fault_triggers_diagnosis_and_pending_action(plc, monitor):
    assert monitor.poll_once()["new_alarms"] == []
    plc.set_scenario("ahu_valve_stuck")
    poll = monitor.poll_once()
    assert poll["new_alarms"] == ["ALM-007"]
    action = monitor.actions[poll["actions_created"][0]]
    assert action["status"] == "pending_confirmation"
    assert action["equipment"] == "AHU-01"
    assert action["citations"], "diagnosis must cite evidence"
    assert action["work_order_id"].startswith("WO-")
    # Re-polling the same active alarm must not duplicate the action.
    assert monitor.poll_once()["actions_created"] == []


def test_unconfirmed_action_is_never_dispatched(plc, monitor):
    monitor.poll_once()
    plc.set_scenario("pump_overload")
    monitor.poll_once()
    assert plc.read_command() == 0


def test_confirm_dispatches_and_audits(plc, monitor):
    monitor.poll_once()
    plc.set_scenario("pump_overload")
    action_id = monitor.poll_once()["actions_created"][0]
    action = monitor.confirm_action(action_id, operator="Tech A")
    assert action["status"] == "dispatched"
    assert plc.read_command() == action["suggested_command_code"] == 1
    events = [e["event"] for e in monitor.audit]
    assert events == ["action_suggested", "action_confirmed_and_dispatched"]
    assert monitor.audit[-1]["actor"] == "Tech A"
    with pytest.raises(ValueError):
        monitor.confirm_action(action_id, operator="Tech A")


def test_reject_never_dispatches(plc, monitor):
    monitor.poll_once()
    plc.set_scenario("basin_low")
    action_id = monitor.poll_once()["actions_created"][0]
    action = monitor.reject_action(action_id, operator="Tech B")
    assert action["status"] == "rejected"
    assert plc.read_command() == 0
    assert monitor.audit[-1]["event"] == "action_rejected"


def test_confirm_requires_operator_name(plc, monitor):
    monitor.poll_once()
    plc.set_scenario("filter_clogged")
    action_id = monitor.poll_once()["actions_created"][0]
    with pytest.raises(ValueError):
        monitor.confirm_action(action_id, operator="  ")


def test_command_channel_whitelist(plc):
    channel = CommandChannel(port=plc.port)
    with pytest.raises(PermissionError):
        channel._write_whitelisted(0, 1)  # point register: never writable
    with pytest.raises(PermissionError):
        channel.dispatch(42)  # unknown command code
    result = channel.dispatch(9)
    assert result["command_name"] == "ACKNOWLEDGE_ONLY"
    assert plc.read_command() == 9
