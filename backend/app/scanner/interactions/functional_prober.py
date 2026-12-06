from __future__ import annotations

from typing import Any
from urllib.parse import urljoin, urlparse

import httpx
from playwright.sync_api import Page

from app.scanner.detectors.dom_detectors import make_fingerprint
from app.scanner.screenshots.capture import normalize_bounding_box
from app.scanner.types import DetectedIssue, DeviceSpec
from app.security.ssrf import is_same_origin_scope, validate_url_for_ssrf


def _safe_probe_url(client: httpx.Client, target: str, page_url: str, allow_local: bool) -> httpx.Response:
    """Fetches a URL while validating every HTTP redirect hop against SSRF and same-origin scope."""
    current = validate_url_for_ssrf(target, allow_local=allow_local)
    for _ in range(4):
        resp = client.head(current)
        if resp.status_code in {403, 405, 501}:
            resp = client.get(current)
        if resp.status_code in {301, 302, 303, 307, 308}:
            loc = resp.headers.get("location", "").strip()
            if not loc:
                return resp
            next_url = urljoin(current, loc)
            validate_url_for_ssrf(next_url, allow_local=allow_local)
            if not is_same_origin_scope(next_url, page_url):
                return resp
            current = next_url
            continue
        return resp
    return resp


def check_broken_links(
    links: list[dict[str, Any]],
    page_url: str,
    device: DeviceSpec,
    allow_local: bool = False,
    budget: int = 12,
) -> list[DetectedIssue]:
    issues: list[DetectedIssue] = []
    checked: set[str] = set()
    page_path = urlparse(page_url).path or "/"

    with httpx.Client(timeout=6.0, follow_redirects=False) as client:
        for link in links:
            target = link.get("url", "")
            if not target or target in checked or not is_same_origin_scope(target, page_url):
                continue
            checked.add(target)
            if len(checked) > budget:
                break
            try:
                resp = _safe_probe_url(client, target, page_url, allow_local=allow_local)
                if resp.status_code >= 400:
                    issues.append(
                        DetectedIssue(
                            fingerprint=make_fingerprint("functional", "broken_link", target, page_path),
                            title=f"Broken internal link returns HTTP {resp.status_code}",
                            category="functional",
                            severity="high" if resp.status_code >= 404 else "medium",
                            confidence="confirmed",
                            detection_source="deterministic",
                            page_url=page_url,
                            device_name=device.name,
                            viewport_width=device.width,
                            viewport_height=device.height,
                            selector=f'a[href*="{urlparse(target).path}"]',
                            explanation=f"Link `{link.get('text') or target}` points to `{target}` which returned HTTP {resp.status_code}.",
                            why_it_matters="Dead internal links trap users on 404 or error pages.",
                            expected_behavior="Internal navigation links should resolve with HTTP 200.",
                            observed_behavior=f"Server returned HTTP {resp.status_code}.",
                            reproduction_steps=[f"Open {page_url}.", f"Click link `{link.get('text') or target}`."],
                            evidence={"target_url": target, "status_code": resp.status_code, "link_text": link.get("text", "")},
                            suggested_fix=f"Update the link target or implement the missing route for `{urlparse(target).path}`.",
                        )
                    )
            except Exception:
                continue
    return issues


