from __future__ import annotations

import logging
import os
import signal
import socket
import sys
import time

# Ensure backend/ is on sys.path when executed directly
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from app.config import get_settings
from app.extensions import db_session
from app.models.scan import Scan, ScanJob
from app.repositories.scan_repository import ScanRepository
from app.workers.scan_runner import execute_scan_job, utcnow

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("ghostqa.worker")

_RUNNING = True


def _handle_signal(signum, frame) -> None:
    global _RUNNING
    logger.info("Worker received signal %s; finishing active scan then exiting...", signum)
    _RUNNING = False


def run_worker_loop(once: bool = False) -> None:
    settings = get_settings()
    worker_id = f"{socket.gethostname()}-{os.getpid()}"
    logger.info("GhostQA browser worker '%s' started (poll=%.1fs)", worker_id, settings.WORKER_POLL_INTERVAL_SECONDS)

    while _RUNNING:
        claimed_scan_id = None
        claimed_job_id = None
        try:
            with db_session() as db:
                repo = ScanRepository(db)
                job = repo.claim_next_job(worker_id=worker_id, lease_seconds=settings.WORKER_LEASE_SECONDS)
                if job:
                    claimed_scan_id = job.scan_id
                    claimed_job_id = job.id
        except Exception as exc:
            logger.exception("Error polling PostgreSQL job queue: %s", exc)
            time.sleep(settings.WORKER_POLL_INTERVAL_SECONDS)
            if once:
                break
            continue

        if claimed_scan_id and claimed_job_id:
            logger.info("Claimed scan job %s for scan %s", claimed_job_id, claimed_scan_id)
            try:
                execute_scan_job(claimed_scan_id, claimed_job_id, worker_id)
            except Exception as exc:
                logger.exception("Unhandled error in scan %s: %s", claimed_scan_id, exc)
                with db_session() as db:
                    s = db.get(Scan, claimed_scan_id)
                    j = db.get(ScanJob, claimed_job_id)
                    if s:
                        s.status = "failed"
                        s.error_message = str(exc)[:500]
                        s.completed_at = utcnow()
                        ScanRepository(db).append_event(s.id, "scan_failed", f"Worker error: {str(exc)[:200]}")
                    if j:
                        j.status = "failed"
                        j.last_error = str(exc)[:500]
                        j.lease_owner = None
            if once:
                break
        else:
            if once:
                break
            time.sleep(settings.WORKER_POLL_INTERVAL_SECONDS)


if __name__ == "__main__":
    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)
    run_worker_loop(once="--once" in sys.argv)
