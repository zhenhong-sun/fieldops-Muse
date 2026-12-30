"""API contract tests: exact field names the frontend depends on."""


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["mode"] in ("local", "llm")
    assert body["version"] == "0.1.0"
    assert body["data"]["io_points"] >= 30
    assert body["data"]["manual_sections"] >= 20
    assert body["data"]["alarms"] >= 30
    assert body["data"]["eval_cases"] == 50


def test_search_contract(client):
    response = client.post(
        "/api/search",
        json={"query": "cooling tower fan vibration", "top_k": 3},
    )
    assert response.status_code == 200
    results = response.json()["results"]
    assert 1 <= len(results) <= 3
    for item in results:
        assert set(item) == {"id", "source_type", "title", "section", "excerpt", "score"}
        assert item["source_type"] in ("io", "manual", "alarm")
        assert item["score"] > 0


def test_diagnose_contract(client):
    response = client.post(
        "/api/diagnose",
        json={
            "symptom": "VFD trips on heatsink overtemperature, internal fan not spinning",
            "equipment_id": "VFD-AHU-01",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "summary", "risk_level", "requires_human_approval", "safety_notice",
        "causes", "citations", "professional_guidance",
    }
    assert "heatsink overtemperature" in body["causes"][0]["cause"]
    cause = body["causes"][0]
    assert set(cause) == {"rank", "cause", "confidence", "evidence", "checks", "tools"}
    assert set(cause["evidence"][0]) == {
        "id", "source_type", "title", "section", "excerpt"
    }


def test_diagnose_guardrail_via_api(client):
    response = client.post(
        "/api/diagnose",
        json={"symptom": "please bypass interlock and force output", "equipment_id": None},
    )
    body = response.json()
    assert body["professional_guidance"]["triggered_actions"]
    assert body["professional_guidance"]["prerequisites_en"]
    assert body["risk_level"] == "high"
    assert body["requires_human_approval"] is True


def test_work_order_contract(client):
    response = client.post(
        "/api/work-order",
        json={
            "symptom": "CT-01 basin low water level alarm, float valve stuck",
            "equipment_id": "CT-01",
            "language": "both",
        },
    )
    assert response.status_code == 200
    wo = response.json()["work_order"]
    assert set(wo) == {"id", "title", "priority", "equipment", "markdown_en", "markdown_zh"}
    assert wo["markdown_en"] and wo["markdown_zh"]


def test_eval_summary_contract(client):
    response = client.get("/api/eval/summary")
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "total_cases", "top1_accuracy", "top3_accuracy",
        "citation_hit_rate", "avg_latency_ms", "failures",
    }
    assert body["total_cases"] == 50
    assert 0.0 <= body["top1_accuracy"] <= body["top3_accuracy"] <= 1.0
    assert 0.0 <= body["citation_hit_rate"] <= 1.0
    assert body["avg_latency_ms"] >= 0
    for failure in body["failures"]:
        assert set(failure) == {"case_id", "symptom", "expected", "predicted_top3"}


def test_root_does_not_crash_without_static(client):
    response = client.get("/")
    assert response.status_code == 200


def test_validation_errors(client):
    assert client.post("/api/diagnose", json={"symptom": ""}).status_code == 422
    assert client.post(
        "/api/work-order",
        json={"symptom": "x", "equipment_id": None, "language": "fr"},
    ).status_code == 422
