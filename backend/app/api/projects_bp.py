from __future__ import annotations

from datetime import datetime, timezone
import uuid
from flask import Blueprint, g, jsonify, request
from pydantic import ValidationError

from app.auth.security import require_auth
from app.config import get_settings
from app.extensions import db_session, decrypt_secret, encrypt_secret, mask_secret
from app.models.project import AuthProfile, Project
from app.repositories.project_repository import ProjectRepository
from app.repositories.scan_repository import ScanRepository
from app.scanner.browser.manager import BrowserSessionManager, perform_authenticated_login
from app.schemas.common import DEFAULT_DEVICES
from app.schemas.project import AuthProfileUpsertRequest, ProjectCreateRequest, ProjectUpdateRequest
from app.security.ssrf import URLValidationError, validate_url_for_ssrf

projects_bp = Blueprint("projects", __name__, url_prefix="/api/v1/projects")


def _serialize_auth_profile(ap: AuthProfile | None) -> dict | None:
    if not ap:
        return None
    return {
        "enabled": ap.enabled,
        "login_url": ap.login_url,
        "has_credentials": bool(ap.username_encrypted and ap.password_encrypted),
        "username_hint": mask_secret("user") if ap.username_encrypted else "",
        "username_selector": ap.username_selector,
        "password_selector": ap.password_selector,
        "submit_selector": ap.submit_selector,
        "success_indicator": ap.success_indicator,
        "allowed_paths": ap.allowed_paths_json,
        "session_ttl_minutes": ap.session_ttl_minutes,
        "last_status": ap.last_status,
        "last_verified_at": ap.last_verified_at.isoformat() if ap.last_verified_at else None,
    }


def _serialize_project(p: Project, latest_scan=None) -> dict:
    return {
        "id": str(p.id),
        "name": p.name,
        "base_url": p.base_url,
        "description": p.description,
        "default_devices": p.default_devices_json or DEFAULT_DEVICES,
        "custom_viewports": p.custom_viewports_json,
        "excluded_paths": p.excluded_paths_json,
        "ignored_regions": p.ignored_regions_json,
        "auth_profile": _serialize_auth_profile(p.auth_profile),
        "latest_scan": (
            {
                "id": str(latest_scan.id),
                "status": latest_scan.status,
                "mode": latest_scan.mode,
                "quality_score": latest_scan.quality_score,
                "issues_count": latest_scan.issues_count,
                "created_at": latest_scan.created_at.isoformat(),
            }
            if latest_scan
            else None
        ),
        "created_at": p.created_at.isoformat(),
        "updated_at": p.updated_at.isoformat(),
    }


@projects_bp.get("")
@require_auth
def list_projects():
    with db_session() as db:
        proj_repo = ProjectRepository(db)
        scan_repo = ScanRepository(db)
        projects = proj_repo.list_projects(g.current_user_id)
        out = []
        for p in projects:
            scans = scan_repo.list_scans(g.current_user_id, project_id=p.id, limit=1)
            out.append(_serialize_project(p, scans[0] if scans else None))
        return jsonify({"projects": out}), 200


@projects_bp.post("")
@require_auth
def create_project():
    try:
        body = ProjectCreateRequest.model_validate(request.get_json(silent=True) or {})
        safe_url = validate_url_for_ssrf(body.base_url)
    except ValidationError as exc:
        return jsonify({"error": "Invalid project payload", "details": exc.errors()}), 400
    except URLValidationError as exc:
        return jsonify({"error": str(exc)}), 400

    with db_session() as db:
        project = Project(
            user_id=g.current_user_id,
            name=body.name.strip(),
            base_url=safe_url,
            description=body.description.strip(),
            default_devices_json=DEFAULT_DEVICES,
            custom_viewports_json=[v.model_dump() for v in body.custom_viewports],
            excluded_paths_json=body.excluded_paths,
        )
        db.add(project)
        db.flush()
        return jsonify({"project": _serialize_project(project)}), 201


@projects_bp.get("/<project_id>")
@require_auth
def get_project(project_id: str):
    try:
        pid = uuid.UUID(project_id)
    except ValueError:
        return jsonify({"error": "Invalid project ID"}), 400

    with db_session() as db:
        proj = ProjectRepository(db).get_project(pid, g.current_user_id)
        if not proj:
            return jsonify({"error": "Project not found"}), 404
        scans = ScanRepository(db).list_scans(g.current_user_id, project_id=proj.id, limit=25)
        return jsonify(
            {
                "project": _serialize_project(proj, scans[0] if scans else None),
                "scans": [
                    {
                        "id": str(s.id),
                        "target_url": s.target_url,
                        "mode": s.mode,
                        "status": s.status,
                        "quality_score": s.quality_score,
                        "issues_count": s.issues_count,
                        "critical_count": s.critical_count,
                        "pages_tested": s.pages_tested,
                        "created_at": s.created_at.isoformat(),
                        "completed_at": s.completed_at.isoformat() if s.completed_at else None,
                    }
                    for s in scans
                ],
            }
        ), 200


