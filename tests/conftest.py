import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from app.config import DATA_DIR  # noqa: E402
from app.data_loader import load_corpus  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def corpus():
    return load_corpus(DATA_DIR)


@pytest.fixture(scope="session")
def client():
    return TestClient(app)
