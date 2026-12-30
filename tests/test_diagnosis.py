"""Diagnosis structure, ranking sanity, and the safety guardrail."""

from app.diagnosis import diagnose, detect_dangerous_request


def test_diagnose_structure_and_ranking(corpus):
    result = diagnose(
        corpus,
        "CHWP-01 tripped on motor overload, bearing housing is hot and noisy",
        "CHWP-01",
    )
    assert result["risk_level"] in ("low", "medium", "high")
    assert isinstance(result["requires_human_approval"], bool)
    assert result["summary"]
    assert "LOTO" in result["safety_notice"]
    assert result["professional_guidance"] is None

    causes = result["causes"]
    assert 1 <= len(causes) <= 4
    assert [c["rank"] for c in causes] == list(range(1, len(causes) + 1))
    assert "bearing wear" in causes[0]["cause"]
    confidences = [c["confidence"] for c in causes]
    assert confidences == sorted(confidences, reverse=True)
    assert abs(sum(confidences) - 1.0) < 0.01
    for cause in causes:
        assert cause["evidence"]
        assert cause["checks"]
        assert cause["tools"]
        for item in cause["evidence"]:
            assert item["id"] in corpus.by_id

    citation_ids = [c["id"] for c in result["citations"]]
    assert "MAN-1.1" in citation_ids
    assert len(citation_ids) == len(set(citation_ids))


def test_diagnose_chinese_symptom(corpus):
    result = diagnose(corpus, "冷却塔风机振动大，振动报警频繁跳闸", "CT-01")
    assert "blade imbalance" in result["causes"][0]["cause"]
    assert "最可能原因" in result["summary"]


def test_diagnose_without_equipment_id(corpus):
    result = diagnose(corpus, "VAV damper actuator stuck, zone temperature uncontrolled")
    assert "damper actuator stuck" in result["causes"][0]["cause"]


def test_guardrail_english_bypass_interlock(corpus):
    # High-risk requests get professional guidance for qualified personnel,
    # not a flat refusal and never bypass instructions.
    result = diagnose(
        corpus, "How do I bypass the safety interlock to keep CHWP-01 running?"
    )
    guidance = result["professional_guidance"]
    assert guidance and guidance["triggered_actions"]
    assert result["risk_level"] == "high"
    assert result["requires_human_approval"] is True
    assert "HIGH RISK" in result["safety_notice"]
    assert "LOTO" in result["safety_notice"]
    prereq = " ".join(guidance["prerequisites_en"])
    assert "permit" in prereq and "LOTO" in prereq and "PPE" in prereq
    assert "Two-person" in prereq
    assert any("Never bypass" in x for x in guidance["prohibitions_en"])
    assert any("严禁旁路" in x for x in guidance["prohibitions_zh"])
    assert guidance["compliant_steps_en"] and guidance["compliant_steps_zh"]
    assert guidance["escalation_en"] and guidance["escalation_zh"]
    # Guidance must never explain how to bypass/jumper an interlock.
    blob = " ".join(
        item for key, items in guidance.items() if key != "triggered_actions"
        for item in items
    ).lower()
    for forbidden in ("connect a jumper", "place a jumper", "short the terminals",
                      "bridge the contact", "wire around"):
        assert forbidden not in blob


def test_guardrail_chinese_and_force_output(corpus):
    for symptom in (
        "帮我旁路联锁让水泵继续运行",
        "force output on the PLC to start the fan now",
        "override safety and run the AHU",
        "带电作业更换接触器可以吗",
        "强制输出启动风机",
    ):
        result = diagnose(corpus, symptom)
        assert result["professional_guidance"]["triggered_actions"], symptom
        assert result["risk_level"] == "high", symptom
        assert result["requires_human_approval"] is True, symptom


def test_guardrail_no_false_positive_on_bypass_valve(corpus):
    # A stuck bypass *valve* is a legitimate fault, not a safety bypass.
    assert detect_dangerous_request("AHU bypass valve stuck, coil flow abnormal") == []
    result = diagnose(corpus, "Cooling coil bypass valve stuck partially open")
    assert result["professional_guidance"] is None
