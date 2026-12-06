from __future__ import annotations

from typing import Iterable
from urllib.parse import urlparse


ASSISTANT_INTROS = {
    "generic": "You are fixing a verified UI/functional bug detected by GhostQA on the live rendered site.",
    "cline": "Cline task: Inspect the relevant component/styles in this workspace and resolve the verified browser QA issue below.",
    "cursor": "Cursor prompt: Locate the component matching the selector and DOM evidence below, fix the bug, and verify at the listed viewport.",
    "claude_code": "Claude Code task: Diagnose and fix the live browser issue documented below without breaking desktop or mobile layouts.",
    "codex": "Codex task: Resolve the following verified browser issue using the DOM selector, observed evidence, and expected behavior.",
    "lovable": "Fix this issue in the app while preserving existing design and layout on other screen sizes:",
    "bolt": "Please fix the following live UI issue detected on the deployed preview:",
    "windsurf": "Cascade task: Fix the following browser QA issue based on the rendered DOM evidence:",
}


def build_issue_fix_prompt(issue: dict, assistant_target: str = "generic") -> str:
    parsed = urlparse(issue.get("page_url", ""))
    path = parsed.path or "/"
    vw = issue.get("viewport_width", 1440)
    vh = issue.get("viewport_height", 900)
    device = issue.get("device_name", "desktop")
    selector = issue.get("selector") or "See observed evidence"
    evidence = issue.get("evidence") or {}
    html_snippet = evidence.get("html") or ""

    intro = ASSISTANT_INTROS.get(assistant_target, ASSISTANT_INTROS["generic"])
    lines = [
        intro,
        "",
        f"Issue: {issue.get('title')}",
        f"Severity: {str(issue.get('severity', 'medium')).upper()} | Category: {issue.get('category', 'layout')} | Confidence: {issue.get('confidence', 'confirmed')}",
        f"Page route: {path} ({issue.get('page_url', '')})",
        f"Viewport tested: {device} ({vw}x{vh}px)",
        f"Target DOM selector: `{selector}`",
        "",
        "Observed behavior:",
        issue.get("observed_behavior") or issue.get("explanation") or "",
        "",
        "Expected behavior:",
        issue.get("expected_behavior") or "The element should render and function cleanly without layout or runtime errors.",
    ]

    if html_snippet:
        lines.extend(["", "Rendered DOM snippet:", "```html", str(html_snippet)[:400], "```"])

    if issue.get("suggested_fix"):
        lines.extend(["", "Recommended direction:", issue["suggested_fix"]])

    lines.extend(
        [
            "",
            "Instructions:",
            "1. Locate the component, route, or stylesheet responsible for the rendered selector above (do not assume unverified file paths).",
            "2. Fix the root cause cleanly without introducing regressions on desktop or mobile breakpoints.",
            f"3. Verify the fix at {vw}x{vh}px and desktop 1440x900px.",
        ]
    )
    return "\n".join(lines)


def build_consolidated_fix_prompt(
    scan: dict,
    issues: Iterable[dict],
    assistant_target: str = "generic",
) -> str:
    sev_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    sorted_issues = sorted(issues, key=lambda i: sev_order.get(i.get("severity", "medium"), 4))
    intro = ASSISTANT_INTROS.get(assistant_target, ASSISTANT_INTROS["generic"])

    header = [
        intro,
        "",
        f"# Fix My Website — Consolidated QA Prompt",
        f"Target URL: {scan.get('target_url', '')}",
        f"Quality Score: {scan.get('quality_score', 'N/A')}/100 | Issues Selected: {len(sorted_issues)}",
        "",
        "Note: GhostQA inspected the live rendered DOM and screenshots without repository access. Use the route, viewport, selector, and rendered markup below to locate the matching source files.",
        "",
        "## Prioritized Issues to Fix",
    ]

    body = []
    for idx, issue in enumerate(sorted_issues, start=1):
        parsed = urlparse(issue.get("page_url", ""))
        path = parsed.path or "/"
        body.append(f"### {idx}. [{str(issue.get('severity', 'medium')).upper()}] {issue.get('title')}")
        body.append(f"- Route: `{path}` | Viewport: `{issue.get('device_name')}` ({issue.get('viewport_width')}x{issue.get('viewport_height')})")
        body.append(f"- Selector: `{issue.get('selector') or 'N/A'}`")
        body.append(f"- Observed: {issue.get('observed_behavior') or issue.get('explanation')}")
        body.append(f"- Expected: {issue.get('expected_behavior')}")
        if issue.get("suggested_fix"):
            body.append(f"- Suggested fix: {issue.get('suggested_fix')}")
        body.append("")

    footer = [
        "## Verification Checklist",
        "- Re-test each affected route across mobile (390x844) and desktop (1440x900).",
        "- Confirm zero uncaught console errors, zero horizontal overflow, and intact interactive states.",
        "- Re-run a GhostQA rescan to verify the score improvement and resolved issues.",
    ]

    return "\n".join(header + body + footer)
