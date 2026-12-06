from __future__ import annotations

import uuid
from datetime import datetime, timezone

from flask import Blueprint, g, jsonify, request
from pydantic import ValidationError

from app.ai.providers.client import PROVIDER_DEFAULT_BASE_URLS, AIProviderClient, AIProviderError
from app.auth.security import require_auth
from app.extensions import db_session, decrypt_secret, encrypt_secret, mask_secret
from app.models.ai_provider import AIProviderConfig
from app.repositories.ai_provider_repository import AIProviderRepository
from app.schemas.ai_provider import AIProviderCreateRequest, AIProviderUpdateRequest
from app.security.ssrf import URLValidationError, redact_sensitive_text, validate_ai_provider_base_url

ai_providers_bp = Blueprint("ai_providers", __name__, url_prefix="/api/v1/ai-providers")


def _serialize_provider(p: AIProviderConfig) -> dict:
    return {
        "id": str(p.id),
        "name": p.name,
        "provider_type": p.provider_type,
        "base_url": p.base_url,
        "key_hint": p.key_hint,
        "has_api_key": bool(p.api_key_encrypted),
        "model_id": p.model_id,
        "vision_model_id": p.vision_model_id,
        "temperature": p.temperature,
        "max_tokens": p.max_tokens,
        "timeout_seconds": p.timeout_seconds,
        "max_retries": p.max_retries,
        "supports_vision": p.supports_vision,
        "supports_structured_output": p.supports_structured_output,
        "is_default": p.is_default,
        "scan_token_limit": p.scan_token_limit,
        "tokens_used_total": p.tokens_used_total,
        "last_status": p.last_status,
        "last_tested_at": p.last_tested_at.isoformat() if p.last_tested_at else None,
        "last_error": redact_sensitive_text(p.last_error or ""),
        "created_at": p.created_at.isoformat(),
    }


def _to_client(p: AIProviderConfig) -> AIProviderClient:
    api_key = decrypt_secret(p.api_key_encrypted) if p.api_key_encrypted else ""
    return AIProviderClient(
        provider_type=p.provider_type,
        base_url=p.base_url,
        api_key=api_key,
        model_id=p.model_id,
        vision_model_id=p.vision_model_id,
        temperature=p.temperature,
        max_tokens=p.max_tokens,
        timeout_seconds=p.timeout_seconds,
        max_retries=p.max_retries,
        supports_vision=p.supports_vision,
        supports_structured_output=p.supports_structured_output,
    )


@ai_providers_bp.get("")
@require_auth
def list_providers():
    with db_session() as db:
        repo = AIProviderRepository(db)
        providers = repo.list_providers(g.current_user_id)
        logs = repo.list_usage_logs(g.current_user_id, limit=30)
        return jsonify(
            {
                "providers": [_serialize_provider(p) for p in providers],
                "usage_logs": [
                    {
                        "id": str(u.id),
                        "provider_id": str(u.provider_id),
                        "scan_id": str(u.scan_id) if u.scan_id else None,
                        "model_id": u.model_id,
                        "total_tokens": u.total_tokens,
                        "purpose": u.purpose,
                        "created_at": u.created_at.isoformat(),
                    }
                    for u in logs
                ],
                "presets": PROVIDER_DEFAULT_BASE_URLS,
            }
        ), 200


@ai_providers_bp.post("")
@require_auth
def create_provider():
    try:
        body = AIProviderCreateRequest.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": "Invalid AI provider configuration", "details": exc.errors()}), 400

    base_url = (body.base_url or PROVIDER_DEFAULT_BASE_URLS.get(body.provider_type, "")).strip()
    try:
        base_url = validate_ai_provider_base_url(base_url, body.provider_type).rstrip("/")
    except URLValidationError as exc:
        return jsonify({"error": f"Blocked AI provider base URL: {exc}"}), 400

    with db_session() as db:
        repo = AIProviderRepository(db)
        existing = repo.list_providers(g.current_user_id)
        make_default = body.is_default or len(existing) == 0
        if make_default:
            repo.clear_default_flag(g.current_user_id)

        cfg = AIProviderConfig(
            user_id=g.current_user_id,
            name=body.name.strip(),
            provider_type=body.provider_type,
            base_url=base_url,
            api_key_encrypted=encrypt_secret(body.api_key) if body.api_key else "",
            key_hint=mask_secret(body.api_key) if body.api_key else "",
            model_id=body.model_id.strip(),
            vision_model_id=body.vision_model_id.strip(),
            temperature=body.temperature,
            max_tokens=body.max_tokens,
            timeout_seconds=body.timeout_seconds,
            max_retries=body.max_retries,
            supports_vision=body.supports_vision,
            supports_structured_output=body.supports_structured_output,
            is_default=make_default,
            scan_token_limit=body.scan_token_limit,
        )
        db.add(cfg)
        db.flush()
        return jsonify({"provider": _serialize_provider(cfg)}), 201


