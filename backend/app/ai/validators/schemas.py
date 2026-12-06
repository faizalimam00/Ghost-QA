from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class AIObservationItem(BaseModel):
    title: str = Field(min_length=4, max_length=200)
    category: Literal["layout", "responsive", "visual", "functional", "accessibility", "performance"] = "visual"
    severity: Literal["critical", "high", "medium", "low"] = "medium"
    selector: str = Field(default="", max_length=240)
    explanation: str = Field(min_length=8, max_length=1200)
    why_it_matters: str = Field(default="", max_length=600)
    suggested_fix: str = Field(default="", max_length=1200)


class AIRootCauseCluster(BaseModel):
    cluster_title: str = Field(min_length=3, max_length=160)
    root_cause: str = Field(min_length=5, max_length=600)
    recommended_strategy: str = Field(min_length=5, max_length=600)
    affected_count: int = Field(default=1, ge=1, le=200)


class AIReviewOutput(BaseModel):
    observations: list[AIObservationItem] = Field(default_factory=list, max_length=6)
    executive_summary: str = Field(default="", max_length=1400)
    top_priorities: list[str] = Field(default_factory=list, max_length=5)
    root_cause_clusters: list[AIRootCauseCluster] = Field(default_factory=list, max_length=5)


class AIIssueDeepDiveOutput(BaseModel):
    root_cause_explanation: str = Field(min_length=8, max_length=1400)
    fix_strategy: str = Field(min_length=8, max_length=1400)
    enhanced_prompt: str = Field(min_length=20, max_length=4000)


class JourneyStepPlan(BaseModel):
    step_number: int = Field(ge=1, le=20)
    action: Literal["navigate", "click", "scroll", "hover", "fill_test", "select", "wait", "assert_visible"]
    target_hint: str = Field(default="", max_length=200)
    value: str = Field(default="", max_length=200)
    description: str = Field(min_length=2, max_length=240)


class JourneyPlanOutput(BaseModel):
    steps: list[JourneyStepPlan] = Field(min_length=1, max_length=15)


class AutonomousActionItem(BaseModel):
    action: Literal["click", "hover", "fill_test", "select", "scroll"]
    element_index: int = Field(ge=0, le=50)
    value: str = Field(default="", max_length=120)
    rationale: str = Field(min_length=3, max_length=240)


class AutonomousActionPlan(BaseModel):
    actions: list[AutonomousActionItem] = Field(default_factory=list, max_length=4)


def sanitize_untrusted_web_text(text: str, max_chars: int = 4000) -> str:
    cleaned = text.replace("</untrusted_page_data>", "[/tag]").replace("<untrusted_page_data>", "[tag]")
    return cleaned[:max_chars]
