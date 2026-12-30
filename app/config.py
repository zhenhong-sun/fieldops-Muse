"""Paths and version configuration (environment-overridable for tests/Docker)."""

from __future__ import annotations

import os
from pathlib import Path

VERSION = "0.1.0"

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("FIELDOPS_DATA_DIR", BASE_DIR / "data"))
EVAL_DIR = Path(os.environ.get("FIELDOPS_EVAL_DIR", BASE_DIR / "eval"))
STATIC_DIR = Path(os.environ.get("FIELDOPS_STATIC_DIR", BASE_DIR / "static"))