@projects_bp.patch("/<project_id>")
@require_auth
def update_project(project_id: str):
    try:
        pid = uuid.UUID(project_id)
        body = ProjectUpdateRequest.model_validate(request.get_json(silent=True) or {})
    except (ValueError, ValidationError) as exc:
        return jsonify({"error": f"Invalid update request: {exc}"}), 400

    with db_session() as db:
        proj = ProjectRepository(db).get_project(pid, g.current_user_id)
        if not proj:
            return jsonify({"error": "Project not found"}), 404
        if body.name is not None:
            proj.name = body.name.strip()
        if body.description is not None:
            proj.description = body.description.strip()
        if body.excluded_paths is not None:
            proj.excluded_paths_json = body.excluded_paths
        if body.custom_viewports is not None:
            proj.custom_viewports_json = [v.model_dump() for v in body.custom_viewports]
        if body.ignored_regions is not None:
            proj.ignored_regions_json = [r.model_dump() for r in body.ignored_regions]
        db.flush()
        return jsonify({"project": _serialize_project(proj)}), 200


@projects_bp.put("/<project_id>/auth-profile")
@require_auth
def upsert_auth_profile(project_id: str):
    try:
        pid = uuid.UUID(project_id)
        body = AuthProfileUpsertRequest.model_validate(request.get_json(silent=True) or {})
        safe_login_url = validate_url_for_ssrf(body.login_url)
    except (ValueError, ValidationError) as exc:
        return jsonify({"error": f"Invalid auth profile: {exc}"}), 400
    except URLValidationError as exc:
        return jsonify({"error": str(exc)}), 400

    with db_session() as db:
        repo = ProjectRepository(db)
        proj = repo.get_project(pid, g.current_user_id)
        if not proj:
            return jsonify({"error": "Project not found"}), 404

        prof = repo.get_auth_profile(proj.id)
        if not prof:
            if not body.username.strip() or not body.password:
                return jsonify({"error": "Both username and password are required when creating an auth profile."}), 400
            prof = AuthProfile(project_id=proj.id)
            db.add(prof)

        prof.enabled = body.enabled
        prof.login_url = safe_login_url
        if body.username.strip():
            prof.username_encrypted = encrypt_secret(body.username.strip())
        if body.password:
            prof.password_encrypted = encrypt_secret(body.password)
        prof.username_selector = body.username_selector.strip()
        prof.password_selector = body.password_selector.strip()
        prof.submit_selector = body.submit_selector.strip()
        prof.success_indicator = body.success_indicator.strip()
        prof.allowed_paths_json = body.allowed_paths
        prof.session_ttl_minutes = body.session_ttl_minutes
        prof.last_status = "configured"
        db.flush()
        return jsonify({"auth_profile": _serialize_auth_profile(prof)}), 200


@projects_bp.post("/<project_id>/auth-profile/test")
@require_auth
def test_auth_profile(project_id: str):
    try:
        pid = uuid.UUID(project_id)
    except ValueError:
        return jsonify({"error": "Invalid project ID"}), 400

    with db_session() as db:
        repo = ProjectRepository(db)
        proj = repo.get_project(pid, g.current_user_id)
        if not proj:
            return jsonify({"error": "Project not found"}), 404
        prof = repo.get_auth_profile(proj.id)
        if not prof or not prof.login_url or not prof.username_encrypted or not prof.password_encrypted:
            return jsonify({"error": "No complete authentication profile configured for this project."}), 400

        login_url = prof.login_url
        username = decrypt_secret(prof.username_encrypted)
        password = decrypt_secret(prof.password_encrypted)
        u_sel = prof.username_selector
        p_sel = prof.password_selector
        sub_sel = prof.submit_selector
        ind = prof.success_indicator

    settings = get_settings()
    manager = BrowserSessionManager(allow_local=settings.ALLOW_LOCAL_TESTING)
    with manager.open_browser() as browser:
        with manager.isolated_context(browser, 1440, 900, False) as ctx:
            ok, message = perform_authenticated_login(
                ctx,
                login_url=login_url,
                username=username,
                password=password,
                username_selector=u_sel,
                password_selector=p_sel,
                submit_selector=sub_sel,
                success_indicator=ind,
                allow_local=settings.ALLOW_LOCAL_TESTING,
            )

    with db_session() as db:
        prof = ProjectRepository(db).get_auth_profile(pid)
        if prof:
            prof.last_status = "verified" if ok else "failed"
            prof.last_verified_at = datetime.now(timezone.utc)
            db.flush()
            serialized = _serialize_auth_profile(prof)
        else:
            serialized = None

    return jsonify({"ok": ok, "message": message, "auth_profile": serialized}), (200 if ok else 400)


@projects_bp.delete("/<project_id>")
@require_auth
def delete_project(project_id: str):
    try:
        pid = uuid.UUID(project_id)
    except ValueError:
        return jsonify({"error": "Invalid project ID"}), 400

    with db_session() as db:
        proj = ProjectRepository(db).get_project(pid, g.current_user_id)
        if not proj:
            return jsonify({"error": "Project not found"}), 404
        db.delete(proj)
        return jsonify({"deleted": True}), 200
