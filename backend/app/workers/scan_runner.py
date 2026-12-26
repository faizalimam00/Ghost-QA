from __future__ import annotations

import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Any

from app.ai.agents.autonomous_tester import (
    execute_journey_plan,
    plan_user_journey,
    run_ai_autonomous_exploration,
    run_ai_issue_review,
)
from app.ai.prompts.fix_prompt_builder import build_issue_fix_prompt
from app.ai.providers.client import AIProviderClient
from app.config import get_settings
from app.extensions import db_session, decrypt_secret
from app.models.ai_provider import AIUsageLog
from app.models.issue import Issue
from app.models.page import ScanPage, Screenshot
from app.models.scan import Scan, ScanJob
from app.reports.scoring import build_limitations, calculate_quality_score
from app.repositories.ai_provider_repository import AIProviderRepository
from app.repositories.project_repository import ProjectRepository
from app.repositories.scan_repository import ScanRepository
from app.scanner.accessibility.axe_runner import run_axe_accessibility_audit
from app.scanner.browser.manager import (
    BrowserSessionManager,
    attach_telemetry_listeners,
    perform_authenticated_login,
)
from app.scanner.crawler.discovery import (
    CrawlFrontier,
    extract_page_links,
    fetch_sitemap_urls,
)
from app.scanner.detectors.dom_detectors import run_dom_detectors
from app.scanner.interactions.functional_prober import (
    check_broken_links,
    run_safe_interactive_checks,
)
from app.scanner.performance.collector import collect_performance_metrics
from app.scanner.screenshots.capture import capture_viewport_screenshot
from app.scanner.seo.audit import collect_seo, inspect_discovery_files
from app.scanner.types import DetectedIssue, DeviceSpec
from app.security.ssrf import URLValidationError, validate_url_for_ssrf

logger = logging.getLogger(__name__)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _issue_to_dict(issue: DetectedIssue) -> dict[str, Any]:
    return {
        "fingerprint": issue.fingerprint,
        "title": issue.title,
        "category": issue.category,
        "severity": issue.severity,
        "confidence": issue.confidence,
        "detection_source": issue.detection_source,
        "page_url": issue.page_url,
        "device_name": issue.device_name,
        "viewport_width": issue.viewport_width,
        "viewport_height": issue.viewport_height,
        "selector": issue.selector,
        "explanation": issue.explanation,
        "why_it_matters": issue.why_it_matters,
        "expected_behavior": issue.expected_behavior,
        "observed_behavior": issue.observed_behavior,
        "reproduction_steps": issue.reproduction_steps,
        "evidence": issue.evidence,
        "bounding_box": issue.bounding_box,
        "suggested_fix": issue.suggested_fix,
    }


def _build_ai_client(user_id: uuid.UUID) -> tuple[AIProviderClient | None, uuid.UUID | None, int]:
    with db_session() as db:
        ai_repo = AIProviderRepository(db)
        cfg = ai_repo.get_default_provider(user_id)
        if not cfg:
            return None, None, 0
        try:
            api_key = decrypt_secret(cfg.api_key_encrypted)
        except Exception:
            api_key = ""
        client = AIProviderClient(
            provider_type=cfg.provider_type,
            base_url=cfg.base_url,
            api_key=api_key,
            model_id=cfg.model_id,
            vision_model_id=cfg.vision_model_id,
            temperature=cfg.temperature,
            max_tokens=cfg.max_tokens,
            timeout_seconds=cfg.timeout_seconds,
            max_retries=cfg.max_retries,
            supports_vision=cfg.supports_vision,
            supports_structured_output=cfg.supports_structured_output,
        )
        return client, cfg.id, cfg.scan_token_limit


