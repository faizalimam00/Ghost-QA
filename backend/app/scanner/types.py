from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class DeviceSpec:
    name: str
    width: int
    height: int
    is_mobile: bool = False


@dataclass
class DetectedIssue:
    fingerprint: str
    title: str
    category: str  # layout | responsive | visual | functional | accessibility | performance
    severity: str  # critical | high | medium | low
    confidence: str  # confirmed | suspected
    detection_source: str  # deterministic | ai | axe-core
    page_url: str
    device_name: str
    viewport_width: int
    viewport_height: int
    selector: str
    explanation: str
    why_it_matters: str
    expected_behavior: str
    observed_behavior: str
    reproduction_steps: list[str] = field(default_factory=list)
    evidence: dict[str, Any] = field(default_factory=dict)
    bounding_box: dict[str, float] | None = None
    suggested_fix: str = ""
    ai_fix_prompt: str = ""
    screenshot_id: str | None = None


@dataclass
class PageObservation:
    url: str
    title: str
    status_code: int | None
    load_time_ms: int
    console_errors: list[dict[str, Any]] = field(default_factory=list)
    page_errors: list[dict[str, Any]] = field(default_factory=list)
    failed_requests: list[dict[str, Any]] = field(default_factory=list)
    internal_links: list[dict[str, Any]] = field(default_factory=list)
    performance: dict[str, Any] = field(default_factory=dict)
    dom_summary: dict[str, Any] = field(default_factory=dict)
