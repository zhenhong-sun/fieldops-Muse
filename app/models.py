"""Pydantic request/response models. Field names are the frontend contract."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class SearchRequest(BaseModel):
    query: str = Field(min_length=1)
    top_k: int = Field(default=5, ge=1, le=20)


class SearchResult(BaseModel):
    id: str
    source_type: Literal["io", "manual", "alarm"]
    title: str
    section: str
    excerpt: str
    score: float


class SearchResponse(BaseModel):
    results: list[SearchResult]


class DiagnoseRequest(BaseModel):
    symptom: str = Field(min_length=1)
    equipment_id: Optional[str] = None


class Evidence(BaseModel):
    id: str
    source_type: str
    title: str
    section: str
    excerpt: str


class Cause(BaseModel):
    rank: int
    cause: str
    confidence: float
    evidence: list[Evidence]
    checks: list[str]
    tools: list[str]


class ProfessionalGuidance(BaseModel):
    triggered_actions: list[str]
    prerequisites_en: list[str]
    prerequisites_zh: list[str]
    compliant_steps_en: list[str]
    compliant_steps_zh: list[str]
    prohibitions_en: list[str]
    prohibitions_zh: list[str]
    escalation_en: list[str]
    escalation_zh: list[str]


class DiagnoseResponse(BaseModel):
    summary: str
    risk_level: Literal["low", "medium", "high"]
    requires_human_approval: bool
    safety_notice: str
    causes: list[Cause]
    citations: list[Evidence]
    professional_guidance: Optional[ProfessionalGuidance] = None


class WorkOrderRequest(BaseModel):
    symptom: str = Field(min_length=1)
    equipment_id: Optional[str] = None
    language: Literal["en", "zh", "both"] = "both"


class WorkOrder(BaseModel):
    id: str
    title: str
    priority: str
    equipment: str
    markdown_en: str
    markdown_zh: str


class WorkOrderResponse(BaseModel):
    work_order: WorkOrder


class HealthData(BaseModel):
    io_points: int
    manual_sections: int
    alarms: int
    eval_cases: int


class HealthResponse(BaseModel):
    status: str
    mode: Literal["local", "llm"]
    version: str
    data: HealthData


class EvalFailure(BaseModel):
    case_id: str
    symptom: str
    expected: str
    predicted_top3: list[str]


class EvalSummary(BaseModel):
    total_cases: int
    top1_accuracy: float
    top3_accuracy: float
    citation_hit_rate: float
    avg_latency_ms: float
    failures: list[EvalFailure]