def execute_scan_job(scan_id: uuid.UUID, job_id: uuid.UUID, worker_id: str) -> None:
    settings = get_settings()
    start_monotonic = time.monotonic()

    with db_session() as db:
        repo = ScanRepository(db)
        scan = repo.get_scan(scan_id)
        if not scan:
            return
        if scan.cancel_requested or scan.status == "cancelled":
            scan.status = "cancelled"
            scan.completed_at = utcnow()
            job = db.get(ScanJob, job_id)
            if job:
                job.status = "cancelled"
                job.lease_owner = None
            return

        scan.status = "running"
        scan.started_at = utcnow()
        target_url = scan.target_url
        mode = scan.mode
        user_id = scan.user_id
        project_id = scan.project_id
        authenticated_mode = scan.authenticated_mode
        journey_prompt = scan.journey_prompt
        config = dict(scan.config_json or {})
        raw_devices = list(scan.devices_json or [])
        repo.append_event(scan.id, "scan_started", f"Launching Chromium browser for {target_url} ({mode} scan).")

    devices = [
        DeviceSpec(
            name=d.get("name", "desktop"),
            width=int(d.get("width", 1440)),
            height=int(d.get("height", 900)),
            is_mobile=bool(d.get("is_mobile", False)),
        )
        for d in raw_devices
    ] or [
        DeviceSpec("desktop", 1440, 900, False),
        DeviceSpec("mobile", 390, 844, True),
    ]

    if mode == "quick":
        # Quick scan focuses on homepage across desktop + mobile
        quick_devs = [d for d in devices if d.name in {"desktop", "mobile"}]
        devices = quick_devs or devices[:2]
        max_pages = 1
        max_depth = 0
        max_interactions = 4
    elif mode == "journey":
        devices = [
            next((d for d in devices if not d.is_mobile), DeviceSpec("desktop", 1440, 900, False)),
            next((d for d in devices if d.is_mobile), DeviceSpec("mobile", 390, 844, True)),
        ]
        max_pages = 3
        max_depth = 1
        max_interactions = 0
    else:
        max_pages = int(config.get("max_pages", settings.DEFAULT_MAX_PAGES))
        max_depth = int(config.get("crawl_depth", 2))
        max_interactions = int(config.get("max_interactions", 10))

    max_duration = int(config.get("max_duration_seconds", settings.DEFAULT_SCAN_TIMEOUT_SECONDS))
    nav_timeout_ms = int(config.get("navigation_timeout_ms", settings.DEFAULT_NAVIGATION_TIMEOUT_MS))
    excluded_paths = list(config.get("excluded_paths", []))
    enable_ai = bool(config.get("enable_ai_analysis", True))

    ai_client, ai_provider_id, token_limit = (None, None, 0)
    if enable_ai:
        ai_client, ai_provider_id, token_limit = _build_ai_client(user_id)

    tokens_spent = 0
    ai_used = False
    ai_exec_summaries: list[str] = []
    ai_top_priorities: list[str] = []
    ai_clusters: list[dict[str, Any]] = []
    ai_model_used: str = ""
    ai_vision_used = False
    auth_status_note: str | None = None
    storage_state: dict[str, Any] | None = None
    allowed_auth_paths: list[str] = []

    def emit(event_type: str, message: str, payload: dict[str, Any] | None = None) -> None:
        with db_session() as db:
            r = ScanRepository(db)
            r.append_event(scan_id, event_type, message, payload)
            r.renew_lease(job_id, worker_id, settings.WORKER_LEASE_SECONDS)

    def check_stop() -> str | None:
        if time.monotonic() - start_monotonic > max_duration:
            return "timeout"
        with db_session() as db:
            if ScanRepository(db).is_cancel_requested(scan_id):
                return "cancelled"
        return None

    try:
        safe_root = validate_url_for_ssrf(target_url, allow_local=settings.ALLOW_LOCAL_TESTING)
    except URLValidationError as exc:
        with db_session() as db:
            r = ScanRepository(db)
            s = r.get_scan(scan_id)
            if s:
                s.status = "failed"
                s.error_message = str(exc)
                s.completed_at = utcnow()
                r.append_event(scan_id, "scan_failed", f"URL blocked by security policy: {exc}")
            job = db.get(ScanJob, job_id)
            if job:
                job.status = "failed"
                job.last_error = str(exc)
                job.lease_owner = None
        return

    manager = BrowserSessionManager(allow_local=settings.ALLOW_LOCAL_TESTING, navigation_timeout_ms=nav_timeout_ms)
    frontier = CrawlFrontier(safe_root, max_pages=max_pages, max_depth=max_depth, excluded_paths=excluded_paths)

    if mode == "deep":
        sitemap_urls = fetch_sitemap_urls(safe_root, allow_local=settings.ALLOW_LOCAL_TESTING, limit=max_pages)
        if sitemap_urls:
            frontier.add_candidates(safe_root, 1, [{"url": u, "source": "sitemap"} for u in sitemap_urls])
            emit("sitemap_discovered", f"Discovered {len(sitemap_urls)} URL(s) from sitemap.xml.")

    all_issues_dicts: list[dict[str, Any]] = []
    seen_fingerprints: set[str] = set()
    checks_completed = 0
    pages_tested = 0
    perf_samples: list[dict[str, Any]] = []
    journey_plan: list[dict[str, Any]] = []
    journey_results: list[dict[str, Any]] = []

    if mode == "journey" and journey_prompt.strip():
        emit("journey_planning", "Converting plain-English goal into a bounded browser test plan...")
        journey_plan, plan_tokens = plan_user_journey(journey_prompt, safe_root, client=ai_client)
        tokens_spent += plan_tokens
        if plan_tokens > 0:
            ai_used = True
        with db_session() as db:
            s = db.get(Scan, scan_id)
            if s:
                s.journey_plan_json = journey_plan

    with manager.open_browser() as browser:
        # Optional authenticated login once before device loop
        if authenticated_mode:
            with db_session() as db:
                auth_prof = ProjectRepository(db).get_auth_profile(project_id)
                if auth_prof and auth_prof.enabled and auth_prof.login_url:
                    login_url = auth_prof.login_url
                    u_enc = decrypt_secret(auth_prof.username_encrypted)
                    p_enc = decrypt_secret(auth_prof.password_encrypted)
                    u_sel = auth_prof.username_selector
                    p_sel = auth_prof.password_selector
                    sub_sel = auth_prof.submit_selector
                    ind = auth_prof.success_indicator
                    allowed_auth_paths = list(auth_prof.allowed_paths_json or [])
                else:
                    login_url = ""
                    u_enc = p_enc = u_sel = p_sel = sub_sel = ind = ""

            if login_url and u_enc:
                emit("authenticating", f"Signing into {login_url} using encrypted test credentials...")
                with manager.isolated_context(browser, 1440, 900, False) as auth_ctx:
                    ok, note = perform_authenticated_login(
                        auth_ctx,
                        login_url=login_url,
                        username=u_enc,
                        password=p_enc,
                        username_selector=u_sel,
                        password_selector=p_sel,
                        submit_selector=sub_sel,
                        success_indicator=ind,
                        allow_local=settings.ALLOW_LOCAL_TESTING,
                    )
                    auth_status_note = note
                    with db_session() as db:
                        ap = ProjectRepository(db).get_auth_profile(project_id)
                        if ap:
                            ap.last_status = "verified" if ok else "failed"
                            ap.last_verified_at = utcnow()
                    if ok:
                        storage_state = auth_ctx.storage_state()
                        emit("authenticated", note)
                    else:
                        emit("auth_warning", note)
            else:
                auth_status_note = "Authenticated mode requested, but no enabled login profile is configured for this project."
                emit("auth_warning", auth_status_note)

        # User Journey execution mode
        if mode == "journey" and journey_plan:
            for dev in devices:
                stop_reason = check_stop()
                if stop_reason:
                    break
                emit("journey_running", f"Running {len(journey_plan)}-step journey on {dev.name} ({dev.width}x{dev.height})...")
                with manager.isolated_context(browser, dev.width, dev.height, dev.is_mobile, storage_state=storage_state) as ctx:
                    page = ctx.new_page()
                    telemetry = attach_telemetry_listeners(page)
                    step_res = execute_journey_plan(
                        page, safe_root, journey_plan, dev, allow_local=settings.ALLOW_LOCAL_TESTING
                    )
                    journey_results.extend(step_res)
                    checks_completed += len(step_res)

                    # Capture final state & run detectors on final journey screen
                    shot_meta = capture_viewport_screenshot(page, str(scan_id), 99, f"journey_{dev.name}")
                    dom_issues, dom_summary = run_dom_detectors(
                        page, page.url, dev, shot_meta["image_width"], shot_meta["image_height"], telemetry
                    )
                    pages_tested += 1
                    with db_session() as db:
                        pg_row = ScanPage(
                            scan_id=scan_id,
                            url=page.url,
                            normalized_url=page.url,
                            title=(page.title() or "")[:500],
                            status_code=200,
                            load_time_ms=0,
                            depth=0,
                            discovery_source="journey",
                            tested_devices_json=[dev.name],
                            console_errors_json=telemetry["console_errors"],
                            page_errors_json=telemetry["page_errors"],
                            failed_requests_json=telemetry["failed_requests"],
                            dom_summary_json=dom_summary,
                        )
                        db.add(pg_row)
                        db.flush()
                        shot_row = Screenshot(
                            scan_id=scan_id,
                            page_id=pg_row.id,
                            device_name=dev.name,
                            viewport_width=dev.width,
                            viewport_height=dev.height,
                            file_path=shot_meta["file_path"],
                            full_page=False,
                            image_width=shot_meta["image_width"],
                            image_height=shot_meta["image_height"],
                            perceptual_hash=shot_meta["perceptual_hash"],
                        )
                        db.add(shot_row)
                        db.flush()

                        for sr in step_res:
                            if sr["status"] == "failed":
                                dom_issues.append(
                                    DetectedIssue(
                                        fingerprint=f"journey:{dev.name}:{sr['step_number']}",
                                        title=f"Journey step {sr['step_number']} failed on {dev.name}: {sr['description'][:60]}",
                                        category="functional",
                                        severity="high",
                                        confidence="confirmed",
                                        detection_source="deterministic",
                                        page_url=page.url,
                                        device_name=dev.name,
                                        viewport_width=dev.width,
                                        viewport_height=dev.height,
                                        selector="journey",
                                        explanation=sr["detail"],
                                        why_it_matters="A core user flow step failed to complete as described.",
                                        expected_behavior=sr["description"],
                                        observed_behavior=sr["detail"],
                                        reproduction_steps=[s["description"] for s in journey_plan[: sr["step_number"]]],
                                        evidence=sr,
                                        suggested_fix="Inspect the failing route or interactive trigger for this user journey step.",
                                    )
                                )

                        for di in dom_issues:
                            if di.fingerprint in seen_fingerprints:
                                continue
                            seen_fingerprints.add(di.fingerprint)
                            d_dict = _issue_to_dict(di)
                            d_dict["ai_fix_prompt"] = build_issue_fix_prompt(d_dict) if mode == "deep" else ""
                            db.add(
                                Issue(
                                    scan_id=scan_id,
                                    page_id=pg_row.id,
                                    screenshot_id=shot_row.id,
                                    fingerprint=di.fingerprint,
                                    title=di.title[:250],
                                    category=di.category,
                                    severity=di.severity,
                                    confidence=di.confidence,
                                    detection_source=di.detection_source,
                                    page_url=di.page_url,
                                    device_name=di.device_name,
                                    viewport_width=di.viewport_width,
                                    viewport_height=di.viewport_height,
                                    selector=di.selector[:500],
                                    explanation=di.explanation,
                                    why_it_matters=di.why_it_matters,
                                    expected_behavior=di.expected_behavior,
                                    observed_behavior=di.observed_behavior,
                                    reproduction_steps_json=di.reproduction_steps,
                                    evidence_json=di.evidence,
                                    bounding_box_json=di.bounding_box,
                                    suggested_fix=di.suggested_fix,
                                    ai_fix_prompt=d_dict["ai_fix_prompt"],
                                )
                            )
                            all_issues_dicts.append(d_dict)
        else:
            # Standard Quick / Deep crawl & multi-device scan
            page_index = 0
            while True:
                stop_reason = check_stop()
                if stop_reason:
                    break
                item = frontier.next_url()
                if not item:
                    break
                cur_url, depth, disc_source = item
                page_index += 1
                pages_tested += 1
                emit(
                    "opening_page",
                    f"Testing page {page_index}: {cur_url}",
                    {"url": cur_url, "pages_tested": pages_tested, "pages_discovered": len(frontier.queued)},
                )

                # Primary device (desktop first) collects links, perf, axe, interactive checks
                primary_dev = devices[0]
                page_record_id: uuid.UUID | None = None
                primary_shot_id: uuid.UUID | None = None
                primary_shot_abs: str | None = None
                discovered_links: list[dict[str, Any]] = []
                all_page_issues: list[tuple[DetectedIssue, uuid.UUID | None]] = []

                with manager.isolated_context(
                    browser, primary_dev.width, primary_dev.height, primary_dev.is_mobile, storage_state=storage_state
                ) as ctx:
                    page = ctx.new_page()
                    telemetry = attach_telemetry_listeners(page)
                    t0 = time.monotonic()
                    status_code = None
                    robots_header = ""
                    try:
                        resp = page.goto(cur_url, wait_until="domcontentloaded")
                        status_code = resp.status if resp else None
                        robots_header = resp.headers.get("x-robots-tag", "") if resp else ""
                        try:
                            page.wait_for_load_state("networkidle", timeout=2500)
                        except Exception:
                            pass
                    except Exception as exc:
                        telemetry["failed_requests"].append(
                            {"url": cur_url, "status": 0, "resource_type": "document", "method": "GET", "error": str(exc)[:200]}
                        )
                    page.wait_for_timeout(450)
                    load_ms = int((time.monotonic() - t0) * 1000)

                    page_title = ""
                    try:
                        page_title = (page.title() or "")[:500]
                    except Exception:
                        pass

                    shot_meta = capture_viewport_screenshot(page, str(scan_id), page_index, primary_dev.name)
                    primary_shot_abs = shot_meta["abs_path"]
                    emit("screenshot_captured", f"Captured {primary_dev.name} screenshot for {cur_url}", {"device": primary_dev.name, "url": cur_url})

                    if mode == "deep" or page_index == 1:
                        discovered_links = extract_page_links(page, cur_url, safe_root, excluded_paths=excluded_paths)
                        if allowed_auth_paths:
                            from urllib.parse import urlparse as _up
                            discovered_links = [
                                lk for lk in discovered_links
                                if any((_up(lk["url"]).path or "/").startswith(p) for p in allowed_auth_paths)
                            ]
                        if mode == "deep" and depth < max_depth:
                            added = frontier.add_candidates(cur_url, depth + 1, discovered_links)
                            if added:
                                emit("discovering_links", f"Discovered {added} new internal route(s) from {cur_url}.", {"pages_discovered": len(frontier.queued)})

                    dom_issues, dom_summary = run_dom_detectors(
                        page, cur_url, primary_dev, shot_meta["image_width"], shot_meta["image_height"], telemetry
                    )
                    checks_completed += 8
                    seo = collect_seo(page, status_code, robots_header) if mode == "deep" and not authenticated_mode else {}
                    if mode == "deep" and page_index == 1 and not authenticated_mode:
                        seo["discovery_files"] = inspect_discovery_files(safe_root, allow_local=settings.ALLOW_LOCAL_TESTING)

                    perf_metrics, perf_issues = collect_performance_metrics(page, cur_url, primary_dev)
                    perf_samples.append({"url": cur_url, "device": primary_dev.name, **perf_metrics})
                    checks_completed += 1

                    axe_issues, axe_summary = run_axe_accessibility_audit(
                        page, cur_url, primary_dev, shot_meta["image_width"], shot_meta["image_height"]
                    )
                    checks_completed += 1

                    # Broken link check on primary page
                    link_issues = check_broken_links(
                        discovered_links, cur_url, primary_dev, allow_local=settings.ALLOW_LOCAL_TESTING, budget=10 if mode == "quick" else 14
                    )
                    checks_completed += min(len(discovered_links), 10 if mode == "quick" else 14)

                    # Safe interactive checks
                    inter_issues = run_safe_interactive_checks(
                        page, cur_url, primary_dev, shot_meta["image_width"], shot_meta["image_height"], max_interactions=max_interactions
                    )
                    checks_completed += max_interactions

                    # Optional AI review on primary page when configured
                    visible_text = ""
                    try:
                        visible_text = page.inner_text("body") or ""
                    except Exception:
                        pass

                    with db_session() as db:
                        pg_row = ScanPage(
                            scan_id=scan_id,
                            url=cur_url,
                            normalized_url=cur_url,
                            title=page_title,
                            status_code=status_code,
                            load_time_ms=load_ms,
                            depth=depth,
                            discovery_source=disc_source,
                            tested_devices_json=[d.name for d in devices],
                            console_errors_json=telemetry["console_errors"],
                            page_errors_json=telemetry["page_errors"],
                            failed_requests_json=telemetry["failed_requests"],
                            internal_links_json=discovered_links[:25],
                            performance_json={**perf_metrics, "axe": axe_summary},
                            dom_summary_json={**dom_summary, "seo": seo},
                        )
                        db.add(pg_row)
                        db.flush()
                        page_record_id = pg_row.id

                        shot_row = Screenshot(
                            scan_id=scan_id,
                            page_id=pg_row.id,
                            device_name=primary_dev.name,
                            viewport_width=primary_dev.width,
                            viewport_height=primary_dev.height,
                            file_path=shot_meta["file_path"],
                            full_page=False,
                            image_width=shot_meta["image_width"],
                            image_height=shot_meta["image_height"],
                            perceptual_hash=shot_meta["perceptual_hash"],
                        )
                        db.add(shot_row)
                        db.flush()
                        primary_shot_id = shot_row.id

                    for iss in dom_issues + perf_issues + axe_issues + link_issues + inter_issues:
                        all_page_issues.append((iss, primary_shot_id))

                    if ai_client and tokens_spent < token_limit and page_index <= 3:
                        try:
                            if mode == "deep":
                                emit("ai_exploration", f"Running AI autonomous interaction exploration on {cur_url}...")
                                exp_issues, exp_tok = run_ai_autonomous_exploration(
                                    page, ai_client, cur_url, primary_dev, telemetry, max_actions=4
                                )
                                tokens_spent += exp_tok
                                if exp_tok > 0:
                                    ai_used = True
                                for ei in exp_issues:
                                    all_page_issues.append((ei, primary_shot_id))

                            emit("ai_analysis", f"Running AI evidence analysis on {cur_url}...")
                            ai_obs, ai_insights, tok = run_ai_issue_review(
                                ai_client,
                                cur_url,
                                primary_dev,
                                dom_summary,
                                visible_text,
                                [x[0] for x in all_page_issues],
                                screenshot_abs_path=primary_shot_abs,
                            )
                            tokens_spent += tok
                            ai_used = True
                            if ai_insights.get("executive_summary"):
                                ai_exec_summaries.append(ai_insights["executive_summary"])
                            for pr in ai_insights.get("top_priorities", []):
                                if pr not in ai_top_priorities:
                                    ai_top_priorities.append(pr)
                            ai_clusters.extend(ai_insights.get("root_cause_clusters", []))
                            ai_model_used = ai_insights.get("model", "")
                            ai_vision_used = ai_vision_used or bool(ai_insights.get("vision_used"))
                            total_ai_tok = tok + (exp_tok if mode == "deep" else 0)
                            if ai_provider_id and total_ai_tok > 0:
                                with db_session() as db:
                                    db.add(
                                        AIUsageLog(
                                            user_id=user_id,
                                            provider_id=ai_provider_id,
                                            scan_id=scan_id,
                                            model_id=ai_client.model_id,
                                            total_tokens=total_ai_tok,
                                            purpose="page_analysis",
                                        )
                                    )
                                    prov = AIProviderRepository(db).get_provider(ai_provider_id, user_id)
                                    if prov:
                                        prov.tokens_used_total += total_ai_tok
                            for ao in ai_obs:
                                all_page_issues.append((ao, primary_shot_id))
                        except Exception as exc:
                            logger.warning("AI review skipped on %s: %s", cur_url, exc)

                # Test remaining responsive viewports
                for dev in devices[1:]:
                    stop_reason = check_stop()
                    if stop_reason:
                        break
                    emit("testing_device", f"Testing {dev.name} ({dev.width}x{dev.height}) on {cur_url}...", {"device": dev.name, "url": cur_url})
                    with manager.isolated_context(browser, dev.width, dev.height, dev.is_mobile, storage_state=storage_state) as dev_ctx:
                        dpage = dev_ctx.new_page()
                        dtel = attach_telemetry_listeners(dpage)
                        try:
                            dpage.goto(cur_url, wait_until="domcontentloaded")
                            try:
                                dpage.wait_for_load_state("networkidle", timeout=1800)
                            except Exception:
                                pass
                            dpage.wait_for_timeout(400)
                        except Exception:
                            pass
                        dshot = capture_viewport_screenshot(dpage, str(scan_id), page_index, dev.name)
                        d_issues, _ = run_dom_detectors(dpage, cur_url, dev, dshot["image_width"], dshot["image_height"], dtel)
                        checks_completed += 6
                        if dev.is_mobile and max_interactions > 0:
                            d_inter = run_safe_interactive_checks(dpage, cur_url, dev, dshot["image_width"], dshot["image_height"], max_interactions=min(4, max_interactions))
                            d_issues.extend(d_inter)
                            checks_completed += min(4, max_interactions)

                        with db_session() as db:
                            dshot_row = Screenshot(
                                scan_id=scan_id,
                                page_id=page_record_id,
                                device_name=dev.name,
                                viewport_width=dev.width,
                                viewport_height=dev.height,
                                file_path=dshot["file_path"],
                                full_page=False,
                                image_width=dshot["image_width"],
                                image_height=dshot["image_height"],
                                perceptual_hash=dshot["perceptual_hash"],
                            )
                            db.add(dshot_row)
                            db.flush()
                            for di in d_issues:
                                all_page_issues.append((di, dshot_row.id))

                # Persist deduplicated issues for this page
                with db_session() as db:
                    for di, sid in all_page_issues:
                        if di.fingerprint in seen_fingerprints:
                            continue
                        seen_fingerprints.add(di.fingerprint)
                        d_dict = _issue_to_dict(di)
                        d_dict["ai_fix_prompt"] = build_issue_fix_prompt(d_dict) if mode == "deep" else ""
                        db.add(
                            Issue(
                                scan_id=scan_id,
                                page_id=page_record_id,
                                screenshot_id=sid,
                                fingerprint=di.fingerprint,
                                title=di.title[:250],
                                category=di.category,
                                severity=di.severity,
                                confidence=di.confidence,
                                detection_source=di.detection_source,
                                page_url=di.page_url,
                                device_name=di.device_name,
                                viewport_width=di.viewport_width,
                                viewport_height=di.viewport_height,
                                selector=di.selector[:500],
                                explanation=di.explanation,
                                why_it_matters=di.why_it_matters,
                                expected_behavior=di.expected_behavior,
                                observed_behavior=di.observed_behavior,
                                reproduction_steps_json=di.reproduction_steps,
                                evidence_json=di.evidence,
                                bounding_box_json=di.bounding_box,
                                suggested_fix=di.suggested_fix,
                                ai_fix_prompt=d_dict["ai_fix_prompt"],
                            )
                        )
                        all_issues_dicts.append(d_dict)

                    scan_row = db.get(Scan, scan_id)
                    if scan_row:
                        scan_row.pages_discovered = len(frontier.queued)
                        scan_row.pages_tested = pages_tested
                        scan_row.checks_completed = checks_completed
                        scan_row.issues_count = len(all_issues_dicts)
                        scan_row.critical_count = sum(1 for x in all_issues_dicts if x["severity"] == "critical")

                if all_page_issues:
                    emit("issue_detected", f"Recorded {len(all_issues_dicts)} total issue(s) so far.", {"issues_count": len(all_issues_dicts)})

    # Finalize scan score, summary & job state
    final_stop = check_stop()
    score, breakdown = calculate_quality_score(all_issues_dicts)
    limitations = build_limitations(
        mode=mode,
        pages_discovered=max(pages_tested, len(frontier.queued)),
        pages_tested=pages_tested,
        authenticated_mode=authenticated_mode,
        auth_status_note=auth_status_note,
        ai_used=ai_used,
    )

    perf_summary = {}
    if perf_samples:
        ttfb_vals = [p["ttfbMs"] for p in perf_samples if p.get("ttfbMs") is not None]
        load_vals = [p["loadEventMs"] for p in perf_samples if p.get("loadEventMs") is not None]
        cls_vals = [p["cls"] for p in perf_samples if p.get("cls") is not None]
        perf_summary = {
            "measurement_type": "synthetic_lab",
            "avg_ttfb_ms": round(sum(ttfb_vals) / len(ttfb_vals)) if ttfb_vals else None,
            "avg_load_ms": round(sum(load_vals) / len(load_vals)) if load_vals else None,
            "max_cls": max(cls_vals) if cls_vals else 0.0,
            "pages": perf_samples,
        }

    with db_session() as db:
        repo = ScanRepository(db)
        scan = repo.get_scan(scan_id)
        job = db.get(ScanJob, job_id)
        if scan:
            scan.status = "cancelled" if final_stop == "cancelled" else "completed"
            scan.pages_discovered = max(pages_tested, len(frontier.queued))
            scan.pages_tested = pages_tested
            scan.checks_completed = checks_completed
            scan.issues_count = len(all_issues_dicts)
            scan.critical_count = sum(1 for x in all_issues_dicts if x["severity"] == "critical")
            scan.quality_score = score
            scan.score_breakdown_json = breakdown
            scan.limitations_json = limitations
            scan.performance_summary_json = perf_summary
            scan.ai_tokens_used = tokens_spent
            scan.journey_results_json = journey_results
            scan.summary_json = {
                "site_map_edges": frontier.edges[:100],
                "ai_executive_summary": " ".join(ai_exec_summaries[:2]),
                "ai_top_priorities": ai_top_priorities[:5],
                "ai_root_cause_clusters": ai_clusters[:5],
                "ai_model": ai_model_used,
                "ai_vision_used": ai_vision_used,
                "duration_seconds": round(time.monotonic() - start_monotonic, 2),
                "timed_out": final_stop == "timeout",
            }
            scan.completed_at = utcnow()
            repo.append_event(
                scan.id,
                "scan_cancelled" if final_stop == "cancelled" else "scan_completed",
                f"Scan {'cancelled' if final_stop == 'cancelled' else 'completed'} — Score {score}/100 ({len(all_issues_dicts)} issues).",
                {"quality_score": score, "issues_count": len(all_issues_dicts)},
            )
        if job:
            job.status = "cancelled" if final_stop == "cancelled" else "completed"
            job.lease_owner = None
            job.lease_expires_at = None
