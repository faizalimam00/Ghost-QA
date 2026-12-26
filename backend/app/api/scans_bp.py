from __future__ import annotations

import json
import shutil
import time
import uuid
from pathlib import Path
from urllib.parse import urlparse

from flask import Blueprint, Response, g, jsonify, request, stream_with_context
from pydantic import ValidationError
from sqlalchemy import func, select

from app.ai.agents.autonomous_tester import analyze_single_issue_with_ai
from app.ai.prompts.fix_prompt_builder import build_consolidated_fix_prompt, build_issue_fix_prompt
from app.ai.providers.client import AIProviderClient, AIProviderError
from app.auth.security import enforce_rate_limit, require_auth
from app.config import get_settings
from app.extensions import db_session, decrypt_secret
from app.models.ai_provider import AIUsageLog
from app.models.issue import Issue
from app.models.page import Screenshot
from app.models.project import Project
from app.models.scan import Scan
from app.reports.exporters import export_report_html, export_report_json, export_report_pdf
from app.reports.scoring import calculate_quality_score
from app.repositories.ai_provider_repository import AIProviderRepository
from app.repositories.project_repository import ProjectRepository
from app.repositories.scan_repository import ScanRepository
from app.schemas.common import DEFAULT_DEVICES
from app.schemas.scan import AIIssueAnalyzeRequest, ConsolidatedPromptRequest, IssueStatusUpdateRequest, ScanCreateRequest
from app.security.ssrf import URLValidationError, validate_url_for_ssrf

ALLOWED_ASSISTANTS = {"generic", "cline", "cursor", "claude_code", "codex", "lovable", "bolt", "windsurf"}
from app.services.regression_service import compare_scans

scans_bp = Blueprint("scans", __name__, url_prefix="/api/v1")


def _serialize_scan_summary(s: Scan) -> dict:
    return {
        "id": str(s.id),
        "project_id": str(s.project_id),
        "baseline_scan_id": str(s.baseline_scan_id) if s.baseline_scan_id else None,
        "target_url": s.target_url,
        "mode": s.mode,
        "status": s.status,
        "authenticated_mode": s.authenticated_mode,
        "journey_prompt": s.journey_prompt,
        "quality_score": s.quality_score,
        "pages_discovered": s.pages_discovered,
        "pages_tested": s.pages_tested,
        "checks_completed": s.checks_completed,
        "issues_count": s.issues_count,
        "critical_count": s.critical_count,
        "ai_tokens_used": s.ai_tokens_used,
        "error_message": s.error_message,
        "started_at": s.started_at.isoformat() if s.started_at else None,
        "completed_at": s.completed_at.isoformat() if s.completed_at else None,
        "created_at": s.created_at.isoformat(),
    }


def _serialize_issue(i: Issue) -> dict:
    return {
        "id": str(i.id),
        "scan_id": str(i.scan_id),
        "page_id": str(i.page_id) if i.page_id else None,
        "screenshot_id": str(i.screenshot_id) if i.screenshot_id else None,
        "fingerprint": i.fingerprint,
        "title": i.title,
        "category": i.category,
        "severity": i.severity,
        "confidence": i.confidence,
        "detection_source": i.detection_source,
        "status": i.status,
        "page_url": i.page_url,
        "device_name": i.device_name,
        "viewport_width": i.viewport_width,
        "viewport_height": i.viewport_height,
        "selector": i.selector,
        "explanation": i.explanation,
        "why_it_matters": i.why_it_matters,
        "expected_behavior": i.expected_behavior,
        "observed_behavior": i.observed_behavior,
        "reproduction_steps": i.reproduction_steps_json,
        "evidence": i.evidence_json,
        "bounding_box": i.bounding_box_json,
        "suggested_fix": i.suggested_fix,
        "ai_fix_prompt": i.ai_fix_prompt,
        "created_at": i.created_at.isoformat(),
    }


def _serialize_page(p) -> dict:
    return {
        "id": str(p.id),
        "url": p.url,
        "title": p.title,
        "status_code": p.status_code,
        "load_time_ms": p.load_time_ms,
        "depth": p.depth,
        "discovery_source": p.discovery_source,
        "tested_devices": p.tested_devices_json,
        "console_errors": p.console_errors_json,
        "page_errors": p.page_errors_json,
        "failed_requests": p.failed_requests_json,
        "internal_links": p.internal_links_json,
        "performance": p.performance_json,
        "dom_summary": p.dom_summary_json,
    }


