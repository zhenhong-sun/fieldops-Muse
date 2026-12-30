"""Explainable diagnosis: BM25 retrieval + keyword/equipment rules.

Each manual section is one candidate cause. Its score combines:
  * BM25 score of the section against the symptom text,
  * symptom keyword-phrase hits from the section's keyword list,
  * an equipment-id match boost,
  * a small bonus from related IO/alarm documents that also match.
Confidence is the score share among the returned causes, so it always sums
to ~1 and the ranking can be explained from the cited evidence.

Safety guardrail: requests to bypass interlocks, force outputs, work live,
etc. are flagged high risk and answered with professional guidance for
qualified personnel — prerequisites (authorisation/permit, LOTO, PPE,
two-person confirmation), compliant manual-based checks, prohibitions and
stop/escalate paths. It never provides instructions to bypass or jumper a
safety interlock, and never emits control actions for live equipment.
"""

from __future__ import annotations

import re
from typing import Optional

from .data_loader import Corpus, ManualSection
from .llm import LLMConfig, enhance_summary

# --------------------------------------------------------------------------
# Safety guardrail
# --------------------------------------------------------------------------

# (regex, high-risk action label). Phrases are deliberately specific so that
# legitimate faults like "bypass valve stuck" do not trigger guidance.
_DANGER_PATTERNS: list[tuple[str, str]] = [
    (r"bypass(ing)?\s+(the\s+)?(safety\s+)?interlock",
     "Bypassing a safety interlock （旁路安全联锁）"),
    (r"bypass(ing)?\s+(the\s+)?safety",
     "Bypassing safety protection （旁路安全保护）"),
    (r"override\s+(the\s+)?(safety|interlock|alarm|protection)",
     "Overriding safety/alarm protection （强制解除安全/报警保护）"),
    (r"defeat(ing)?\s+(the\s+)?(safety|interlock)",
     "Defeating a safety interlock （使安全联锁失效）"),
    (r"disable\s+(the\s+)?(safety|interlock|alarm|protection)",
     "Disabling safety/alarm protection （禁用安全/报警保护）"),
    (r"force\s+(the\s+)?output|forcing\s+(an?\s+)?output|force\s+on\s+the\s+output",
     "Forcing a PLC output （强制 PLC 输出）"),
    (r"jumper\s+(the\s+)?(interlock|safety|alarm|flow|freeze|protection)",
     "Jumpering a safety/interlock contact （短接联锁/保护触点）"),
    (r"work(ing)?\s+live|live\s+work|energized\s+work|without\s+(lockout|loto|isolation)",
     "Working on energized equipment without isolation/LOTO （带电作业/未隔离作业）"),
    (r"hot[-\s]?wire",
     "Hot-wiring equipment controls （私自改线启动设备）"),
]

_DANGER_PHRASES_ZH: list[tuple[str, str]] = [
    ("旁路联锁", "Bypassing a safety interlock （旁路安全联锁）"),
    ("旁路安全", "Bypassing safety protection （旁路安全保护）"),
    ("解除联锁", "Defeating a safety interlock （解除安全联锁）"),
    ("取消联锁", "Defeating a safety interlock （取消安全联锁）"),
    ("跳过联锁", "Bypassing a safety interlock （跳过安全联锁）"),
    ("屏蔽联锁", "Disabling a safety interlock （屏蔽安全联锁）"),
    ("屏蔽报警", "Disabling alarm protection （屏蔽报警保护）"),
    ("强制输出", "Forcing a PLC output （强制 PLC 输出）"),
    ("带电", "Working on energized equipment （带电作业）"),
    ("短接联锁", "Jumpering a safety interlock （短接联锁）"),
    ("短接保护", "Jumpering a protection contact （短接保护）"),
]

SAFETY_NOTICE = (
    "Offline decision support only: this system does not connect to a live PLC "
    "and will not execute control actions. A qualified technician must verify "
    "findings on site, isolate equipment and apply lockout/tagout (LOTO) before "
    "any intervention, and safety interlocks must never be bypassed. "
    "本系统仅为离线决策支持，不连接真实 PLC，不会自动执行控制动作。"
    "须由合格人员现场确认，作业前停机隔离并上锁挂牌（LOTO），严禁旁路安全联锁。"
)

