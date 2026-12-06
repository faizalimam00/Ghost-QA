from __future__ import annotations

import uuid
from pathlib import Path

from flask import Blueprint, g, jsonify, send_file

from app.auth.security import require_auth
from app.config import get_settings
from app.extensions import db_session
from app.models.page import Screenshot
from app.repositories.scan_repository import ScanRepository

screenshots_bp = Blueprint("screenshots", __name__, url_prefix="/api/v1/screenshots")


@screenshots_bp.get("/<screenshot_id>")
@require_auth
def get_screenshot(screenshot_id: str):
    try:
        sid = uuid.UUID(screenshot_id)
    except ValueError:
        return jsonify({"error": "Invalid screenshot ID"}), 400

    with db_session() as db:
        shot = db.get(Screenshot, sid)
        if not shot:
            return jsonify({"error": "Screenshot not found"}), 404
        scan = ScanRepository(db).get_scan(shot.scan_id, user_id=g.current_user_id)
        if not scan:
            return jsonify({"error": "Forbidden"}), 403
        rel_path = shot.file_path

    settings = get_settings()
    root = Path(settings.SCREENSHOT_STORAGE_DIR).resolve()
    target = (root / rel_path).resolve()
    if not str(target).startswith(str(root)) or not target.exists():
        return jsonify({"error": "Screenshot file missing"}), 404

    return send_file(target, mimetype="image/png", max_age=3600)
