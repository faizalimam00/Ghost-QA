from __future__ import annotations

import json
import re
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import Page

from app.ai.prompts.system_prompts import (
    AUTONOMOUS_EXPLORATION_SYSTEM_PROMPT,
    JOURNEY_PLANNER_SYSTEM_PROMPT,
    PAGE_REVIEW_SYSTEM_PROMPT,
    build_issue_deep_dive_system_prompt,
)
from app.ai.providers.client import AIProviderClient, extract_json_object
from app.ai.validators.schemas import (
    AIIssueDeepDiveOutput,
    AIReviewOutput,
    AutonomousActionPlan,
    JourneyPlanOutput,
    JourneyStepPlan,
    sanitize_untrusted_web_text,
)
from app.scanner.detectors.dom_detectors import make_fingerprint
from app.scanner.types import DetectedIssue, DeviceSpec
from app.security.ssrf import is_same_origin_scope, validate_url_for_ssrf


FORBIDDEN_INTERACTION_WORDS = (
    "checkout", "pay", "payment", "credit card", "purchase", "buy now",
    "delete account", "remove", "destroy", "transfer", "wire",
)


def run_ai_issue_review(
    client: AIProviderClient,
    page_url: str,
    device: DeviceSpec,
    dom_summary: dict[str, Any],
    visible_text: str,
    existing_issues: list[DetectedIssue],
    screenshot_abs_path: str | None = None,
) -> tuple[list[DetectedIssue], dict[str, Any], int]:
    """Optional AI analysis grounded strictly in collected evidence and optional screenshot."""
    system_prompt = PAGE_REVIEW_SYSTEM_PROMPT

    existing_summary = [
        {
            "title": i.title,
            "category": i.category,
            "severity": i.severity,
            "selector": i.selector,
            "device": i.device_name,
        }
        for i in existing_issues[:20]
    ]
    user_prompt = (
        f"Page URL: {page_url}\n"
        f"Device: {device.name} ({device.width}x{device.height})\n"
        f"DOM Summary: {json.dumps(dom_summary)}\n"
        f"Already detected issues: {json.dumps(existing_summary)}\n"
        f"<untrusted_page_data>\n{sanitize_untrusted_web_text(visible_text, 2200)}\n</untrusted_page_data>\n"
        "Synthesize an executive_summary, top_priorities, root_cause_clusters, and up to 3 high-confidence additional UX/visual observations if genuinely warranted."
    )

    res = client.chat_complete(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        image_path=screenshot_abs_path if client.supports_vision else None,
        expect_json=True,
    )

    parsed_dict = extract_json_object(res.content)
    validated = AIReviewOutput.model_validate(parsed_dict)

    page_path = urlparse(page_url).path or "/"
    ai_issues: list[DetectedIssue] = []
    for obs in validated.observations:
        ai_issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint(obs.category, "ai_obs", obs.selector or obs.title[:30], page_path, device.name),
                title=obs.title,
                category=obs.category,
                severity=obs.severity,
                confidence="suspected",
                detection_source="ai",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=obs.selector or "body",
                explanation=obs.explanation,
                why_it_matters=obs.why_it_matters or "Affects visual clarity or usability.",
                expected_behavior="Clear, accessible, and consistent interface presentation.",
                observed_behavior=obs.explanation,
                reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}."],
                evidence={"ai_model": res.model, "vision_used": bool(screenshot_abs_path and client.supports_vision)},
                bounding_box=None,
                suggested_fix=obs.suggested_fix,
            )
        )
    insights = {
        "executive_summary": validated.executive_summary,
        "top_priorities": validated.top_priorities,
        "root_cause_clusters": [c.model_dump() for c in validated.root_cause_clusters],
        "model": res.model,
        "vision_used": bool(screenshot_abs_path and client.supports_vision),
    }
    return ai_issues, insights, res.total_tokens


