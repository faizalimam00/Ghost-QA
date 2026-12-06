from __future__ import annotations

from typing import Any


def calculate_quality_score(issues: list[dict[str, Any]]) -> tuple[float, dict[str, Any]]:
    """
    Transparent, deterministic scoring model:
    Starts at 100 and deducts capped penalties by severity & confidence.
    Confirmed issues apply full weight; suspected issues apply 50% weight.
    """
    weights = {
        "critical": 18.0,
        "high": 10.0,
        "medium": 4.0,
        "low": 1.5,
    }
    caps = {
        "critical": 54.0,
        "high": 30.0,
        "medium": 20.0,
        "low": 9.0,
    }
    penalties = {"critical": 0.0, "high": 0.0, "medium": 0.0, "low": 0.0}
    counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    by_category: dict[str, int] = {}

    for issue in issues:
        status = issue.get("status", "open")
        if status in {"false_positive", "ignored", "fixed"}:
            continue
        sev = issue.get("severity", "medium")
        if sev not in weights:
            sev = "medium"
        conf_mult = 1.0 if issue.get("confidence", "confirmed") == "confirmed" else 0.5
        counts[sev] += 1
        penalties[sev] = min(caps[sev], penalties[sev] + weights[sev] * conf_mult)
        cat = issue.get("category", "layout")
        by_category[cat] = by_category.get(cat, 0) + 1

    total_deduction = sum(penalties.values())
    score = round(max(0.0, min(100.0, 100.0 - total_deduction)), 1)

    breakdown = {
        "starting_score": 100.0,
        "final_score": score,
        "total_deduction": round(total_deduction, 1),
        "severity_counts": counts,
        "severity_penalties": {k: round(v, 1) for k, v in penalties.items()},
        "category_counts": by_category,
        "methodology": (
            "Starts at 100. Confirmed deductions: Critical -18 (cap 54), High -10 (cap 30), "
            "Medium -4 (cap 20), Low -1.5 (cap 9). Suspected issues carry 50% weight. "
            "Automated scans inspect reachable states only and cannot guarantee a bug-free website."
        ),
    }
    return score, breakdown


def build_limitations(
    mode: str,
    pages_discovered: int,
    pages_tested: int,
    authenticated_mode: bool,
    auth_status_note: str | None,
    ai_used: bool,
) -> list[str]:
    notes = [
        f"Automated Chromium browser testing covered {pages_tested} of {pages_discovered} discovered internal URL(s) in '{mode}' mode.",
        "Performance numbers are synthetic lab measurements from a single browser environment, not real-user field telemetry.",
        "Automated WCAG checks (axe-core) detect programmatic barriers only and do not establish full legal accessibility compliance.",
    ]
    if not authenticated_mode:
        notes.append("Unauthenticated scan: pages behind login walls or gated sessions were not inspected.")
    elif auth_status_note:
        notes.append(f"Authentication status: {auth_status_note}")
    if not ai_used:
        notes.append("No external AI model ran during this scan; all findings come from deterministic browser & DOM detectors.")
    return notes