def _serialize_screenshot(sh) -> dict:
    return {
        "id": str(sh.id),
        "page_id": str(sh.page_id),
        "device_name": sh.device_name,
        "viewport_width": sh.viewport_width,
        "viewport_height": sh.viewport_height,
        "image_url": f"/api/v1/screenshots/{sh.id}",
        "image_width": sh.image_width,
        "image_height": sh.image_height,
        "perceptual_hash": sh.perceptual_hash,
        "created_at": sh.created_at.isoformat(),
    }


@scans_bp.get("/dashboard/summary")
@require_auth
def dashboard_summary():
    with db_session() as db:
        proj_count = db.scalar(select(func.count(Project.id)).where(Project.user_id == g.current_user_id)) or 0
        completed_count = (
            db.scalar(
                select(func.count(Scan.id)).where(
                    Scan.user_id == g.current_user_id,
                    Scan.status == "completed",
                )
            )
            or 0
        )
        open_issues = (
            db.scalar(
                select(func.count(Issue.id))
                .join(Scan, Issue.scan_id == Scan.id)
                .where(Scan.user_id == g.current_user_id, Issue.status == "open")
            )
            or 0
        )
        critical_issues = (
            db.scalar(
                select(func.count(Issue.id))
                .join(Scan, Issue.scan_id == Scan.id)
                .where(
                    Scan.user_id == g.current_user_id,
                    Issue.status == "open",
                    Issue.severity == "critical",
                )
            )
            or 0
        )

        recent_scans = ScanRepository(db).list_scans(g.current_user_id, limit=15)
        trend = [
            {
                "scan_id": str(s.id),
                "label": urlparse(s.target_url).netloc or s.target_url,
                "score": s.quality_score,
                "issues": s.issues_count,
                "created_at": s.created_at.isoformat(),
            }
            for s in reversed(recent_scans)
            if s.status == "completed" and s.quality_score is not None
        ]

        return jsonify(
            {
                "metrics": {
                    "total_websites": int(proj_count),
                    "completed_scans": int(completed_count),
                    "open_issues": int(open_issues),
                    "critical_issues": int(critical_issues),
                },
                "quality_trends": trend,
                "recent_scans": [_serialize_scan_summary(s) for s in recent_scans[:8]],
            }
        ), 200


@scans_bp.get("/scans")
@require_auth
def list_scans():
    project_id_str = request.args.get("project_id")
    pid = None
    if project_id_str:
        try:
            pid = uuid.UUID(project_id_str)
        except ValueError:
            return jsonify({"error": "Invalid project_id"}), 400

    with db_session() as db:
        scans = ScanRepository(db).list_scans(g.current_user_id, project_id=pid, limit=50)
        return jsonify({"scans": [_serialize_scan_summary(s) for s in scans]}), 200


@scans_bp.post("/scans")
@require_auth
@enforce_rate_limit("create_scan", limit=20, window_seconds=300)
def create_scan():
    try:
        body = ScanCreateRequest.model_validate(request.get_json(silent=True) or {})
        safe_url = validate_url_for_ssrf(body.target_url)
    except ValidationError as exc:
        return jsonify({"error": "Invalid scan request", "details": exc.errors()}), 400
    except URLValidationError as exc:
        return jsonify({"error": str(exc)}), 400

    if not body.authorized_confirmed:
        return jsonify({"error": "Authorization confirmation is required before scanning a website."}), 400
    if body.mode == "journey" and len(body.journey_prompt.strip()) < 5:
        return jsonify({"error": "Please describe the user journey to test."}), 400

    parsed = urlparse(safe_url)
    root_base = f"{parsed.scheme}://{parsed.netloc}"

    with db_session() as db:
        proj_repo = ProjectRepository(db)
        scan_repo = ScanRepository(db)

        project = None
        if body.project_id:
            try:
                project = proj_repo.get_project(uuid.UUID(body.project_id), g.current_user_id)
            except ValueError:
                return jsonify({"error": "Invalid project_id"}), 400
        if not project:
            project = proj_repo.find_by_base_url(g.current_user_id, root_base)
        if not project:
            project = Project(
                user_id=g.current_user_id,
                name=(body.project_name or parsed.netloc)[:160],
                base_url=root_base,
                default_devices_json=DEFAULT_DEVICES,
                excluded_paths_json=body.excluded_paths,
            )
            db.add(project)
            db.flush()

        baseline_uuid = None
        if body.baseline_scan_id:
            try:
                b_uuid = uuid.UUID(body.baseline_scan_id)
                b_scan = scan_repo.get_scan(b_uuid, user_id=g.current_user_id)
                if b_scan:
                    baseline_uuid = b_scan.id
            except ValueError:
                pass

        devices = [d.model_dump() for d in body.devices] if body.devices else (
            (project.default_devices_json or DEFAULT_DEVICES) + (project.custom_viewports_json or [])
        )

        scan = Scan(
            user_id=g.current_user_id,
            project_id=project.id,
            baseline_scan_id=baseline_uuid,
            target_url=safe_url,
            mode=body.mode,
            status="queued",
            authorized_confirmed=body.authorized_confirmed,
            authenticated_mode=body.authenticated_mode,
            journey_prompt=body.journey_prompt.strip(),
            devices_json=devices,
            config_json={
                "max_pages": body.max_pages,
                "max_duration_seconds": body.max_duration_seconds,
                "navigation_timeout_ms": body.navigation_timeout_ms,
                "max_interactions": body.max_interactions,
                "crawl_depth": body.crawl_depth,
                "excluded_paths": body.excluded_paths or project.excluded_paths_json or [],
                "enable_ai_analysis": body.enable_ai_analysis,
            },
        )
        scan_repo.create_scan_with_job(scan)
        scan_repo.append_event(scan.id, "scan_queued", f"Scan queued for {safe_url} ({body.mode} mode).")
        return jsonify({"scan": _serialize_scan_summary(scan)}), 201


