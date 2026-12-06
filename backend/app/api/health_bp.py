from __future__ import annotations

from flask import Blueprint, jsonify
from sqlalchemy import text

from app.config import get_settings
from app.extensions import db_session

health_bp = Blueprint("health", __name__, url_prefix="/api/v1")


@health_bp.get("/health")
def health():
    db_ok = False
    try:
        with db_session() as db:
            db.execute(text("SELECT 1"))
            db_ok = True
    except Exception:
        db_ok = False

    settings = get_settings()
    return jsonify(
        {
            "status": "ok" if db_ok else "degraded",
            "database": "connected" if db_ok else "error",
            "allow_local_testing": settings.ALLOW_LOCAL_TESTING,
        }
    ), (200 if db_ok else 503)
