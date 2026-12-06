from __future__ import annotations

from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import Page

from app.scanner.detectors.dom_detectors import make_fingerprint
from app.scanner.types import DetectedIssue, DeviceSpec

PERF_COLLECT_SCRIPT = r"""
() => {
  const nav = performance.getEntriesByType('navigation')[0];
  const paints = performance.getEntriesByType('paint') || [];
  const fcpEntry = paints.find(p => p.name === 'first-contentful-paint');
  const resources = performance.getEntriesByType('resource') || [];

  let totalTransferBytes = 0;
  const slowRequests = [];
  const largeImages = [];

  for (const r of resources) {
    const bytes = r.transferSize || r.encodedBodySize || 0;
    totalTransferBytes += bytes;
    if (r.duration > 800) {
      slowRequests.push({
        name: r.name.slice(0, 180),
        durationMs: Math.round(r.duration),
        initiatorType: r.initiatorType,
        bytes,
      });
    }
    if (r.initiatorType === 'img' && bytes > 350 * 1024) {
      largeImages.push({
        name: r.name.slice(0, 180),
        kb: Math.round(bytes / 1024),
      });
    }
  }

  let lcpMs = null;
  try {
    const lcpEntries = performance.getEntriesByType('largest-contentful-paint');
    if (lcpEntries && lcpEntries.length) {
      lcpMs = Math.round(lcpEntries[lcpEntries.length - 1].startTime);
    }
  } catch (_) {}

  let cls = 0;
  try {
    const shifts = performance.getEntriesByType('layout-shift') || [];
    for (const s of shifts) {
      if (!s.hadRecentInput) cls += s.value;
    }
  } catch (_) {}

  const longTasks = Array.isArray(window.__ghostqaLongTasks) ? window.__ghostqaLongTasks.slice(0, 8) : [];

  return {
    measurementType: 'synthetic_lab',
    ttfbMs: nav ? Math.round(Math.max(0, nav.responseStart - nav.requestStart)) : null,
    domContentLoadedMs: nav ? Math.round(Math.max(0, nav.domContentLoadedEventEnd - nav.startTime)) : null,
    loadEventMs: nav ? Math.round(Math.max(0, nav.loadEventEnd - nav.startTime)) : null,
    fcpMs: fcpEntry ? Math.round(fcpEntry.startTime) : null,
    lcpMs,
    cls: Math.round(cls * 1000) / 1000,
    longTasksCount: longTasks.length,
    longTasks,
    totalRequests: resources.length,
    totalTransferKb: Math.round(totalTransferBytes / 1024),
    slowRequests: slowRequests.slice(0, 5),
    largeImages: largeImages.slice(0, 5),
  };
}
"""


def collect_performance_metrics(
    page: Page,
    page_url: str,
    device: DeviceSpec,
) -> tuple[dict[str, Any], list[DetectedIssue]]:
    metrics = page.evaluate(PERF_COLLECT_SCRIPT) or {"measurementType": "synthetic_lab"}
    issues: list[DetectedIssue] = []
    page_path = urlparse(page_url).path or "/"

    cls = float(metrics.get("cls") or 0.0)
    if cls > 0.15:
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("performance", "high_cls", "layout-shift", page_path, device.name),
                title=f"High Cumulative Layout Shift detected (CLS {cls})",
                category="performance",
                severity="high" if cls > 0.25 else "medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="body",
                explanation=f"Synthetic lab measurement recorded a Cumulative Layout Shift of {cls} during page load.",
                why_it_matters="Unexpected layout jumps cause users to click the wrong element while content loads.",
                expected_behavior="CLS should remain <= 0.10.",
                observed_behavior=f"Measured lab CLS = {cls}.",
                reproduction_steps=[f"Load {page_url} on a fresh session at {device.width}x{device.height}."],
                evidence=metrics,
                suggested_fix="Reserve explicit width/height or aspect-ratio on images, embeds, and async banners.",
            )
        )

    for img in metrics.get("largeImages", [])[:3]:
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("performance", "large_image", img["name"][-60:], page_path),
                title=f"Oversized image payload ({img['kb']} KB)",
                category="performance",
                severity="medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="img",
                explanation=f"Image `{img['name']}` transferred {img['kb']} KB.",
                why_it_matters="Unoptimized images delay Largest Contentful Paint on mobile connections.",
                expected_behavior="Images should typically be compressed below 250 KB in WebP/AVIF.",
                observed_behavior=f"Transferred {img['kb']} KB.",
                reproduction_steps=[f"Load {page_url} and inspect network image sizes."],
                evidence=img,
                suggested_fix="Compress the asset, serve WebP/AVIF, and add responsive `srcset` sizes.",
            )
        )

    load_ms = metrics.get("loadEventMs")
    if load_ms and load_ms > 4500:
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("performance", "slow_page_load", "document", page_path, device.name),
                title=f"Slow lab page load ({load_ms} ms)",
                category="performance",
                severity="medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="document",
                explanation=f"Synthetic lab load event completed in {load_ms} ms.",
                why_it_matters="Pages taking over 4 seconds increase bounce rates.",
                expected_behavior="Initial page load should ideally complete under 3000 ms.",
                observed_behavior=f"Load event timing was {load_ms} ms (TTFB: {metrics.get('ttfbMs')} ms).",
                reproduction_steps=[f"Open {page_url} with cache disabled."],
                evidence=metrics,
                suggested_fix="Defer non-critical scripts, compress assets, and optimize slow backend requests.",
            )
        )

    long_tasks = metrics.get("longTasks") or []
    severe_tasks = [t for t in long_tasks if (t.get("durationMs") or 0) > 150]
    if severe_tasks:
        worst_ms = max(int(t.get("durationMs") or 0) for t in severe_tasks)
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("performance", "long_task", "main-thread", page_path, device.name),
                title=f"Long main-thread browser task ({worst_ms} ms)",
                category="performance",
                severity="medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="window",
                explanation=f"Detected {len(severe_tasks)} main-thread blocking task(s) exceeding 150 ms (max {worst_ms} ms).",
                why_it_matters="Main-thread blocking delays user interactions (clicks, typing, scrolling) and hurts INP.",
                expected_behavior="Long tasks should stay under 50 ms where possible.",
                observed_behavior=f"Synthetic lab observer captured {len(long_tasks)} long task(s), worst {worst_ms} ms.",
                reproduction_steps=[f"Open {page_url} and inspect Performance main-thread timeline."],
                evidence={"longTasks": long_tasks},
                suggested_fix="Code-split heavy bundles, defer non-critical hydration, or break up synchronous work.",
            )
        )

    return metrics, issues