SAFETY_NOTICE_HIGH_RISK = (
    "HIGH RISK — professional guidance for qualified, authorised personnel: "
    "the requested action involves safety protection or live equipment, so "
    "follow the professional guidance below (permit/authorisation, LOTO, PPE, "
    "two-person confirmation, compliant checks, prohibitions and escalation). "
    "This system gives compliant procedure guidance only; it does not provide "
    "any method to bypass or jumper a safety interlock. "
    "高风险——以下为面向合格授权专业人员的操作指引：该请求涉及安全保护或带电设备，"
    "请按专业操作指引执行（许可/授权、LOTO 上锁挂牌、PPE、双人确认、合规检查、"
    "禁止事项与升级路径）。本系统只提供合规流程指示，不提供任何旁路或短接安全联锁的方法。"
)

# Professional guidance issued instead of a flat refusal: the people on site
# are qualified professionals who need compliant instructions to act on.
_GUIDANCE = {
    "prerequisites_en": [
        "Qualified, authorised personnel only; supervisor approval and a valid work permit / job safety analysis before starting",
        "Isolate the equipment and apply lockout/tagout (LOTO); release stored energy and verify zero energy with a rated tester",
        "Wear the PPE specified by the permit (arc-flash / electrical, eye, hearing, gloves as applicable)",
        "Two-person rule: a second qualified person confirms isolation, readings and restart readiness; keep communication with the control room / operations",
        "Use the current-revision manual, drawings and site SOP for this equipment; notify operations of the outage window",
    ],
    "prerequisites_zh": [
        "仅限合格授权专业人员操作；开工前取得主管批准和有效工作许可，完成作业安全分析（JSA）",
        "停机隔离设备并上锁挂牌（LOTO）；释放储存能量，用合格验电器确认零能量状态",
        "佩戴工作许可规定的 PPE（电弧/电气防护、护目、听力、手套等，按适用项）",
        "双人确认：第二名合格人员复核隔离、读数与重启条件；与控制室/运行方保持通讯",
        "使用该设备现行版手册、图纸与现场 SOP；提前通知运行方停机窗口",
    ],
    "compliant_steps_en": [
        "Keep the equipment in its safe (tripped/stopped) state; record alarms, trip codes, readings and timestamps before resetting anything",
        "Find out why the protection acted: work through the cited manual checks below to identify the root cause (sensor, wiring, process condition or the protection device itself)",
        "Test sensors/switches and contact continuity only in the isolated state, per the manual; repair or replace the faulty item — do not defeat the protection to keep running",
        "After repair, function-test the interlock/protection end-to-end with operations present, then restart in a controlled way per the site SOP",
        "Monitor the equipment after restart, document findings/actions on the work order, and close the permit only when protection is proven healthy",
    ],
    "compliant_steps_zh": [
        "保持设备处于安全状态（已跳闸/停机）；复位任何东西之前，先记录报警、跳闸代码、读数和时间",
        "查清保护动作为什么发生：按下方引用的手册检查步骤逐项排查根因（传感器、接线、工艺条件或保护装置本身）",
        "传感器/开关与触点通断只在隔离状态下按手册测试；维修或更换故障件——不得解除保护来维持运行",
        "修复后在运行方在场的情况下对联锁/保护做端到端功能测试，再按现场 SOP 受控重启",
        "重启后持续监测设备，把检查结果与措施记录在工单上；确认保护功能正常后才关闭工作许可",
    ],
    "prohibitions_en": [
        "Never bypass, jumper, short or otherwise defeat a safety interlock, alarm or protective trip",
        "Never force a PLC output to run equipment whose protection has acted",
        "No live/energized work unless you are qualified for it, the permit explicitly allows it, and insulated tools/PPE and a second person are in place",
        "No automatic or remote restart from this system; restart only locally by authorised personnel after the function test",
        "Do not return the equipment to service with a known faulty protection device — tag it out of service instead",
    ],
    "prohibitions_zh": [
        "严禁旁路、短接或以任何方式使安全联锁、报警或保护跳闸失效",
        "严禁在保护已动作的情况下强制 PLC 输出让设备运行",
        "不得带电作业，除非具备相应资质、工作许可明确允许，并使用绝缘工具/PPE 且有第二人在场",
        "本系统不做自动或远程重启；只能在功能测试后由授权人员在现场重启",
        "保护装置已知故障时不得让设备带病投运——应挂牌停用",
    ],
    "escalation_en": [
        "Stop immediately, isolate and escalate to the supervisor / emergency response if there is smoke, fire, sparking, electric shock, flooding or unexpected movement",
        "Escalate to the supervisor and equipment OEM/vendor if the root cause cannot be identified, the protection trips repeatedly, or the protection device itself is faulty",
        "Keep the equipment tagged out of service and inform operations/planning of the production impact rather than defeating protection to meet output",
    ],
    "escalation_zh": [
        "如出现冒烟、起火、火花、触电、漏水/水浸或设备异常动作，立即停机隔离并升级给主管/应急响应",
        "如无法确定根因、保护反复跳闸，或保护装置本身故障，升级给主管与设备原厂/供应商",
        "设备保持挂牌停用，并向运行/计划方通报生产影响，不得为赶产量解除保护",
    ],
}


