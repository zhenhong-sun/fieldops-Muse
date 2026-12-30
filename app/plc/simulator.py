"""Simulated PLC: a local Modbus TCP server standing in for a real PLC.

It exposes the synthetic IO points / alarms from data/*.csv as holding
registers (see mapping.py) and provides fault scenarios a demo or test can
trigger. The simulator changes its own registers through its own client —
that models the PLC's internal logic reacting to the process. It is NOT
part of the monitoring path: the monitor's connector is read-only, and the
only write path from FieldOps is the controlled command channel writing
the command register after human confirmation.

Never point this at, or confuse it with, real plant equipment.
"""

from __future__ import annotations

import asyncio
import threading
import time
from pathlib import Path

from pymodbus.client import ModbusTcpClient
from pymodbus.server import ModbusTcpServer
from pymodbus.simulator import DataType, SimData, SimDevice

from .mapping import (
    COMMAND_ACK_REGISTER,
    COMMAND_REGISTER,
    NORMAL_VALUES,
    REGISTER_COUNT,
    load_alarms,
    load_points,
)

# scenario name -> (point overrides, alarm ids to activate)
SCENARIOS: dict[str, tuple[dict[str, float], list[str]]] = {
    "normal": ({}, []),
    "pump_overload": (
        {"CHWP01_CURR": 98, "CHWP01_TRIP": 1, "CHWP01_RUN": 0,
         "CHWP01_FLOW_SW": 0, "CHWP01_VIB": 8.5, "CHWP01_BRG_T": 92},
        ["ALM-001"],
    ),
    "ahu_valve_stuck": (
        {"AHU01_CCV_CMD": 100, "AHU01_CCV_FB": 0, "AHU01_DAT": 21},
        ["ALM-007"],
    ),
    "filter_clogged": (
        {"AHU01_FILTER_DP": 320, "AHU01_DUCT_P": 380},
        ["ALM-006"],
    ),
    "basin_low": (
        {"CT01_BASIN_LVL": 32, "CT01_CWS_T": 38, "CT01_MAKEUP_VLV": 1},
        ["ALM-013"],
    ),
}


class SimulatedPLC:
    """Modbus TCP server + scenario control, for demo/tests only."""

    def __init__(self, data_dir: Path, host: str = "127.0.0.1", port: int = 15020):
        self.host, self.port = host, port
        self.points = load_points(data_dir)
        self.alarms = load_alarms(data_dir)
        self._point_by_tag = {p.tag: p for p in self.points}
        self._alarm_by_id = {a.alarm_id: a for a in self.alarms}
        self._thread: threading.Thread | None = None
        self._client: ModbusTcpClient | None = None
        self.scenario = "normal"

    # -- lifecycle ---------------------------------------------------------
    def start(self, timeout: float = 10.0) -> None:
        hr = [SimData(0, count=REGISTER_COUNT,
                      values=[0] * REGISTER_COUNT,
                      datatype=DataType.REGISTERS)]
        device = SimDevice(1, simdata=([], [], hr, []))

        async def serve() -> None:
            server = ModbusTcpServer(device, address=(self.host, self.port))
            await server.serve_forever()

        self._thread = threading.Thread(
            target=lambda: asyncio.run(serve()), daemon=True,
            name="simulated-plc",
        )
        self._thread.start()
        deadline = time.time() + timeout
        self._client = ModbusTcpClient(self.host, port=self.port, timeout=2)
        while time.time() < deadline:
            if self._client.connect():
                break
            time.sleep(0.1)
        else:
            raise RuntimeError(f"simulated PLC did not start on {self.host}:{self.port}")
        self.set_scenario("normal")

    # -- simulator-internal register writes (models PLC logic) -------------
    def _write(self, address: int, value: int) -> None:
        assert self._client is not None, "simulator not started"
        result = self._client.write_register(address, value)
        if result.isError():
            raise RuntimeError(f"simulator write failed at {address}: {result}")

    def set_scenario(self, name: str) -> None:
        if name not in SCENARIOS:
            raise ValueError(f"unknown scenario {name!r}; choose from {sorted(SCENARIOS)}")
        overrides, active_alarms = SCENARIOS[name]
        for point in self.points:
            value = overrides.get(point.tag, NORMAL_VALUES.get(point.tag, 0))
            self._write(point.address, point.encode(value))
        for alarm in self.alarms:
            self._write(alarm.address, 1 if alarm.alarm_id in active_alarms else 0)
        self.scenario = name

    def read_command(self) -> int:
        """What the command register currently holds (0 = no command)."""
        assert self._client is not None, "simulator not started"
        result = self._client.read_holding_registers(COMMAND_REGISTER, count=1)
        return result.registers[0]

    def acknowledge_command(self) -> int:
        """Mirror command -> ack, modelling the PLC accepting the command."""
        command = self.read_command()
        self._write(COMMAND_ACK_REGISTER, command)
        return command