@ai_providers_bp.patch("/<provider_id>")
@require_auth
def update_provider(provider_id: str):
    try:
        pid = uuid.UUID(provider_id)
        body = AIProviderUpdateRequest.model_validate(request.get_json(silent=True) or {})
    except (ValueError, ValidationError) as exc:
        return jsonify({"error": f"Invalid provider update: {exc}"}), 400

    with db_session() as db:
        repo = AIProviderRepository(db)
        cfg = repo.get_provider(pid, g.current_user_id)
        if not cfg:
            return jsonify({"error": "AI provider not found"}), 404

        if body.is_default:
            repo.clear_default_flag(g.current_user_id)
            cfg.is_default = True
        elif body.is_default is False:
            cfg.is_default = False

        if body.name is not None:
            cfg.name = body.name.strip()
        next_type = body.provider_type if body.provider_type is not None else cfg.provider_type
        if body.base_url is not None or body.provider_type is not None:
            candidate_url = (body.base_url.strip() if body.base_url is not None else cfg.base_url)
            try:
                cfg.base_url = validate_ai_provider_base_url(candidate_url, next_type).rstrip("/")
            except URLValidationError as exc:
                return jsonify({"error": f"Blocked AI provider base URL: {exc}"}), 400
        if body.provider_type is not None:
            cfg.provider_type = body.provider_type
        if body.api_key is not None and body.api_key != "":
            cfg.api_key_encrypted = encrypt_secret(body.api_key)
            cfg.key_hint = mask_secret(body.api_key)
        if body.model_id is not None:
            cfg.model_id = body.model_id.strip()
        if body.vision_model_id is not None:
            cfg.vision_model_id = body.vision_model_id.strip()
        if body.temperature is not None:
            cfg.temperature = body.temperature
        if body.max_tokens is not None:
            cfg.max_tokens = body.max_tokens
        if body.timeout_seconds is not None:
            cfg.timeout_seconds = body.timeout_seconds
        if body.max_retries is not None:
            cfg.max_retries = int(body.max_retries)
        if body.supports_vision is not None:
            cfg.supports_vision = body.supports_vision
        if body.supports_structured_output is not None:
            cfg.supports_structured_output = body.supports_structured_output
        if body.scan_token_limit is not None:
            cfg.scan_token_limit = body.scan_token_limit

        db.flush()
        return jsonify({"provider": _serialize_provider(cfg)}), 200


@ai_providers_bp.delete("/<provider_id>")
@require_auth
def delete_provider(provider_id: str):
    try:
        pid = uuid.UUID(provider_id)
    except ValueError:
        return jsonify({"error": "Invalid provider ID"}), 400

    with db_session() as db:
        cfg = AIProviderRepository(db).get_provider(pid, g.current_user_id)
        if not cfg:
            return jsonify({"error": "AI provider not found"}), 404
        db.delete(cfg)
        return jsonify({"deleted": True}), 200


@ai_providers_bp.post("/<provider_id>/set-default")
@require_auth
def set_default_provider(provider_id: str):
    try:
        pid = uuid.UUID(provider_id)
    except ValueError:
        return jsonify({"error": "Invalid provider ID"}), 400

    with db_session() as db:
        repo = AIProviderRepository(db)
        cfg = repo.get_provider(pid, g.current_user_id)
        if not cfg:
            return jsonify({"error": "AI provider not found"}), 404
        repo.clear_default_flag(g.current_user_id)
        cfg.is_default = True
        db.flush()
        return jsonify({"provider": _serialize_provider(cfg)}), 200


@ai_providers_bp.post("/<provider_id>/test")
@require_auth
def test_provider(provider_id: str):
    try:
        pid = uuid.UUID(provider_id)
    except ValueError:
        return jsonify({"error": "Invalid provider ID"}), 400

    with db_session() as db:
        cfg = AIProviderRepository(db).get_provider(pid, g.current_user_id)
        if not cfg:
            return jsonify({"error": "AI provider not found"}), 404
        client = _to_client(cfg)
        try:
            result = client.test_connection()
            cfg.last_status = "connected"
            cfg.last_error = ""
            cfg.last_tested_at = datetime.now(timezone.utc)
            db.flush()
            return jsonify({"ok": True, "result": result, "provider": _serialize_provider(cfg)}), 200
        except AIProviderError as exc:
            cfg.last_status = "error"
            cfg.last_error = str(exc)[:400]
            cfg.last_tested_at = datetime.now(timezone.utc)
            db.flush()
            return jsonify({"ok": False, "error": cfg.last_error, "provider": _serialize_provider(cfg)}), 400


@ai_providers_bp.post("/<provider_id>/models")
@require_auth
def fetch_provider_models(provider_id: str):
    try:
        pid = uuid.UUID(provider_id)
    except ValueError:
        return jsonify({"error": "Invalid provider ID"}), 400

    with db_session() as db:
        cfg = AIProviderRepository(db).get_provider(pid, g.current_user_id)
        if not cfg:
            return jsonify({"error": "AI provider not found"}), 404
        client = _to_client(cfg)
        try:
            models = client.list_models()
            return jsonify({"models": models}), 200
        except AIProviderError as exc:
            return jsonify({"error": str(exc)}), 400
