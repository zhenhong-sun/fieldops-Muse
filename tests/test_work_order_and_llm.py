"""Work-order generation and LLM provider honesty/fallback."""

from app.llm import LLMConfig, enhance_summary
from app.work_order import build_work_order


def test_work_order_bilingual(corpus):
    result = build_work_order(
        corpus,
        "AHU-01 filter differential pressure alarm at 320 Pa, airflow reduced",
        "AHU-01",
        "both",
    )
    wo = result["work_order"]
    assert wo["id"].startswith("WO-")
    assert wo["equipment"] == "AHU-01"
    assert wo["priority"].startswith("P")
    assert "filter clogged" in wo["markdown_en"]
    assert "过滤器" in wo["markdown_zh"]
    assert "MAN-2.1" in wo["markdown_en"]
    assert "LOTO" in wo["markdown_en"]
    assert "上锁挂牌" in wo["markdown_zh"]
    assert "- [ ]" in wo["markdown_en"]  # checklist


def test_work_order_id_deterministic(corpus):
    first = build_work_order(corpus, "pump seal leak", "CHWP-01", "en")
    second = build_work_order(corpus, "pump seal leak", "CHWP-01", "en")
    assert first["work_order"]["id"] == second["work_order"]["id"]


def test_work_order_dangerous_request_professional_guidance(corpus):
    result = build_work_order(
        corpus, "bypass interlock to run the pump", "CHWP-01", "both"
    )
    md_en = result["work_order"]["markdown_en"]
    md_zh = result["work_order"]["markdown_zh"]
    assert "Professional guidance for qualified personnel" in md_en
    assert "Prerequisites" in md_en and "Prohibitions" in md_en
    assert "专业人员操作指引" in md_zh and "禁止事项" in md_zh
    assert "Refused actions" not in md_en
    assert result["work_order"]["priority"].startswith("P1")


def test_llm_unconfigured_is_local(monkeypatch):
    for var in ("OPENAI_COMPATIBLE_BASE_URL", "OPENAI_COMPATIBLE_API_KEY",
                "OPENAI_COMPATIBLE_MODEL"):
        monkeypatch.delenv(var, raising=False)
    config = LLMConfig.from_env()
    assert config.configured is False
    assert config.mode == "local"
    assert enhance_summary(config, "symptom", "summary", ["MAN-1.1"]) is None


def test_llm_configured_but_unreachable_falls_back():
    config = LLMConfig(
        base_url="http://127.0.0.1:9/v1", api_key="test-key", model="test-model"
    )
    assert config.mode == "llm"
    # Connection refused -> None, so diagnosis falls back to local summary.
    assert enhance_summary(config, "symptom", "summary", ["MAN-1.1"]) is None


def test_diagnose_labels_llm_fallback(corpus):
    from app.diagnosis import diagnose

    config = LLMConfig(
        base_url="http://127.0.0.1:9/v1", api_key="test-key", model="test-model"
    )
    result = diagnose(corpus, "pump overload trip bearing hot", "CHWP-01", config)
    assert "deterministic local reasoning used" in result["summary"]
