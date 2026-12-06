from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.issue import Issue
from app.models.page import ScanPage, Screenshot
from app.models.scan import Scan, ScanEvent, ScanJob


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ScanRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_scan(self, scan_id: uuid.UUID, user_id: uuid.UUID | None = None) -> Scan | None:
        stmt = select(Scan).where(Scan.id == scan_id)
        if user_id is not None:
            stmt = stmt.where(Scan.user_id == user_id)
        return self.db.scalar(stmt)

    def list_scans(self, user_id: uuid.UUID, project_id: uuid.UUID | None = None, limit: int = 50) -> list[Scan]:
        stmt = select(Scan).where(Scan.user_id == user_id)
        if project_id is not None:
            stmt = stmt.where(Scan.project_id == project_id)
        stmt = stmt.order_by(Scan.created_at.desc()).limit(limit)
        return list(self.db.scalars(stmt).all())

    def create_scan_with_job(self, scan: Scan, priority: int = 0) -> Scan:
        self.db.add(scan)
        self.db.flush()
        job = ScanJob(scan_id=scan.id, status="queued", priority=priority)
        self.db.add(job)
        self.db.flush()
        return scan

    def append_event(self, scan_id: uuid.UUID, event_type: str, message: str, payload: dict | None = None) -> ScanEvent:
        max_seq = self.db.scalar(select(func.coalesce(func.max(ScanEvent.seq), 0)).where(ScanEvent.scan_id == scan_id))
        event = ScanEvent(
            scan_id=scan_id,
            seq=int(max_seq or 0) + 1,
            event_type=event_type,
            message=message[:512],
            payload_json=payload or {},
        )
        self.db.add(event)
        self.db.flush()
        return event

    def get_events_after(self, scan_id: uuid.UUID, after_seq: int = 0, limit: int = 200) -> list[ScanEvent]:
        stmt = (
            select(ScanEvent)
            .where(ScanEvent.scan_id == scan_id, ScanEvent.seq > after_seq)
            .order_by(ScanEvent.seq.asc())
            .limit(limit)
        )
        return list(self.db.scalars(stmt).all())

    def request_cancel(self, scan_id: uuid.UUID, user_id: uuid.UUID) -> Scan | None:
        scan = self.get_scan(scan_id, user_id=user_id)
        if not scan:
            return None
        if scan.status in {"completed", "failed", "cancelled"}:
            return scan
        scan.cancel_requested = True
        if scan.status == "queued":
            scan.status = "cancelled"
            scan.completed_at = utcnow()
            self.db.execute(
                update(ScanJob)
                .where(ScanJob.scan_id == scan.id)
                .values(status="cancelled", lease_owner=None, lease_expires_at=None, updated_at=utcnow())
            )
            self.append_event(scan.id, "scan_cancelled", "Scan cancelled before starting.")
        else:
            self.db.execute(
                update(ScanJob)
                .where(ScanJob.scan_id == scan.id, ScanJob.status == "running")
                .values(status="cancelling", updated_at=utcnow())
            )
            self.append_event(scan.id, "cancel_requested", "Cancellation requested by user.")
        self.db.flush()
        return scan

    def claim_next_job(self, worker_id: str, lease_seconds: int = 90) -> ScanJob | None:
        now = utcnow()
        # First recover expired running leases
        self.db.execute(
            update(ScanJob)
            .where(
                ScanJob.status == "running",
                ScanJob.lease_expires_at < now,
                ScanJob.attempts < ScanJob.max_attempts,
            )
            .values(
                status="queued",
                lease_owner=None,
                lease_expires_at=None,
                last_error="Worker lease expired; requeued",
                updated_at=now,
            )
        )
        self.db.execute(
            update(ScanJob)
            .where(
                ScanJob.status == "running",
                ScanJob.lease_expires_at < now,
                ScanJob.attempts >= ScanJob.max_attempts,
            )
            .values(
                status="failed",
                lease_owner=None,
                lease_expires_at=None,
                last_error="Worker lease expired after max attempts",
                updated_at=now,
            )
        )

        stmt = (
            select(ScanJob)
            .where(ScanJob.status == "queued", ScanJob.available_at <= now)
            .order_by(ScanJob.priority.desc(), ScanJob.created_at.asc())
            .with_for_update(skip_locked=True)
            .limit(1)
        )
        job = self.db.scalar(stmt)
        if not job:
            return None

        job.status = "running"
        job.attempts += 1
        job.lease_owner = worker_id
        job.lease_expires_at = now + timedelta(seconds=lease_seconds)
        job.updated_at = now
        self.db.flush()
        return job

    def renew_lease(self, job_id: uuid.UUID, worker_id: str, lease_seconds: int = 90) -> bool:
        now = utcnow()
        res = self.db.execute(
            update(ScanJob)
            .where(
                ScanJob.id == job_id,
                ScanJob.lease_owner == worker_id,
                ScanJob.status.in_(["running", "cancelling"]),
            )
            .values(lease_expires_at=now + timedelta(seconds=lease_seconds), updated_at=now)
        )
        return (res.rowcount or 0) > 0

    def is_cancel_requested(self, scan_id: uuid.UUID) -> bool:
        flag = self.db.scalar(select(Scan.cancel_requested).where(Scan.id == scan_id))
        return bool(flag)

    def list_pages(self, scan_id: uuid.UUID) -> list[ScanPage]:
        return list(self.db.scalars(select(ScanPage).where(ScanPage.scan_id == scan_id).order_by(ScanPage.depth.asc(), ScanPage.created_at.asc())).all())

    def list_screenshots(self, scan_id: uuid.UUID) -> list[Screenshot]:
        return list(self.db.scalars(select(Screenshot).where(Screenshot.scan_id == scan_id).order_by(Screenshot.created_at.asc())).all())

    def list_issues(self, scan_id: uuid.UUID) -> list[Issue]:
        return list(self.db.scalars(select(Issue).where(Issue.scan_id == scan_id).order_by(Issue.created_at.asc())).all())