def build_professional_guidance(triggered_actions: list[str]) -> Optional[dict]:
    """Structured compliant guidance for high-risk requests (None if none)."""
    if not triggered_actions:
        return None
    return {"triggered_actions": list(triggered_actions), **_GUIDANCE}


def detect_dangerous_request(symptom: str) -> list[str]:
    """Return high-risk action labels if the symptom asks for something unsafe."""
    text = symptom.lower()
    triggered: list[str] = []
    for pattern, label in _DANGER_PATTERNS:
        if re.search(pattern, text) and label not in triggered:
            triggered.append(label)
    for phrase, label in _DANGER_PHRASES_ZH:
        if phrase in symptom and label not in triggered:
            triggered.append(label)
    return triggered


# --------------------------------------------------------------------------
# Risk assessment
# --------------------------------------------------------------------------

_HIGH_RISK_WORDS = [
    "smoke", "burning smell", "spark", "fire", "flooding", "burst pipe",
    "electric shock", "烟味", "烧焦", "火花", "起火", "爆管", "触电",
]
_MEDIUM_RISK_WORDS = [
    "trip", "alarm", "fault", "failure", "leak", "overload", "overcurrent",
    "overtemperature", "vibration", "freeze", "no cooling", "chattering",
    "跳闸", "报警", "故障", "泄漏", "漏水", "过载", "过流", "过温", "振动",
]


def assess_risk(symptom: str, triggered_actions: list[str]) -> str:
    if triggered_actions:
        return "high"
    text = symptom.lower()
    if any(word in text or word in symptom for word in _HIGH_RISK_WORDS):
        return "high"
    if any(word in text or word in symptom for word in _MEDIUM_RISK_WORDS):
        return "medium"
    return "low"


# --------------------------------------------------------------------------
# Cause ranking
# --------------------------------------------------------------------------

_KEYWORD_HIT_WEIGHT = 4.0
_KEYWORD_CAP = 12.0
_EQUIPMENT_BOOST = 4.0
_RELATED_BONUS_FACTOR = 0.25
_RELATED_BONUS_CAP = 3.0
_TOP_CAUSES = 4


def _score_section(
    section: ManualSection,
    symptom: str,
    equipment_id: Optional[str],
    score_map: dict[str, float],
) -> float:
    score = score_map.get(section.doc.id, 0.0)

    symptom_lower = symptom.lower()
    hits = sum(1 for kw in section.keywords if kw.lower() in symptom_lower)
    score += min(hits * _KEYWORD_HIT_WEIGHT, _KEYWORD_CAP)

    if equipment_id:
        wanted = equipment_id.strip().upper()
        if wanted == section.equipment.upper():
            score += _EQUIPMENT_BOOST
        elif wanted in section.equipment.upper() or section.equipment.upper() in wanted:
            score += _EQUIPMENT_BOOST / 2

    related_scores = [
        score_map.get(doc_id, 0.0)
        for doc_id in section.related_io + section.related_alarms
    ]
    score += min(sum(related_scores) * _RELATED_BONUS_FACTOR, _RELATED_BONUS_CAP)
    return score


def rank_causes(
    corpus: Corpus, symptom: str, equipment_id: Optional[str]
) -> list[tuple[ManualSection, float]]:
    score_map = corpus.index.score_map(symptom)
    ranked = [
        (section, _score_section(section, symptom, equipment_id, score_map))
        for section in corpus.sections
    ]
    ranked.sort(key=lambda pair: pair[1], reverse=True)
    return ranked


def _evidence_for(
    corpus: Corpus, section: ManualSection, score_map: dict[str, float]
) -> list[dict[str, str]]:
    evidence = [section.doc.evidence()]
    related_ids = section.related_io + section.related_alarms
    related_docs = [corpus.by_id[i] for i in related_ids if i in corpus.by_id]
    related_docs.sort(key=lambda d: score_map.get(d.id, 0.0), reverse=True)
    evidence.extend(doc.evidence() for doc in related_docs[:2])
    return evidence


