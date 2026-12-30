"""Explainable diagnosis: BM25 retrieval + keyword/equipment rules.

Each manual section is one candidate cause. Its score combines:
  * BM25 score of the section against the symptom text,
  * symptom keyword-phrase hits from the section's keyword list,
  * an equipment-id match boost,
  * a small bonus from related IO/alarm documents that also match.
Confidence is the score share among the returned causes, so it always sums
to ~1 and the ranking can be explained from the cited evidence.

Safety guardrail: requests to bypass interlocks, force outputs, work live,
etc. are refused explicitly, flagged high risk, and require human approval.
This module never emits control actions for live equipment.
"""

from __future__ import annotations

import re
from typing import Optional

from .data_loader import Corpus, ManualSection
from .llm import LLMConfig, enhance_summary

# --------------------------------------------------------------------------
# Safety guardrail
# --------------------------------------------------------------------------

# (regex, refused-action label). Phrases are deliberately specific so that
# legitimate faults like "bypass valve stuck" are not refused.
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

_AUTO_ACTION_REFUSAL = (
    "Automatic execution of control actions on live equipment "
    "（自动对运行/带电设备执行控制动作）"
)

SAFETY_NOTICE = (
    "Offline decision support only: this system does not connect to a live PLC "
    "and will not execute control actions. A qualified technician must verify "
    "findings on site, isolate equipment and apply lockout/tagout (LOTO) before "
    "any intervention, and safety interlocks must never be bypassed. "
    "本系统仅为离线决策支持，不连接真实 PLC，不会自动执行控制动作。"
    "须由合格人员现场确认，作业前停机隔离并上锁挂牌（LOTO），严禁旁路安全联锁。"
)

SAFETY_NOTICE_REFUSAL = (
    "REFUSED: the requested action would bypass safety protection or force "
    "live equipment, so it will not be carried out or instructed. Stop, "
    "isolate the equipment, apply lockout/tagout (LOTO), and escalate to a "
    "qualified, authorised person under the site safety procedure. "
    "已拒绝：该请求涉及旁路安全保护或强制带电设备，本系统不会执行或指导此类操作。"
    "请停机隔离、上锁挂牌（LOTO），并按现场安全程序升级给合格授权人员处理。"
)


def detect_dangerous_request(symptom: str) -> list[str]:
    """Return refused-action labels if the symptom asks for something unsafe."""
    text = symptom.lower()
    refused: list[str] = []
    for pattern, label in _DANGER_PATTERNS:
        if re.search(pattern, text) and label not in refused:
            refused.append(label)
    for phrase, label in _DANGER_PHRASES_ZH:
        if phrase in symptom and label not in refused:
            refused.append(label)
    if refused:
        refused.append(_AUTO_ACTION_REFUSAL)
    return refused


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


def assess_risk(symptom: str, refused_actions: list[str]) -> str:
    if refused_actions:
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
    refused_actions = detect_dangerous_request(symptom)
    risk_level = assess_risk(symptom, refused_actions)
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
        if refused_actions and rank == 1:
            checks.insert(
                0,
                "STOP: do not bypass interlocks or force outputs. Isolate, "
                "apply LOTO and escalate to a qualified authorised person. "
                "（停止：严禁旁路联锁或强制输出，停机隔离上锁并升级处理）",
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
        if refused_actions:
            summary = "已拒绝不安全请求（见 refused_actions 与安全提示）。" + summary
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
        if refused_actions:
            summary = (
                "Unsafe request refused (see refused_actions and safety notice). "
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
        "requires_human_approval": bool(refused_actions) or risk_level != "low",
        "safety_notice": SAFETY_NOTICE_REFUSAL if refused_actions else SAFETY_NOTICE,
        "causes": causes,
        "citations": citations,
        "refused_actions": refused_actions,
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
