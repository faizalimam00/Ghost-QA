from __future__ import annotations

from typing import Any
from urllib.parse import urlparse

from app.scanner.screenshots.capture import compute_screenshot_diff


def compare_scans(
    baseline_scan: dict[str, Any],
    current_scan: dict[str, Any],
    baseline_issues: list[dict[str, Any]],
    current_issues: list[dict[str, Any]],
    baseline_screenshots: list[dict[str, Any]],
    current_screenshots: list[dict[str, Any]],
    baseline_pages: list[dict[str, Any]],
    current_pages: list[dict[str, Any]],
    ignored_regions: list[dict[str, float]] | None = None,
) -> dict[str, Any]:
    base_map = {i["fingerprint"]: i for i in baseline_issues}
    curr_map = {i["fingerprint"]: i for i in current_issues}

    resolved = [base_map[fp] for fp in base_map if fp not in curr_map]
    introduced = [curr_map[fp] for fp in curr_map if fp not in base_map]
    persistent = [curr_map[fp] for fp in curr_map if fp in base_map]

    base_score = float(baseline_scan.get("quality_score") or 0.0)
    curr_score = float(current_scan.get("quality_score") or 0.0)

    base_console = sum(len(p.get("console_errors", [])) + len(p.get("page_errors", [])) for p in baseline_pages)
    curr_console = sum(len(p.get("console_errors", [])) + len(p.get("page_errors", [])) for p in current_pages)

    # Match screenshots by (page path, device_name)
    base_page_lookup = {p["id"]: urlparse(p["url"]).path or "/" for p in baseline_pages}
    curr_page_lookup = {p["id"]: urlparse(p["url"]).path or "/" for p in current_pages}

    base_shot_idx = {
        (base_page_lookup.get(s["page_id"], "/"), s["device_name"]): s
        for s in baseline_screenshots
    }
    screenshot_diffs: list[dict[str, Any]] = []
    for cs in current_screenshots:
        key = (curr_page_lookup.get(cs["page_id"], "/"), cs["device_name"])
        bs = base_shot_idx.get(key)
        if not bs:
            continue
        diff_info = compute_screenshot_diff(
            bs["file_path"],
            cs["file_path"],
            ignored_regions=ignored_regions,
        )
        screenshot_diffs.append(
            {
                "page_path": key[0],
                "device_name": key[1],
                "baseline_screenshot_id": bs["id"],
                "current_screenshot_id": cs["id"],
                "baseline_url": f"/api/v1/screenshots/{bs['id']}",
                "current_url": f"/api/v1/screenshots/{cs['id']}",
                **diff_info,
            }
        )

    device_regressions: dict[str, int] = {}
    for iss in introduced:
        dev = iss.get("device_name", "desktop")
        device_regressions[dev] = device_regressions.get(dev, 0) + 1

    return {
        "baseline_scan_id": baseline_scan["id"],
        "current_scan_id": current_scan["id"],
        "score_delta": round(curr_score - base_score, 1),
        "baseline_score": base_score,
        "current_score": curr_score,
        "console_error_delta": curr_console - base_console,
        "resolved_count": len(resolved),
        "persistent_count": len(persistent),
        "introduced_count": len(introduced),
        "resolved_issues": resolved,
        "persistent_issues": persistent,
        "introduced_issues": introduced,
        "device_regressions": device_regressions,
        "screenshot_diffs": screenshot_diffs,
    }
