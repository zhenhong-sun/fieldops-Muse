"""Controlled write channel — the ONLY write path toward a controller.

Semi-automatic contract:
  * A diagnosis produces a *suggested* command in the pending queue.
  * Nothing is written until a named human confirms that specific action.
  * This channel then writes exactly two whitelisted registers: the
    command register and its sequence number. Any other address, and any
    command code outside the allowed set, is refused in code.
  * Every dispatch is audit-logged by the monitor (who/when/what).

In this repo the target is the simulated PLC. Against real plant this
channel must additionally sit behind site authorisation, network
segmentation and the PLC's own interlocks — see docs/PLC_INTEGRATION.md.
"""

from __future__ import annotations

from pymodbus.client import ModbusTcpClient

from .mapping import COMMAND_REGISTER, COMMAND_SEQ_REGISTER

# code -> (name, human-readable description). Commands are requests to the
# PLC program, which remains free to reject them via its own interlocks.
COMMANDS: dict[int, tuple[str, str]] = {
    1: ("REQUEST_STOP_CHWP01",
        "Request controlled stop of CHWP-01 and lock out auto-restart pending inspection"),
    2: ("REQUEST_AHU01_MANUAL_INSPECTION",
        "Request AHU-01 to hold current state for manual valve/filter inspection"),
    3: ("REQUEST_CT01_MAKEUP_OVERRIDE_CHECK",
        "Request CT-01 make-up water control check and basin level alarm hold"),
    9: ("ACKNOWLEDGE_ONLY",
        "Acknowledge alarm only; no equipment state change requested"),
}

_EQUIPMENT_COMMAND = {
    "CHWP-01": 1,
    "AHU-01": 2,
    "CT-01": 3,
}

_WRITABLE_ADDRESSES = {COMMAND_REGISTER, COMMAND_SEQ_REGISTER}


def suggest_command(equipment: str) -> int:
    return _EQUIPMENT_COMMAND.get(equipment, 9)


class CommandChannel:
    def __init__(self, host: str = "127.0.0.1", port: int = 15020):
        self.host, self.port = host, port
        self._client = ModbusTcpClient(host, port=port, timeout=3)
        self._seq = 0

    def _write_whitelisted(self, address: int, value: int) -> None:
        if address not in _WRITABLE_ADDRESSES:
            raise PermissionError(
                f"command channel may only write {_WRITABLE_ADDRESSES}, not {address}"
            )
        result = self._client.write_register(address, value)
        if result.isError():
            raise RuntimeError(f"command write failed at {address}: {result}")

    def dispatch(self, command_code: int) -> dict:
        """Write a confirmed command. Call ONLY after human confirmation."""
        if command_code not in COMMANDS:
            raise PermissionError(f"command code {command_code} not in allowed set")
        if not self._client.connected:
            self._client.connect()
        self._seq += 1
        self._write_whitelisted(COMMAND_REGISTER, command_code)
        self._write_whitelisted(COMMAND_SEQ_REGISTER, self._seq)
        name, description = COMMANDS[command_code]
        return {
            "command_code": command_code,
            "command_name": name,
            "description": description,
            "sequence": self._seq,
            "register": COMMAND_REGISTER,
        }