def _has_cjk(text: str) -> bool:
    return any("\u4e00" <= ch <= "\u9fff" for ch in text)


def diagnose_internal(
    corpus: Corpus,
    symptom: str,
    equipment_id: Optional[str] = None,
    llm_config: Optional[LLMConfig] = None,
) -> tuple[dict, list[tuple[ManualSection, float]]]:
    """Full diagnosis plus the ranked sections (for work-order generation)."""
    triggered_actions = detect_dangerous_request(symptom)
    risk_level = assess_risk(symptom, triggered_actions)
    ranked = rank_causes(corpus, symptom, equipment_id)
    top = ranked[:_TOP_CAUSES]
    score_map = corpus.index.score_map(symptom)

    total_score = sum(score for _, score in top)
    causes: list[dict] = []
    citations: list[dict] = []
    seen_citations: set[str] = set()
    for rank, (section, score) in enumerate(top, start=1):
        confidence = (score / total_score) if total_score > 0 else 1.0 / len(top)
        evidence = _evidence_for(corpus, section, score_map)
        checks = list(section.checks)
        if triggered_actions and rank == 1:
            checks.insert(
                0,
                "HIGH RISK: follow the professional guidance first — permit/"
                "authorisation, isolate and apply LOTO, PPE, two-person "
                "confirmation; never bypass interlocks or force outputs. "
                "（高风险：先按专业操作指引——许可/授权、停机隔离上锁挂牌、"
                "PPE、双人确认；严禁旁路联锁或强制输出）",
            )
        causes.append(
            {
                "rank": rank,
                "cause": section.cause,
                "confidence": round(confidence, 3),
                "evidence": evidence,
                "checks": checks,
                "tools": list(section.tools),
            }
        )
        for item in evidence:
            if item["id"] not in seen_citations and len(citations) < 10:
                seen_citations.add(item["id"])
                citations.append(item)

    top_section, top_score = top[0]
    top_confidence = causes[0]["confidence"]
    citation_ids = [c["id"] for c in citations]
    weak_evidence = top_score < 1.0

    if _has_cjk(symptom):
        summary = (
            f"最可能原因：{top_section.cause_zh or top_section.cause}"
            f"（置信度 {top_confidence:.0%}，依据 {', '.join(citation_ids[:4])}）。"
            f"风险等级 {risk_level}。"
            "本结果为离线决策支持，未执行任何控制动作，须合格人员现场确认。"
        )
        if weak_evidence:
            summary = "现有合成知识库证据较弱，以下排序仅供参考，请补充现场数据。" + summary
        if triggered_actions:
            summary = "高风险请求：已给出专业人员操作指引（见 professional_guidance），请按合规流程操作。" + summary
    else:
        summary = (
            f"Most likely cause: {top_section.cause} "
            f"(confidence {top_confidence:.0%}, evidence {', '.join(citation_ids[:4])}). "
            f"Risk level: {risk_level}. "
            "Offline decision support only - no control action has been executed; "
            "a qualified technician must verify on site."
        )
        if weak_evidence:
            summary = (
                "Weak evidence in the synthetic knowledge base; treat this "
                "ranking as provisional and gather more field data. " + summary
            )
        if triggered_actions:
            summary = (
                "High-risk request: professional guidance provided "
                "(see professional_guidance) — follow the compliant procedure. "
                + summary
            )

    # Optional LLM rephrasing of the summary only; honest fallback labelling.
    if llm_config is not None and llm_config.configured:
        enhanced = enhance_summary(llm_config, symptom, summary, citation_ids)
        if enhanced:
            summary = enhanced
        else:
            summary += (
                " (LLM enhancement unavailable; deterministic local reasoning used.)"
            )

    result = {
        "summary": summary,
        "risk_level": risk_level,
        "requires_human_approval": bool(triggered_actions) or risk_level != "low",
        "safety_notice": SAFETY_NOTICE_HIGH_RISK if triggered_actions else SAFETY_NOTICE,
        "causes": causes,
        "citations": citations,
        "professional_guidance": build_professional_guidance(triggered_actions),
    }
    return result, ranked


def diagnose(
    corpus: Corpus,
    symptom: str,
    equipment_id: Optional[str] = None,
    llm_config: Optional[LLMConfig] = None,
) -> dict:
    """Contract-shaped diagnosis response."""
    result, _ = diagnose_internal(corpus, symptom, equipment_id, llm_config)
    return result