def run_safe_interactive_checks(
    page: Page,
    page_url: str,
    device: DeviceSpec,
    image_width: int,
    image_height: int,
    max_interactions: int = 8,
) -> list[DetectedIssue]:
    """Safely probes non-destructive UI controls (dropdowns, tabs, modals, mobile menu toggles)."""
    issues: list[DetectedIssue] = []
    if max_interactions <= 0:
        return issues

    page_path = urlparse(page_url).path or "/"

    candidates = page.evaluate(
        """() => {
            const out = [];
            const els = document.querySelectorAll(
                'button:not([disabled]), [role="tab"], [role="button"], [aria-haspopup], [data-bs-toggle], [data-toggle]'
            );
            for (const el of els) {
                const txt = (el.innerText || el.getAttribute('aria-label') || '').trim();
                const lower = txt.toLowerCase();
                // Safety: never click destructive or payment actions
                if (/(delete|remove|pay|checkout|purchase|order|submit|send|logout|sign out|destroy)/.test(lower)) continue;
                if (el.closest('form') && (el.type === 'submit' || !el.getAttribute('type'))) continue;
                const r = el.getBoundingClientRect();
                const st = window.getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || r.width < 4 || r.height < 4) continue;
                if (r.top < 0 || r.top > window.innerHeight * 2) continue;

                let kind = 'button';
                if (el.getAttribute('role') === 'tab') kind = 'tab';
                else if (el.getAttribute('aria-haspopup') || el.hasAttribute('aria-expanded') || /menu|dropdown|filter|faq|more|toggle/i.test(lower + ' ' + el.className)) kind = 'toggle';
                else if (/modal|open|dialog|preview|demo/i.test(lower + ' ' + el.className)) kind = 'modal_trigger';

                let selector = el.id ? '#' + CSS.escape(el.id) : '';
                if (!selector) {
                    const cls = Array.from(el.classList || []).slice(0, 2).map(c => '.' + CSS.escape(c)).join('');
                    selector = el.tagName.toLowerCase() + cls;
                }
                out.push({
                    selector,
                    text: txt.slice(0, 60),
                    kind,
                    ariaExpanded: el.getAttribute('aria-expanded'),
                    ariaSelected: el.getAttribute('aria-selected'),
                    box: { x: Math.max(0, r.left), y: Math.max(0, r.top), width: r.width, height: r.height },
                    index: Array.from(els).indexOf(el),
                });
            }
            return out.slice(0, 14);
        }"""
    ) or []

    tested = 0
    for cand in candidates:
        if tested >= max_interactions:
            break
        kind = cand.get("kind", "button")
        if kind not in {"toggle", "tab", "modal_trigger"}:
            continue
        tested += 1
        try:
            before = page.evaluate(
                """() => ({
                    htmlLen: document.body.innerHTML.length,
                    textLen: (document.body.innerText || '').length,
                    openDialogs: document.querySelectorAll('dialog[open], [role="dialog"]:not([hidden])').length,
                    url: location.href,
                })"""
            )
            loc = page.locator('button:not([disabled]), [role="tab"], [role="button"], [aria-haspopup], [data-bs-toggle], [data-toggle]').nth(cand["index"])
            loc.click(timeout=2500)
            page.wait_for_timeout(350)

            after = page.evaluate(
                """(idx) => {
                    const els = document.querySelectorAll('button:not([disabled]), [role="tab"], [role="button"], [aria-haspopup], [data-bs-toggle], [data-toggle]');
                    const el = els[idx];
                    return {
                        htmlLen: document.body.innerHTML.length,
                        textLen: (document.body.innerText || '').length,
                        openDialogs: document.querySelectorAll('dialog[open], [role="dialog"]:not([hidden])').length,
                        url: location.href,
                        ariaExpanded: el ? el.getAttribute('aria-expanded') : null,
                        ariaSelected: el ? el.getAttribute('aria-selected') : null,
                    };
                }""",
                cand["index"],
            )

            changed = (
                abs(after["htmlLen"] - before["htmlLen"]) > 10
                or abs(after["textLen"] - before["textLen"]) > 4
                or after["openDialogs"] != before["openDialogs"]
                or after["url"] != before["url"]
                or after["ariaExpanded"] != cand.get("ariaExpanded")
                or after["ariaSelected"] != cand.get("ariaSelected")
            )

            if not changed:
                sel = cand.get("selector", "button")
                issues.append(
                    DetectedIssue(
                        fingerprint=make_fingerprint("functional", "unresponsive_control", f"{sel}:{cand.get('text')}", page_path, device.name),
                        title=f"Interactive {kind.replace('_', ' ')} produces no observable response (`{cand.get('text') or sel}`)",
                        category="functional",
                        severity="high",
                        confidence="suspected",
                        detection_source="deterministic",
                        page_url=page_url,
                        device_name=device.name,
                        viewport_width=device.width,
                        viewport_height=device.height,
                        selector=sel,
                        explanation=f"Clicking `{cand.get('text') or sel}` did not change DOM visibility, ARIA state, open dialogs, or route.",
                        why_it_matters="Dead dropdowns, broken tabs, and unresponsive mobile menu toggles block user flows.",
                        expected_behavior="Activating the control should toggle a menu, switch tab content, or open a dialog.",
                        observed_behavior="No DOM, ARIA state, or URL mutation occurred after click.",
                        reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}.", f"Click `{cand.get('text') or sel}`."],
                        evidence=cand,
                        bounding_box=normalize_bounding_box(cand.get("box"), image_width, image_height),
                        suggested_fix="Check the click event listener, state setter, or CSS visibility rules attached to this trigger.",
                    )
                )

            # If a dialog opened, verify it can be positioned inside viewport and dismissed!
            if after["openDialogs"] > before["openDialogs"]:
                dialog_check = page.evaluate(
                    """() => {
                        const dlg = document.querySelector('dialog[open], [role="dialog"]:not([hidden])');
                        if (!dlg) return null;
                        const r = dlg.getBoundingClientRect();
                        return {
                            offscreen: r.right > window.innerWidth + 2 || r.left < -2 || r.bottom > window.innerHeight + 2 || r.top < -2,
                            box: { x: Math.max(0, r.left), y: Math.max(0, r.top), width: r.width, height: r.height },
                        };
                    }"""
                )
                if dialog_check and dialog_check.get("offscreen"):
                    issues.append(
                        DetectedIssue(
                            fingerprint=make_fingerprint("layout", "dialog_offscreen", "[role='dialog']", page_path, device.name),
                            title="Modal dialog renders outside viewport bounds",
                            category="layout",
                            severity="high",
                            confidence="confirmed",
                            detection_source="deterministic",
                            page_url=page_url,
                            device_name=device.name,
                            viewport_width=device.width,
                            viewport_height=device.height,
                            selector="dialog[open], [role='dialog']",
                            explanation="Opened modal dialog extends beyond the visible viewport.",
                            why_it_matters="Users cannot read or click buttons clipped outside the screen.",
                            expected_behavior="Modal should be centered and constrained to max-width / max-height inside the viewport.",
                            observed_behavior="Dialog bounding box exceeded viewport edges.",
                            reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}.", f"Click `{cand.get('text') or cand.get('selector')}`."],
                            evidence=dialog_check,
                            bounding_box=normalize_bounding_box(dialog_check.get("box"), image_width, image_height),
                            suggested_fix="Add `max-width: calc(100vw - 2rem); max-height: 90dvh; overflow-y: auto;` to the modal container.",
                        )
                    )
                # Try dismissing via Escape or close button
                page.keyboard.press("Escape")
                page.wait_for_timeout(200)
                still_open = page.evaluate("() => document.querySelectorAll('dialog[open], [role=\"dialog\"]:not([hidden])').length")
                if still_open > before["openDialogs"]:
                    close_btn = page.locator('dialog[open] button:has-text("Close"), [role="dialog"] button:has-text("Close"), [role="dialog"] [aria-label*="close" i]').first
                    if close_btn.count() > 0:
                        close_btn.click(timeout=1500)
                        page.wait_for_timeout(200)
                    still_open = page.evaluate("() => document.querySelectorAll('dialog[open], [role=\"dialog\"]:not([hidden])').length")
                    if still_open > before["openDialogs"]:
                        issues.append(
                            DetectedIssue(
                                fingerprint=make_fingerprint("functional", "modal_not_dismissible", "[role='dialog']", page_path, device.name),
                                title="Modal dialog cannot be dismissed via Escape or Close button",
                                category="functional",
                                severity="high",
                                confidence="confirmed",
                                detection_source="deterministic",
                                page_url=page_url,
                                device_name=device.name,
                                viewport_width=device.width,
                                viewport_height=device.height,
                                selector="dialog[open], [role='dialog']",
                                explanation="After opening the dialog, neither Escape nor a Close button dismissed it.",
                                why_it_matters="Non-dismissible modals trap users and force a full page reload.",
                                expected_behavior="Pressing Escape or clicking Close should dismiss the modal.",
                                observed_behavior="Dialog remained open after Escape and close attempt.",
                                reproduction_steps=[f"Trigger `{cand.get('text')}` on {page_url}.", "Press Escape."],
                                evidence={"trigger": cand.get("selector")},
                                suggested_fix="Bind Escape keydown and a visible Close button to close the dialog state.",
                            )
                        )
        except Exception:
            continue

    return issues
