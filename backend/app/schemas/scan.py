from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

from app.schemas.common import ViewportConfig


class ScanCreateRequest(BaseModel):
    target_url: str = Field(min_length=3, max_length=1024)
    project_id: str | None = None
    project_name: str | None = Field(default=None, max_length=160)
    mode: Literal["quick", "deep", "journey"] = "quick"
    authorized_confirmed: bool = True
    authenticated_mode: bool = False
    journey_prompt: str = Field(default="", max_length=2000)
    baseline_scan_id: str | None = None
    max_pages: int = Field(default=8, ge=1, le=25)
    max_duration_seconds: int = Field(default=180, ge=30, le=600)
    navigation_timeout_ms: int = Field(default=15000, ge=3000, le=45000)
    max_interactions: int = Field(default=12, ge=0, le=40)
    crawl_depth: int = Field(default=2, ge=0, le=4)
    excluded_paths: list[str] = Field(default_factory=list, max_length=30)
    devices: list[ViewportConfig] = Field(default_factory=list, max_length=8)
    enable_ai_analysis: bool = True


class IssueStatusUpdateRequest(BaseModel):
    status: Literal["open", "fixed", "false_positive", "accepted_risk", "ignored"]


AssistantTarget = Literal["generic", "cline", "cursor", "claude_code", "codex", "lovable", "bolt", "windsurf"]


class ConsolidatedPromptRequest(BaseModel):
    issue_ids: list[str] = Field(default_factory=list, max_length=100)
    assistant_target: AssistantTarget = "generic"


class AIIssueAnalyzeRequest(BaseModel):
    assistant_target: AssistantTarget = "generic"
