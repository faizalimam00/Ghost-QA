from __future__ import annotations

from app.ai.prompts.fix_prompt_builder import build_consolidated_fix_prompt, build_issue_fix_prompt
from app.reports.scoring import calculate_quality_score


def test_scoring_deduction_and_status_filtering():
    issues = [
        {"severity": "critical", "confidence": "confirmed", "category": "functional", "status": "open"},
        {"severity": "high", "confidence": "suspected", "category": "layout", "status": "open"},
        {"severity": "medium", "confidence": "confirmed", "category": "visual", "status": "false_positive"},
    ]
    score, breakdown = calculate_quality_score(issues)
    # 100 - 18 (critical confirmed) - 5 (high suspected) = 77.0; false_positive ignored
    assert score == 77.0
    assert breakdown["severity_counts"]["medium"] == 0


def test_fix_prompts_do_not_invent_repo_paths():
    issue = {
        "title": "Mobile navigation overflows viewport by 84px",
        "severity": "high",
        "category": "responsive",
        "confidence": "confirmed",
        "page_url": "https://example.com/pricing",
        "device_name": "mobile",
        "viewport_width": 390,
        "viewport_height": 844,
        "selector": "nav.main-nav",
        "observed_behavior": "The navigation container exceeds viewport by 84px.",
        "expected_behavior": "Navigation fits within 390px.",
        "suggested_fix": "Use flex-wrap or mobile drawer.",
        "evidence": {"html": "<nav class='main-nav'>...</nav>"},
    }
    prompt = build_issue_fix_prompt(issue, assistant_target="cline")
    assert "390x844px" in prompt
    assert "nav.main-nav" in prompt
    assert "do not assume unverified file paths" in prompt

    consolidated = build_consolidated_fix_prompt(
        {"target_url": "https://example.com", "quality_score": 72},
        [issue],
        assistant_target="cursor",
    )
    assert "Fix My Website" in consolidated
    assert "Mobile navigation overflows" in consolidated
