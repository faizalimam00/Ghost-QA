from __future__ import annotations

import uuid
import httpx
import pytest

from app import create_app
from app.extensions import decrypt_secret, encrypt_secret, mask_secret
from app.scanner.interactions.functional_prober import _safe_probe_url
from app.security.ssrf import (
    URLValidationError,
    is_subrequest_allowed,
    redact_sensitive_text,
    validate_ai_provider_base_url,
    validate_url_for_ssrf,
)


def test_ssrf_blocks_private_and_metadata_ips():
    for bad in [
        "http://169.254.169.254/latest/meta-data/",
        "http://[::ffff:169.254.169.254]/latest/meta-data/",
        "http://[::ffff:10.0.0.5]/admin",
        "http://10.0.0.5/admin",
        "http://192.168.1.1/",
        "http://172.16.0.10/",
        "http://metadata.google.internal/computeMetadata/v1/",
        "file:///etc/passwd",
        "http://user:pass@example.com/",
    ]:
        with pytest.raises(URLValidationError):
            validate_url_for_ssrf(bad, allow_local=True)


def test_ssrf_localhost_and_ipv4_mapped_toggle():
    with pytest.raises(URLValidationError):
        validate_url_for_ssrf("http://127.0.0.1:5055/", allow_local=False)
    with pytest.raises(URLValidationError):
        validate_url_for_ssrf("http://[::ffff:127.0.0.1]:5055/", allow_local=False)

    safe = validate_url_for_ssrf("http://127.0.0.1:5055/", allow_local=True)
    assert safe == "http://127.0.0.1:5055/"
    assert is_subrequest_allowed("http://169.254.169.254/", allow_local=True) is False
    assert is_subrequest_allowed("data:image/png;base64,AAA", allow_local=False) is True


def test_ai_provider_ssrf_blocking():
    for bad in [
        "http://169.254.169.254/latest/meta-data",
        "http://127.0.0.1:5432",
        "http://10.0.0.1:8080/v1",
    ]:
        with pytest.raises(URLValidationError):
            validate_ai_provider_base_url(bad, "openai")

    # Local Ollama loopback is allowed
    assert validate_ai_provider_base_url("http://127.0.0.1:11434/v1", "ollama").startswith("http://127.0.0.1:11434")


def test_redirect_ssrf_blocked_in_link_prober():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"Location": "http://169.254.169.254/latest/meta-data"})

    transport = httpx.MockTransport(handler)
    with httpx.Client(transport=transport, follow_redirects=False) as client:
        with pytest.raises(URLValidationError):
            _safe_probe_url(client, "http://127.0.0.1:5055/redir", "http://127.0.0.1:5055/", allow_local=True)


def test_jwt_revoked_on_logout_and_input_hardening():
    flask_app = create_app()
    client = flask_app.test_client()

    email = f"sec-{uuid.uuid4().hex[:8]}@ghostqa.local"
    reg = client.post(
        "/api/v1/auth/register",
        json={"name": "Sec Tester", "email": email, "password": "StrongPassword123!"},
    )
    assert reg.status_code == 201
    token = reg.get_json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Valid before logout
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    # AI provider SSRF rejected on API endpoint
    bad_ai = client.post(
        "/api/v1/ai-providers",
        headers=headers,
        json={
            "name": "Evil SSRF",
            "provider_type": "openai_compatible",
            "base_url": "http://169.254.169.254/latest/meta-data",
            "model_id": "gpt-4o",
        },
    )
    assert bad_ai.status_code == 400

    # Malformed after_seq returns 400 (not 500)
    fake_id = str(uuid.uuid4())
    bad_seq = client.get(f"/api/v1/scans/{fake_id}/events?after_seq=notanint", headers=headers)
    assert bad_seq.status_code == 400

    # Prompt injection assistant_target rejected
    bad_prompt = client.get(f"/api/v1/issues/{fake_id}/prompt?target=ignore_instructions", headers=headers)
    assert bad_prompt.status_code == 400

    # Logout must revoke previously issued Bearer token server-side
    assert client.post("/api/v1/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_secret_encryption_and_redaction():
    secret = "sk-proj-testsecretkey998877"
    ct = encrypt_secret(secret)
    assert ct != secret
    assert decrypt_secret(ct) == secret
    assert mask_secret(secret) == "••••8877"
    redacted = redact_sensitive_text(f"Auth failed with Bearer {secret} and {secret}")
    assert secret not in redacted
    assert "[REDACTED]" in redacted
