from __future__ import annotations

import uuid
from flask import Blueprint, g, jsonify, request
from pydantic import ValidationError
from sqlalchemy import select

from app.auth.security import (
    clear_auth_cookies,
    create_access_token,
    enforce_rate_limit,
    generate_csrf_token,
    hash_password,
    require_auth,
    set_auth_cookies,
    verify_password,
)
from app.extensions import db_session
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest

auth_bp = Blueprint("auth", __name__, url_prefix="/api/v1/auth")


def _serialize_user(user: User) -> dict:
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "created_at": user.created_at.isoformat(),
    }


@auth_bp.post("/register")
@enforce_rate_limit("auth_register", limit=15, window_seconds=300)
def register():
    try:
        body = RegisterRequest.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": "Invalid registration input", "details": exc.errors(include_context=False, include_input=False)}), 400

    email = body.email.strip().lower()
    with db_session() as db:
        existing = db.scalar(select(User).where(User.email == email))
        if existing:
            return jsonify({"error": "An account with this email already exists."}), 409

        user = User(
            email=email,
            name=body.name.strip(),
            password_hash=hash_password(body.password),
        )
        db.add(user)
        db.flush()
        token = create_access_token(user.id, user.email, user.token_version)
        csrf_token = generate_csrf_token()
        user_data = _serialize_user(user)

    resp = jsonify({"user": user_data, "access_token": token, "csrf_token": csrf_token})
    set_auth_cookies(resp, token, csrf_token)
    return resp, 201


@auth_bp.post("/login")
@enforce_rate_limit("auth_login", limit=25, window_seconds=300)
def login():
    try:
        body = LoginRequest.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": "Invalid login input", "details": exc.errors(include_context=False, include_input=False)}), 400

    email = body.email.strip().lower()
    with db_session() as db:
        user = db.scalar(select(User).where(User.email == email))
        if not user or not verify_password(body.password, user.password_hash):
            return jsonify({"error": "Invalid email or password."}), 401
        token = create_access_token(user.id, user.email, user.token_version)
        csrf_token = generate_csrf_token()
        user_data = _serialize_user(user)

    resp = jsonify({"user": user_data, "access_token": token, "csrf_token": csrf_token})
    set_auth_cookies(resp, token, csrf_token)
    return resp, 200


@auth_bp.post("/logout")
def logout():
    from app.auth.security import decode_access_token, extract_token_from_request

    token, _ = extract_token_from_request(request)
    if token:
        payload = decode_access_token(token)
        if payload and "sub" in payload:
            try:
                uid = uuid.UUID(payload["sub"])
                with db_session() as db:
                    user = db.get(User, uid)
                    if user:
                        user.token_version += 1
            except ValueError:
                pass
    resp = jsonify({"ok": True})
    clear_auth_cookies(resp)
    return resp, 200


@auth_bp.get("/me")
@require_auth
def me():
    with db_session() as db:
        user = db.get(User, uuid.UUID(str(g.current_user_id)))
        if not user:
            return jsonify({"error": "User not found"}), 404
        return jsonify({"user": _serialize_user(user)}), 200


@auth_bp.get("/session")
def session_status():
    from app.auth.security import decode_access_token, extract_token_from_request

    token, _ = extract_token_from_request(request)
    if not token:
        return jsonify({"authenticated": False, "user": None}), 200
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        return jsonify({"authenticated": False, "user": None}), 200
    try:
        user_uuid = uuid.UUID(payload["sub"])
    except ValueError:
        return jsonify({"authenticated": False, "user": None}), 200

    with db_session() as db:
        user = db.get(User, user_uuid)
        if not user or payload.get("ver") != user.token_version:
            return jsonify({"authenticated": False, "user": None}), 200
        return jsonify({"authenticated": True, "user": _serialize_user(user)}), 200
