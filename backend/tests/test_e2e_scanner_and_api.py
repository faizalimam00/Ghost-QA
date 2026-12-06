from __future__ import annotations

import threading
import time
import uuid

import pytest
from werkzeug.serving import make_server

from app import create_app
from app.extensions import db_session
from app.models.scan import ScanJob
from app.repositories.scan_repository import ScanRepository
from app.workers.scan_runner import execute_scan_job
from fixtures.server import app as fixture_app


@pytest.fixture(scope="module")
def fixture_server_url():
    server = make_server("127.0.0.1", 0, fixture_app)
    port = server.server_port
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    time.sleep(0.2)
    yield f"http://127.0.0.1:{port}"
    server.shutdown()


def test_full_scan_pipeline_buggy_vs_healthy_and_exports(fixture_server_url):
    flask_app = create_app()
    client = flask_app.test_client()

    email = f"qa-{uuid.uuid4().hex[:8]}@ghostqa.local"
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={"name": "QA Tester", "email": email, "password": "StrongPassword123!"},
    )
    assert reg_resp.status_code == 201
    token = reg_resp.get_json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Create & run Quick Scan on buggy fixture
    scan_resp = client.post(
        "/api/v1/scans",
        headers=headers,
        json={
            "target_url": f"{fixture_server_url}/buggy/",
            "mode": "quick",
            "authorized_confirmed": True,
            "enable_ai_analysis": False,
        },
    )
    assert scan_resp.status_code == 201
    buggy_scan_id = scan_resp.get_json()["scan"]["id"]

    with db_session() as db:
        job = db.query(ScanJob).filter(ScanJob.scan_id == uuid.UUID(buggy_scan_id)).one()
        job_id = job.id
        job.status = "running"
        job.lease_owner = "pytest-worker"

    execute_scan_job(uuid.UUID(buggy_scan_id), job_id, "pytest-worker")

    detail_resp = client.get(f"/api/v1/scans/{buggy_scan_id}", headers=headers)
    assert detail_resp.status_code == 200
    buggy_detail = detail_resp.get_json()["scan"]
    assert buggy_detail["status"] == "completed"
    assert buggy_detail["issues_count"] >= 6
    assert buggy_detail["quality_score"] < 85
    assert len(buggy_detail["screenshots"]) >= 2

    # Verify screenshot retrieval & auth protection
    shot_id = buggy_detail["screenshots"][0]["id"]
    anon_client = flask_app.test_client()
    assert anon_client.get(f"/api/v1/screenshots/{shot_id}").status_code == 401
    shot_resp = client.get(f"/api/v1/screenshots/{shot_id}", headers=headers)
    assert shot_resp.status_code == 200
    assert shot_resp.data.startswith(b"\x89PNG")

    # Verify exports (JSON, HTML, PDF)
    assert client.get(f"/api/v1/scans/{buggy_scan_id}/export/json", headers=headers).status_code == 200
    html_exp = client.get(f"/api/v1/scans/{buggy_scan_id}/export/html", headers=headers)
    assert html_exp.status_code == 200
    assert b"GhostQA" in html_exp.data
    pdf_exp = client.get(f"/api/v1/scans/{buggy_scan_id}/export/pdf", headers=headers)
    assert pdf_exp.status_code == 200
    assert pdf_exp.data.startswith(b"%PDF")

    # 2. Run Quick Scan on healthy fixture (measure low false positives)
    healthy_resp = client.post(
        "/api/v1/scans",
        headers=headers,
        json={
            "target_url": f"{fixture_server_url}/healthy/",
            "mode": "quick",
            "authorized_confirmed": True,
            "enable_ai_analysis": False,
        },
    )
    assert healthy_resp.status_code == 201
    healthy_scan_id = healthy_resp.get_json()["scan"]["id"]

    with db_session() as db:
        hjob = db.query(ScanJob).filter(ScanJob.scan_id == uuid.UUID(healthy_scan_id)).one()
        hjob_id = hjob.id
        hjob.status = "running"
        hjob.lease_owner = "pytest-worker"

    execute_scan_job(uuid.UUID(healthy_scan_id), hjob_id, "pytest-worker")

    hdetail = client.get(f"/api/v1/scans/{healthy_scan_id}", headers=headers).get_json()["scan"]
    assert hdetail["status"] == "completed"
    assert hdetail["quality_score"] >= 90
    assert hdetail["critical_count"] == 0

    # 3. User Journey Test against buggy pricing & FAQ
    journey_resp = client.post(
        "/api/v1/scans",
        headers=headers,
        json={
            "target_url": f"{fixture_server_url}/buggy/pricing",
            "mode": "journey",
            "journey_prompt": "Click Yearly then open /buggy/faq and check mobile",
            "authorized_confirmed": True,
            "enable_ai_analysis": False,
        },
    )
    assert journey_resp.status_code == 201
    j_id = journey_resp.get_json()["scan"]["id"]
    with db_session() as db:
        jjob = db.query(ScanJob).filter(ScanJob.scan_id == uuid.UUID(j_id)).one()
        jjob_id = jjob.id
        jjob.status = "running"
        jjob.lease_owner = "pytest-worker"
    execute_scan_job(uuid.UUID(j_id), jjob_id, "pytest-worker")
    jdetail = client.get(f"/api/v1/scans/{j_id}", headers=headers).get_json()["scan"]
    assert jdetail["status"] == "completed"
    assert len(jdetail["journey_results"]) >= 2

    # 4. Rescan & regression comparison
    rescan_resp = client.post(f"/api/v1/scans/{buggy_scan_id}/rescan", headers=headers)
    assert rescan_resp.status_code == 201
    rescan_id = rescan_resp.get_json()["scan"]["id"]
    with db_session() as db:
        rjob = db.query(ScanJob).filter(ScanJob.scan_id == uuid.UUID(rescan_id)).one()
        rjob_id = rjob.id
        rjob.status = "running"
        rjob.lease_owner = "pytest-worker"
    execute_scan_job(uuid.UUID(rescan_id), rjob_id, "pytest-worker")

    cmp_resp = client.get(f"/api/v1/scans/{rescan_id}/compare/{buggy_scan_id}", headers=headers)
    assert cmp_resp.status_code == 200
    cmp_data = cmp_resp.get_json()["comparison"]
    assert "screenshot_diffs" in cmp_data
    assert len(cmp_data["screenshot_diffs"]) >= 1
