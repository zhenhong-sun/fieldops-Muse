"""Read-only Modbus connector for the monitoring path.

Deliberately exposes ONLY read operations. There is no write method on
this class and the underlying client is never handed out, so the monitor
cannot write to a controller even by accident. Writes exist in exactly
one place: command_channel.py, gated by human confirmation.
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from pymodbus.client import ModbusTcpClient

from .mapping import ALARM_BASE, load_alarms, load_points


class ReadOnlyModbusConnector:
    def __init__(self, data_dir: Path, host: str = "127.0.0.1", port: int = 15020):
        self.host, self.port = host, port
        self.points = load_points(data_dir)
        self.alarms = load_alarms(data_dir)
        self._client = ModbusTcpClient(host, port=port, timeout=3)

    def connect(self) -> bool:
        return bool(self._client.connect())

    def close(self) -> None:
        self._client.close()

    def _read_registers(self, address: int, count: int) -> list[int]:
        result = self._client.read_holding_registers(address, count=count)
        if result.isError():
            raise RuntimeError(f"Modbus read failed at {address}: {result}")
        return list(result.registers)

    def snapshot(self) -> dict:
        """One poll: all point values + active alarms, engineering units."""
        if not self._client.connected:
            self.connect()
        point_raw = self._read_registers(0, len(self.points))
        alarm_raw = self._read_registers(ALARM_BASE, len(self.alarms))
        return {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "points": {
                point.tag: point.decode(point_raw[point.address])
                for point in self.points
            },
            "active_alarms": [
                alarm.alarm_id
                for alarm in self.alarms
                if alarm_raw[alarm.address - ALARM_BASE]
            ],
        }