@scans_bp.get("/scans/<scan_id>")
@require_auth
def get_scan_detail(scan_id: str):
    try:
        sid = uuid.UUID(scan_id)
    except ValueError:
        return jsonify({"error": "Invalid scan ID"}), 400

    with db_session() as db:
        repo = ScanRepository(db)
        scan = repo.get_scan(sid, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Scan not found"}), 404

        pages = repo.list_pages(scan.id)
        screenshots = repo.list_screenshots(scan.id)
        issues = repo.list_issues(scan.id)
        events = repo.get_events_after(scan.id, after_seq=0, limit=300)

        data = _serialize_scan_summary(scan)
        data.update(
            {
                "devices": scan.devices_json,
                "config": scan.config_json,
                "score_breakdown": scan.score_breakdown_json,
                "summary": scan.summary_json,
                "performance_summary": scan.performance_summary_json,
                "limitations": scan.limitations_json,
                "journey_plan": scan.journey_plan_json,
                "journey_results": scan.journey_results_json,
                "pages": [_serialize_page(p) for p in pages],
                "screenshots": [_serialize_screenshot(sh) for sh in screenshots],
                "issues": [_serialize_issue(i) for i in issues],
                "events": [
                    {
                        "seq": ev.seq,
                        "event_type": ev.event_type,
                        "message": ev.message,
                        "payload": ev.payload_json,
                        "created_at": ev.created_at.isoformat(),
                    }
                    for ev in events
                ],
            }
        )
        return jsonify({"scan": data}), 200


@scans_bp.post("/scans/<scan_id>/cancel")
@require_auth
def cancel_scan(scan_id: str):
    try:
        sid = uuid.UUID(scan_id)
    except ValueError:
        return jsonify({"error": "Invalid scan ID"}), 400

    with db_session() as db:
        scan = ScanRepository(db).request_cancel(sid, g.current_user_id)
        if not scan:
            return jsonify({"error": "Scan not found"}), 404
        return jsonify({"scan": _serialize_scan_summary(scan)}), 200


@scans_bp.delete("/scans/<scan_id>")
@require_auth
def delete_scan(scan_id: str):
    try:
        sid = uuid.UUID(scan_id)
    except ValueError:
        return jsonify({"error": "Invalid scan ID"}), 400

    with db_session() as db:
        scan = ScanRepository(db).get_scan(sid, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Scan not found"}), 404
        if scan.status in {"queued", "running"}:
            return jsonify({"error": "Cancel an active scan before deleting it."}), 409
        db.delete(scan)

    shot_dir = Path(get_settings().SCREENSHOT_STORAGE_DIR) / str(sid)
    if shot_dir.exists() and shot_dir.is_dir():
        shutil.rmtree(shot_dir, ignore_errors=True)

    return jsonify({"deleted": True}), 200


@scans_bp.post("/scans/<scan_id>/rescan")
@require_auth
def rescan(scan_id: str):
    try:
        sid = uuid.UUID(scan_id)
    except ValueError:
        return jsonify({"error": "Invalid scan ID"}), 400

    with db_session() as db:
        repo = ScanRepository(db)
        prev = repo.get_scan(sid, user_id=g.current_user_id)
        if not prev:
            return jsonify({"error": "Baseline scan not found"}), 404

        new_scan = Scan(
            user_id=g.current_user_id,
            project_id=prev.project_id,
            baseline_scan_id=prev.id,
            target_url=prev.target_url,
            mode=prev.mode,
            status="queued",
            authorized_confirmed=True,
            authenticated_mode=prev.authenticated_mode,
            journey_prompt=prev.journey_prompt,
            devices_json=prev.devices_json,
            config_json=prev.config_json,
        )
        repo.create_scan_with_job(new_scan)
        repo.append_event(new_scan.id, "scan_queued", f"Rescan queued against baseline {str(prev.id)[:8]}.")
        return jsonify({"scan": _serialize_scan_summary(new_scan)}), 201


@scans_bp.get("/scans/<scan_id>/events")
@require_auth
def poll_scan_events(scan_id: str):
    try:
        sid = uuid.UUID(scan_id)
    except ValueError:
        return jsonify({"error": "Invalid scan ID"}), 400

    try:
        after_seq = max(0, int(request.args.get("after_seq", "0") or 0))
    except ValueError:
        return jsonify({"error": "after_seq must be a non-negative integer"}), 400
    with db_session() as db:
        repo = ScanRepository(db)
        scan = repo.get_scan(sid, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Scan not found"}), 404
        events = repo.get_events_after(scan.id, after_seq=after_seq)
        shots = repo.list_screenshots(scan.id)
        latest_shot = _serialize_screenshot(shots[-1]) if shots else None
        return jsonify(
            {
                "scan": _serialize_scan_summary(scan),
                "latest_screenshot": latest_shot,
                "events": [
                    {
                        "seq": ev.seq,
                        "event_type": ev.event_type,
                        "message": ev.message,
                        "payload": ev.payload_json,
                        "created_at": ev.created_at.isoformat(),
                    }
                    for ev in events
                ],
            }
        ), 200


@scans_bp.get("/scans/<scan_id>/stream")
@require_auth
def stream_scan_events(scan_id: str):
    try:
        sid = uuid.UUID(scan_id)
    except ValueError:
        return jsonify({"error": "Invalid scan ID"}), 400

    user_id = g.current_user_id
    try:
        last_seq = max(0, int(request.headers.get("Last-Event-ID") or request.args.get("after_seq") or 0))
    except ValueError:
        last_seq = 0

    def generate():
        nonlocal last_seq
        yield "retry: 1500\n\n"
        # Cap individual SSE connection hold time to 45s; browser EventSource auto-reconnects using Last-Event-ID
        deadline = time.monotonic() + 45
        while time.monotonic() < deadline:
            with db_session() as db:
                repo = ScanRepository(db)
                scan = repo.get_scan(sid, user_id=user_id)
                if not scan:
                    yield f"event: error\ndata: {json.dumps({'error': 'Scan not found'})}\n\n"
                    return
                events = repo.get_events_after(sid, after_seq=last_seq)
                for ev in events:
                    last_seq = ev.seq
                    payload = {
                        "seq": ev.seq,
                        "event_type": ev.event_type,
                        "message": ev.message,
                        "payload": ev.payload_json,
                        "created_at": ev.created_at.isoformat(),
                        "scan": _serialize_scan_summary(scan),
                    }
                    yield f"id: {ev.seq}\nevent: {ev.event_type}\ndata: {json.dumps(payload)}\n\n"

                if scan.status in {"completed", "failed", "cancelled"}:
                    yield f"event: done\ndata: {json.dumps({'status': scan.status})}\n\n"
                    return
            time.sleep(0.9)

    return Response(
        stream_with_context(generate()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@scans_bp.get("/scans/<scan_id>/compare/<baseline_id>")
@require_auth
def compare_scan_regression(scan_id: str, baseline_id: str):
    try:
        curr_uuid = uuid.UUID(scan_id)
        base_uuid = uuid.UUID(baseline_id)
    except ValueError:
        return jsonify({"error": "Invalid scan ID"}), 400

    with db_session() as db:
        repo = ScanRepository(db)
        curr = repo.get_scan(curr_uuid, user_id=g.current_user_id)
        base = repo.get_scan(base_uuid, user_id=g.current_user_id)
        if not curr or not base:
            return jsonify({"error": "Scan not found"}), 404

        proj = ProjectRepository(db).get_project(curr.project_id, g.current_user_id)
        ignored = proj.ignored_regions_json if proj else []

        diff = compare_scans(
            baseline_scan=_serialize_scan_summary(base),
            current_scan=_serialize_scan_summary(curr),
            baseline_issues=[_serialize_issue(i) for i in repo.list_issues(base.id)],
            current_issues=[_serialize_issue(i) for i in repo.list_issues(curr.id)],
            baseline_screenshots=[_serialize_screenshot(s) for s in repo.list_screenshots(base.id)],
            current_screenshots=[_serialize_screenshot(s) for s in repo.list_screenshots(curr.id)],
            baseline_pages=[_serialize_page(p) for p in repo.list_pages(base.id)],
            current_pages=[_serialize_page(p) for p in repo.list_pages(curr.id)],
            ignored_regions=ignored,
        )
        return jsonify({"comparison": diff}), 200


@scans_bp.post("/scans/<scan_id>/consolidated-prompt")
@require_auth
def consolidated_prompt(scan_id: str):
    try:
        sid = uuid.UUID(scan_id)
        body = ConsolidatedPromptRequest.model_validate(request.get_json(silent=True) or {})
    except (ValueError, ValidationError) as exc:
        return jsonify({"error": f"Invalid prompt request: {exc}"}), 400

    with db_session() as db:
        repo = ScanRepository(db)
        scan = repo.get_scan(sid, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Scan not found"}), 404
        if scan.mode != "deep":
            return jsonify({"error": "Repair prompts require a deep scan."}), 409
        issues = repo.list_issues(scan.id)
        selected = [
            _serialize_issue(i)
            for i in issues
            if (not body.issue_ids or str(i.id) in body.issue_ids)
            and i.status not in {"false_positive", "ignored", "fixed"}
        ]
        prompt = build_consolidated_fix_prompt(
            _serialize_scan_summary(scan),
            selected,
            assistant_target=body.assistant_target,
        )
        return jsonify({"prompt": prompt, "issue_count": len(selected)}), 200


@scans_bp.get("/scans/<scan_id>/export/<fmt>")
@require_auth
def export_scan(scan_id: str, fmt: str):
    if fmt not in {"json", "html", "pdf"}:
        return jsonify({"error": "Format must be json, html, or pdf"}), 400
    try:
        sid = uuid.UUID(scan_id)
    except ValueError:
        return jsonify({"error": "Invalid scan ID"}), 400

    with db_session() as db:
        repo = ScanRepository(db)
        scan = repo.get_scan(sid, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Scan not found"}), 404
        scan_dict = _serialize_scan_summary(scan)
        scan_dict["limitations"] = scan.limitations_json
        scan_dict["score_breakdown"] = scan.score_breakdown_json
        scan_dict["performance_summary"] = scan.performance_summary_json
        payload = {
            "scan": scan_dict,
            "pages": [_serialize_page(p) for p in repo.list_pages(scan.id)],
            "issues": [_serialize_issue(i) for i in repo.list_issues(scan.id)],
        }

    slug = f"ghostqa-report-{str(sid)[:8]}"
    if fmt == "json":
        return Response(
            export_report_json(payload),
            mimetype="application/json",
            headers={"Content-Disposition": f'attachment; filename="{slug}.json"'},
        )
    if fmt == "html":
        return Response(
            export_report_html(payload),
            mimetype="text/html",
            headers={
                "Content-Disposition": f'attachment; filename="{slug}.html"',
                "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:;",
            },
        )
    return Response(
        export_report_pdf(payload),
        mimetype="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{slug}.pdf"'},
    )


@scans_bp.patch("/issues/<issue_id>/status")
@require_auth
def update_issue_status(issue_id: str):
    try:
        iid = uuid.UUID(issue_id)
        body = IssueStatusUpdateRequest.model_validate(request.get_json(silent=True) or {})
    except (ValueError, ValidationError) as exc:
        return jsonify({"error": f"Invalid status update: {exc}"}), 400

    with db_session() as db:
        issue = db.get(Issue, iid)
        if not issue:
            return jsonify({"error": "Issue not found"}), 404
        scan = ScanRepository(db).get_scan(issue.scan_id, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Forbidden"}), 403

        issue.status = body.status
        db.flush()
        all_issues = [_serialize_issue(i) for i in ScanRepository(db).list_issues(scan.id)]
        new_score, new_breakdown = calculate_quality_score(all_issues)
        scan.quality_score = new_score
        scan.score_breakdown_json = new_breakdown
        scan.issues_count = sum(1 for i in all_issues if i["status"] == "open")
        scan.critical_count = sum(1 for i in all_issues if i["status"] == "open" and i["severity"] == "critical")
        db.flush()
        return jsonify({"issue": _serialize_issue(issue), "quality_score": new_score}), 200


@scans_bp.get("/issues/<issue_id>/prompt")
@require_auth
def get_issue_prompt(issue_id: str):
    target = request.args.get("target", "generic")
    if target not in ALLOWED_ASSISTANTS:
        return jsonify({"error": "Unsupported assistant target"}), 400
    try:
        iid = uuid.UUID(issue_id)
    except ValueError:
        return jsonify({"error": "Invalid issue ID"}), 400

    with db_session() as db:
        issue = db.get(Issue, iid)
        if not issue:
            return jsonify({"error": "Issue not found"}), 404
        scan = ScanRepository(db).get_scan(issue.scan_id, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Forbidden"}), 403
        if scan.mode != "deep":
            return jsonify({"error": "Repair prompts require a deep scan."}), 409
        prompt = build_issue_fix_prompt(_serialize_issue(issue), assistant_target=target)
        return jsonify({"prompt": prompt}), 200


@scans_bp.post("/issues/<issue_id>/ai-analyze")
@require_auth
@enforce_rate_limit("ai_analyze_issue", limit=30, window_seconds=300)
def ai_analyze_issue(issue_id: str):
    try:
        iid = uuid.UUID(issue_id)
        body = AIIssueAnalyzeRequest.model_validate(request.get_json(silent=True) or {})
    except (ValueError, ValidationError) as exc:
        return jsonify({"error": f"Invalid AI analysis request: {exc}"}), 400
    target = body.assistant_target

    with db_session() as db:
        issue = db.get(Issue, iid)
        if not issue:
            return jsonify({"error": "Issue not found"}), 404
        scan = ScanRepository(db).get_scan(issue.scan_id, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Forbidden"}), 403

        if scan.mode != "deep":
            return jsonify({"error": "Repair prompts require a deep scan."}), 409
        prov = AIProviderRepository(db).get_default_provider(g.current_user_id)
        if not prov:
            return jsonify({"error": "No AI provider configured. Add one in Settings -> AI Providers."}), 400

        api_key = decrypt_secret(prov.api_key_encrypted) if prov.api_key_encrypted else ""
        client = AIProviderClient(
            provider_type=prov.provider_type,
            base_url=prov.base_url,
            api_key=api_key,
            model_id=prov.model_id,
            vision_model_id=prov.vision_model_id,
            temperature=prov.temperature,
            max_tokens=prov.max_tokens,
            timeout_seconds=prov.timeout_seconds,
            max_retries=prov.max_retries,
            supports_vision=prov.supports_vision,
            supports_structured_output=prov.supports_structured_output,
        )

        shot_abs = None
        if issue.screenshot_id:
            shot = db.get(Screenshot, issue.screenshot_id)
            if shot:
                candidate = Path(get_settings().SCREENSHOT_STORAGE_DIR) / shot.file_path
                if candidate.exists():
                    shot_abs = str(candidate)

        issue_dict = _serialize_issue(issue)
        try:
            analysis, tok = analyze_single_issue_with_ai(
                client, issue_dict, assistant_target=target, screenshot_abs_path=shot_abs
            )
        except AIProviderError as exc:
            return jsonify({"error": str(exc)}), 502
        except Exception as exc:
            return jsonify({"error": f"AI analysis failed: {exc}"}), 502

        issue.ai_fix_prompt = analysis["enhanced_prompt"]
        ev = dict(issue.evidence_json or {})
        ev["ai_deep_dive"] = analysis
        issue.evidence_json = ev
        if tok > 0:
            prov.tokens_used_total += tok
            db.add(
                AIUsageLog(
                    user_id=g.current_user_id,
                    provider_id=prov.id,
                    scan_id=scan.id,
                    model_id=analysis.get("model", prov.model_id),
                    total_tokens=tok,
                    purpose="issue_deep_dive",
                )
            )
        db.flush()
        return jsonify({"analysis": analysis, "issue": _serialize_issue(issue)}), 200
