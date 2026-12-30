"""Register map between the synthetic IO list and Modbus holding registers.

Layout (all holding registers, engineering value x10 as unsigned 16-bit):
  0..43     IO points from data/io_list.csv, in file order
  100..136  alarm active flags from data/alarms.csv, in file order (0/1)
  200       command register (written ONLY by the controlled command channel)
  201       command sequence number (increments per dispatched command)
  202       command acknowledgement echo (simulator mirrors 200 -> 202)

This mapping is the same artefact a real deployment would build from the
site IO list / PLC tag export — see docs/PLC_INTEGRATION.md.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path

SCALE = 10
ALARM_BASE = 100
COMMAND_REGISTER = 200
COMMAND_SEQ_REGISTER = 201
COMMAND_ACK_REGISTER = 202
REGISTER_COUNT = 300

# Plausible "normal operation" engineering values for every synthetic tag.
NORMAL_VALUES: dict[str, float] = {
    "CHWP01_RUN": 1, "CHWP01_TRIP": 0, "CHWP01_CURR": 70, "CHWP01_SUCT_P": 310,
    "CHWP01_DISCH_P": 570, "CHWP01_FLOW_SW": 1, "CHWP01_VIB": 2.5,
    "CHWP01_BRG_T": 55, "CHWP01_START_CMD": 1, "CHWP01_SEAL_LEAK": 0,
    "AHU01_SF_RUN": 1, "AHU01_SF_FAULT": 0, "AHU01_DAT": 13, "AHU01_RAT": 24,
    "AHU01_FILTER_DP": 90, "AHU01_DUCT_P": 500, "AHU01_CCV_CMD": 60,
    "AHU01_CCV_FB": 60, "AHU01_FREEZE": 0, "AHU01_OA_DMP": 20, "AHU01_RH": 52,
    "AHU01_SF_SPEED": 42, "CT01_FAN_RUN": 1, "CT01_FAN_CURR": 21,
    "CT01_VIB": 1.9, "CT01_BASIN_LVL": 75, "CT01_MAKEUP_VLV": 0,
    "CT01_CWS_T": 30, "CT01_CWR_T": 35, "VAV12_DMP_CMD": 60,
    "VAV12_DMP_FB": 60, "VAV12_FLOW": 300, "VAV12_ZONE_T": 23,
    "VAV12_RH_VLV": 0, "VFD01_FREQ": 42, "VFD01_CURR": 68,
    "VFD01_DCBUS": 555, "VFD01_HS_T": 58, "MCC01_CTRL_V": 24,
    "MCC01_CONTACTOR": 1, "PLC01_AI1_RAW": 12000, "PLC01_COMMS_OK": 1,
    "PLC01_CPU_LOAD": 32, "PLC01_PS_V": 24,
}


@dataclass(frozen=True)
class PointDef:
    tag: str
    equipment: str
    description: str
    address: int
    unit: str

    def encode(self, value: float) -> int:
        return max(0, min(65535, round(value * SCALE)))

    def decode(self, raw: int) -> float:
        return raw / SCALE


@dataclass(frozen=True)
class AlarmDef:
    alarm_id: str
    equipment: str
    tag: str
    text: str
    severity: str
    address: int


def load_points(data_dir: Path) -> list[PointDef]:
    with open(data_dir / "io_list.csv", newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    return [
        PointDef(
            tag=row["tag"], equipment=row["equipment"],
            description=row["description"], address=i, unit=row["unit"],
        )
        for i, row in enumerate(rows)
    ]


def load_alarms(data_dir: Path) -> list[AlarmDef]:
    with open(data_dir / "alarms.csv", newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    return [
        AlarmDef(
            alarm_id=row["alarm_id"], equipment=row["equipment"],
            tag=row["tag"], text=row["alarm_text"], severity=row["severity"],
            address=ALARM_BASE + i,
        )
        for i, row in enumerate(rows)
    ]
