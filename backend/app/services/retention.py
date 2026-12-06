from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import select

from app.config import get_settings
from app.extensions import db_session
from app.models.page import Screenshot


def cleanup_expired_screenshots() -> int:
    settings = get_settings()
    cutoff = datetime.now(timezone.utc) - timedelta(days=settings.SCREENSHOT_RETENTION_DAYS)
    root = Path(settings.SCREENSHOT_STORAGE_DIR)
    removed = 0

    with db_session() as db:
        expired = list(db.scalars(select(Screenshot).where(Screenshot.created_at < cutoff)).all())
        for shot in expired:
            fpath = root / shot.file_path
            if fpath.exists():
                try:
                    fpath.unlink()
                except OSError:
                    pass
            db.delete(shot)
            removed += 1
    return removed
