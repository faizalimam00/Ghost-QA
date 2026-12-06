from __future__ import annotations

from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import Page

from app.scanner.detectors.dom_detectors import make_fingerprint
from app.scanner.screenshots.capture import normalize_bounding_box
from app.scanner.types import DetectedIssue, DeviceSpec

AXE_PATH = Path(__file__).resolve().parent / "axe.min.js"

IMPACT_TO_SEVERITY = {
    "critical": "high",
    "serious": "high",
    "moderate": "medium",
    "minor": "low",
}


def run_axe_accessibility_audit(
    page: Page,
    page_url: str,
    device: DeviceSpec,
    image_width: int,
    image_height: int,
) -> tuple[list[DetectedIssue], dict[str, Any]]:
    if not AXE_PATH.exists():
        return [], {"available": False, "reason": "axe.min.js missing"}

    axe_source = AXE_PATH.read_text(encoding="utf-8")
    page.add_script_tag(content=axe_source)
    results = page.evaluate(
        """async () => {
            if (!window.axe) return null;
            const res = await window.axe.run(document, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'best-practice'] },
            });
            const violations = res.violations.map(v => ({
                id: v.id,
                impact: v.impact || 'moderate',
                help: v.help,
                description: v.description,
                helpUrl: v.helpUrl,
                nodes: v.nodes.slice(0, 3).map(n => {
                    const sel = (n.target && n.target[0]) ? String(n.target[0]) : '';
                    let box = null;
                    try {
                        const el = sel ? document.querySelector(sel) : null;
                        if (el) {
                            const r = el.getBoundingClientRect();
                            if (r.width > 0 && r.height > 0) {
                                box = { x: Math.max(0, r.left), y: Math.max(0, r.top), width: r.width, height: r.height };
                            }
                        }
                    } catch (_) {}
                    return {
                        selector: sel,
                        html: (n.html || '').slice(0, 220),
                        failureSummary: (n.failureSummary || '').slice(0, 300),
                        box,
                    };
                }),
            }));
            return {
                available: true,
                violationCount: res.violations.length,
                passCount: res.passes.length,
                violations,
            };
        }"""
    )

    if not results:
        return [], {"available": False}

    issues: list[DetectedIssue] = []
    page_path = urlparse(page_url).path or "/"

    for v in results.get("violations", [])[:15]:
        rule_id = v.get("id", "axe-rule")
        # Avoid duplicating rules already caught cleanly by our dedicated contrast/label detectors if identical
        first_node = (v.get("nodes") or [{}])[0]
        sel = first_node.get("selector", "html")
        severity = IMPACT_TO_SEVERITY.get(v.get("impact", "moderate"), "medium")

        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("accessibility", f"axe:{rule_id}", sel, page_path),
                title=f"Accessibility: {v.get('help', rule_id)}",
                category="accessibility",
                severity=severity,
                confidence="confirmed",
                detection_source="axe-core",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=v.get("description", ""),
                why_it_matters="Automated WCAG checks catch barriers that prevent keyboard and screen-reader users from navigating your site.",
                expected_behavior=v.get("help", "Element should satisfy WCAG 2.1 AA guidelines."),
                observed_behavior=first_node.get("failureSummary") or v.get("help", ""),
                reproduction_steps=[f"Open {page_url}.", f"Inspect `{sel}` for rule `{rule_id}`."],
                evidence={"axe_rule": rule_id, "impact": v.get("impact"), "help_url": v.get("helpUrl"), "nodes": v.get("nodes", [])},
                bounding_box=normalize_bounding_box(first_node.get("box"), image_width, image_height),
                suggested_fix=f"Follow WCAG remediation for `{rule_id}`: {v.get('help', '')} ({v.get('helpUrl', '')}).",
            )
        )

    return issues, {
        "available": True,
        "violation_count": results.get("violationCount", 0),
        "pass_count": results.get("passCount", 0),
    }