def analyze_single_issue_with_ai(
    client: AIProviderClient,
    issue_dict: dict[str, Any],
    assistant_target: str = "generic",
    screenshot_abs_path: str | None = None,
) -> tuple[dict[str, Any], int]:
    """Generates a tailored root-cause diagnosis and AI-refined fix prompt for a single issue."""
    system_prompt = build_issue_deep_dive_system_prompt(assistant_target)
    user_prompt = (
        f"Issue Title: {issue_dict.get('title')}\n"
        f"Category/Severity: {issue_dict.get('category')} / {issue_dict.get('severity')}\n"
        f"URL: {issue_dict.get('page_url')}\n"
        f"Viewport: {issue_dict.get('device_name')} ({issue_dict.get('viewport_width')}x{issue_dict.get('viewport_height')})\n"
        f"Selector: {issue_dict.get('selector')}\n"
        f"Expected: {issue_dict.get('expected_behavior')}\n"
        f"Observed: {issue_dict.get('observed_behavior')}\n"
        f"<untrusted_page_data>\n{sanitize_untrusted_web_text(json.dumps(issue_dict.get('evidence', {})), 1800)}\n</untrusted_page_data>"
    )
    res = client.chat_complete(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        image_path=screenshot_abs_path if client.supports_vision else None,
        expect_json=True,
    )
    validated = AIIssueDeepDiveOutput.model_validate(extract_json_object(res.content))
    return {
        "root_cause_explanation": validated.root_cause_explanation,
        "fix_strategy": validated.fix_strategy,
        "enhanced_prompt": validated.enhanced_prompt,
        "model": res.model,
    }, res.total_tokens


def plan_user_journey(
    journey_prompt: str,
    target_url: str,
    client: AIProviderClient | None = None,
) -> tuple[list[dict[str, Any]], int]:
    """Converts plain-English journey goal into a bounded, validated action plan."""
    if client is not None:
        try:
            system_prompt = JOURNEY_PLANNER_SYSTEM_PROMPT
            res = client.chat_complete(
                system_prompt=system_prompt,
                user_prompt=f"Base URL: {target_url}\nUser goal: {journey_prompt[:1200]}",
                expect_json=True,
            )
            parsed = JourneyPlanOutput.model_validate(extract_json_object(res.content))
            return [s.model_dump() for s in parsed.steps], res.total_tokens
        except Exception:
            pass

    # Deterministic fallback planner when no AI provider is configured
    steps: list[JourneyStepPlan] = [
        JourneyStepPlan(step_number=1, action="navigate", target_hint=target_url, description=f"Open {target_url}")
    ]
    clauses = [c.strip() for c in re.split(r",|\bthen\b|\band\b", journey_prompt, flags=re.IGNORECASE) if c.strip()]
    idx = 2
    for clause in clauses[:10]:
        low = clause.lower()
        if any(bad in low for bad in FORBIDDEN_INTERACTION_WORDS):
            continue
        if any(w in low for w in ["open ", "go to ", "navigate ", "visit "]):
            # Extract quoted or path-like word
            m = re.search(r"(/[a-z0-9\-_/]+|\bpricing\b|\bfaq\b|\babout\b|\bcontact\b|\blogin\b|\bdashboard\b|\bfeatures\b)", low)
            hint = m.group(1) if m else clause
            steps.append(JourneyStepPlan(step_number=idx, action="click" if not hint.startswith("/") else "navigate", target_hint=hint, description=clause[:200]))
        elif any(w in low for w in ["switch", "toggle", "click", "select", "filter", "tab", "expand"]):
            quoted = re.findall(r"['\"]([^'\"]+)['\"]", clause)
            hint = quoted[0] if quoted else re.sub(r"^(switch|toggle|click|select|open|expand)\s+", "", low).strip()[:80]
            steps.append(JourneyStepPlan(step_number=idx, action="click", target_hint=hint, description=clause[:200]))
        elif any(w in low for w in ["search", "type", "enter", "fill"]):
            steps.append(JourneyStepPlan(step_number=idx, action="fill_test", target_hint="search", value="GhostQA test", description=clause[:200]))
        elif "scroll" in low:
            steps.append(JourneyStepPlan(step_number=idx, action="scroll", target_hint="down", description=clause[:200]))
        elif any(w in low for w in ["check", "verify", "confirm", "mobile"]):
            steps.append(JourneyStepPlan(step_number=idx, action="assert_visible", target_hint=clause[:80], description=clause[:200]))
        else:
            steps.append(JourneyStepPlan(step_number=idx, action="click", target_hint=clause[:60], description=clause[:200]))
        idx += 1

    return [s.model_dump() for s in steps[:12]], 0


def execute_journey_plan(
    page: Page,
    root_url: str,
    plan: list[dict[str, Any]],
    device: DeviceSpec,
    allow_local: bool = False,
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    parsed_root = urlparse(root_url)
    origin = f"{parsed_root.scheme}://{parsed_root.netloc}"

    for step in plan:
        action = step.get("action")
        hint = (step.get("target_hint") or "").strip()
        desc = step.get("description") or ""
        low_hint = hint.lower()

        if any(bad in low_hint or bad in desc.lower() for bad in FORBIDDEN_INTERACTION_WORDS):
            results.append({
                "step_number": step.get("step_number"),
                "device": device.name,
                "action": action,
                "description": desc,
                "status": "blocked",
                "detail": "Skipped destructive or payment action per safety policy.",
            })
            continue

        try:
            if action == "navigate":
                target = hint if hint.startswith("http") else f"{origin}/{hint.lstrip('/')}" if hint.startswith("/") else root_url
                validate_url_for_ssrf(target, allow_local=allow_local)
                if not is_same_origin_scope(target, root_url):
                    raise ValueError("Navigation outside target origin blocked.")
                resp = page.goto(target, wait_until="domcontentloaded")
                page.wait_for_timeout(500)
                status = resp.status if resp else 200
                results.append({
                    "step_number": step.get("step_number"),
                    "device": device.name,
                    "action": action,
                    "description": desc,
                    "status": "passed" if status < 400 else "failed",
                    "detail": f"Navigated to {page.url} (HTTP {status}).",
                })
            elif action == "click":
                # Locate via text, aria-label, or keyword
                keywords = [w for w in re.findall(r"[a-z0-9]+", low_hint) if w not in {"the", "a", "on", "to", "between", "section", "page", "button"}]
                locator = None
                if hint:
                    cand = page.get_by_role("button", name=re.compile(re.escape(hint), re.I)).first
                    if cand.count() == 0:
                        cand = page.get_by_role("link", name=re.compile(re.escape(hint), re.I)).first
                    if cand.count() == 0 and keywords:
                        pattern = re.compile("|".join(re.escape(k) for k in keywords[:3]), re.I)
                        cand = page.locator("a, button, [role='tab'], summary").filter(has_text=pattern).first
                    if cand.count() > 0:
                        locator = cand
                if not locator:
                    results.append({
                        "step_number": step.get("step_number"),
                        "device": device.name,
                        "action": action,
                        "description": desc,
                        "status": "unverified",
                        "detail": f"Could not find interactive element matching '{hint}'.",
                    })
                    continue
                locator.scroll_into_view_if_needed(timeout=2000)
                locator.click(timeout=3000)
                page.wait_for_timeout(450)
                results.append({
                    "step_number": step.get("step_number"),
                    "device": device.name,
                    "action": action,
                    "description": desc,
                    "status": "passed",
                    "detail": f"Clicked element matching '{hint}'; current URL: {page.url}.",
                })
            elif action == "fill_test":
                inp = page.locator("input[type='search'], input[type='text'], input:not([type='hidden']):not([type='password'])").first
                if inp.count() == 0:
                    results.append({
                        "step_number": step.get("step_number"),
                        "device": device.name,
                        "action": action,
                        "description": desc,
                        "status": "unverified",
                        "detail": "No safe visible text input found.",
                    })
                    continue
                inp.fill(step.get("value") or "GhostQA synthetic query")
                page.wait_for_timeout(300)
                results.append({
                    "step_number": step.get("step_number"),
                    "device": device.name,
                    "action": action,
                    "description": desc,
                    "status": "passed",
                    "detail": "Entered synthetic test text into visible input.",
                })
            elif action == "scroll":
                page.evaluate("window.scrollBy(0, Math.round(window.innerHeight * 0.75))")
                page.wait_for_timeout(300)
                results.append({
                    "step_number": step.get("step_number"),
                    "device": device.name,
                    "action": action,
                    "description": desc,
                    "status": "passed",
                    "detail": "Scrolled viewport safely.",
                })
            elif action == "wait":
                page.wait_for_timeout(600)
                results.append({
                    "step_number": step.get("step_number"),
                    "device": device.name,
                    "action": action,
                    "description": desc,
                    "status": "passed",
                    "detail": "Waited for UI update.",
                })
            elif action == "assert_visible":
                overflow = page.evaluate("Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")
                body_len = page.evaluate("(document.body.innerText || '').trim().length")
                ok = body_len > 20 and overflow <= 2
                results.append({
                    "step_number": step.get("step_number"),
                    "device": device.name,
                    "action": action,
                    "description": desc,
                    "status": "passed" if ok else "failed",
                    "detail": f"Visible text length={body_len}, horizontal overflow={overflow}px at {device.width}x{device.height}.",
                })
            else:
                results.append({
                    "step_number": step.get("step_number"),
                    "device": device.name,
                    "action": action,
                    "description": desc,
                    "status": "unverified",
                    "detail": f"Unsupported action '{action}'.",
                })
        except Exception as exc:
            results.append({
                "step_number": step.get("step_number"),
                "device": device.name,
                "action": action,
                "description": desc,
                "status": "failed",
                "detail": str(exc)[:240],
            })

    return results


def run_ai_autonomous_exploration(
    page: Page,
    client: AIProviderClient,
    page_url: str,
    device: DeviceSpec,
    telemetry: dict[str, list[dict[str, Any]]],
    max_actions: int = 4,
) -> tuple[list[DetectedIssue], int]:
    """
    Observes safe interactive controls on the live page, lets the configured AI
    select bounded non-destructive test actions, executes them safely, and captures
    newly triggered console/API errors or unresponsive UI states.
    """
    if max_actions <= 0:
        return [], 0

    candidates = page.evaluate(
        """() => {
            const out = [];
            const els = document.querySelectorAll(
                'a[href], button:not([disabled]), [role="tab"], [role="button"], input:not([type="hidden"]):not([type="password"]), select'
            );
            let idx = 0;
            for (const el of els) {
                const st = window.getComputedStyle(el);
                const r = el.getBoundingClientRect();
                if (st.display === 'none' || st.visibility === 'hidden' || r.width < 4 || r.height < 4) {
                    idx++;
                    continue;
                }
                const txt = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName).trim();
                const lower = txt.toLowerCase();
                if (/(delete|remove|pay|checkout|purchase|order|logout|sign out|destroy)/.test(lower)) {
                    idx++;
                    continue;
                }
                out.push({
                    index: idx,
                    tag: el.tagName.toLowerCase(),
                    role: el.getAttribute('role') || '',
                    text: txt.slice(0, 60),
                    type: el.getAttribute('type') || '',
                });
                idx++;
                if (out.length >= 25) break;
            }
            return out;
        }"""
    ) or []

    if not candidates:
        return [], 0

    system_prompt = AUTONOMOUS_EXPLORATION_SYSTEM_PROMPT
    user_prompt = (
        f"URL: {page_url} ({device.width}x{device.height})\n"
        f"<untrusted_page_data>\n{sanitize_untrusted_web_text(json.dumps(candidates), 2500)}\n</untrusted_page_data>"
    )

    try:
        res = client.chat_complete(system_prompt=system_prompt, user_prompt=user_prompt, expect_json=True)
        plan = AutonomousActionPlan.model_validate(extract_json_object(res.content))
    except Exception:
        return [], 0

    issues: list[DetectedIssue] = []
    page_path = urlparse(page_url).path or "/"
    all_selector = 'a[href], button:not([disabled]), [role="tab"], [role="button"], input:not([type="hidden"]):not([type="password"]), select'

    for act in plan.actions[:max_actions]:
        if any(bad in act.rationale.lower() for bad in FORBIDDEN_INTERACTION_WORDS):
            continue
        before_err_count = len(telemetry.get("page_errors", [])) + len(telemetry.get("console_errors", []))
        before_req_count = len(telemetry.get("failed_requests", []))
        try:
            loc = page.locator(all_selector).nth(act.element_index)
            if loc.count() == 0:
                continue
            if act.action == "click":
                loc.click(timeout=2500)
            elif act.action == "hover":
                loc.hover(timeout=2000)
            elif act.action == "fill_test":
                loc.fill(act.value or "GhostQA test", timeout=2000)
            elif act.action == "select":
                loc.select_option(index=1, timeout=2000)
            elif act.action == "scroll":
                page.evaluate("window.scrollBy(0, 420)")
            page.wait_for_timeout(400)
        except Exception:
            continue

        after_err_count = len(telemetry.get("page_errors", [])) + len(telemetry.get("console_errors", []))
        after_req_count = len(telemetry.get("failed_requests", []))
        if after_err_count > before_err_count or after_req_count > before_req_count:
            issues.append(
                DetectedIssue(
                    fingerprint=make_fingerprint("functional", "ai_interaction_error", f"{act.action}:{act.element_index}", page_path, device.name),
                    title=f"Interaction triggered runtime or API failure ({act.rationale[:60]})",
                    category="functional",
                    severity="high",
                    confidence="confirmed",
                    detection_source="ai",
                    page_url=page_url,
                    device_name=device.name,
                    viewport_width=device.width,
                    viewport_height=device.height,
                    selector=f"{all_selector} >> nth={act.element_index}",
                    explanation=f"Executing `{act.action}` ({act.rationale}) triggered new console/JS or HTTP >= 400 errors.",
                    why_it_matters="Interactive controls that crash or fail API calls break user workflows.",
                    expected_behavior="Interaction completes without runtime exceptions or failed requests.",
                    observed_behavior="New error events recorded immediately after interaction.",
                    reproduction_steps=[f"Open {page_url}.", f"Perform `{act.action}` ({act.rationale})."],
                    evidence={"action": act.model_dump()},
                    suggested_fix="Inspect the click/change handler and network request triggered by this control.",
                )
            )

    return issues, res.total_tokens
