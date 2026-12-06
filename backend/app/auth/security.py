from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from functools import wraps
from typing import Callable

import bcrypt
import jwt
from flask import Request, g, jsonify, request

from app.config import get_settings
from app.extensions import db_session, rate_limiter
from app.models.user import User

ACCESS_COOKIE_NAME = "ghostqa_access_token"
CSRF_COOKIE_NAME = "ghostqa_csrf_token"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: uuid.UUID, email: str, token_version: int = 1) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "email": email,
        "ver": token_version,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=settings.JWT_EXPIRY_HOURS)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm="HS256")


def decode_access_token(token: str) -> dict | None:
    settings = get_settings()
    try:
        return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def extract_token_from_request(req: Request) -> tuple[str | None, bool]:
    auth_header = req.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip(), False
    cookie_token = req.cookies.get(ACCESS_COOKIE_NAME)
    if cookie_token:
        return cookie_token, True
    return None, False


def generate_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def set_auth_cookies(response, token: str, csrf_token: str) -> None:
    settings = get_settings()
    max_age = settings.JWT_EXPIRY_HOURS * 3600
    response.set_cookie(
        ACCESS_COOKIE_NAME,
        token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="Lax",
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        CSRF_COOKIE_NAME,
        csrf_token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite="Lax",
        max_age=max_age,
        path="/",
    )


def clear_auth_cookies(response) -> None:
    response.delete_cookie(ACCESS_COOKIE_NAME, path="/")
    response.delete_cookie(CSRF_COOKIE_NAME, path="/")


def require_auth(fn: Callable):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        token, from_cookie = extract_token_from_request(request)
        if not token:
            return jsonify({"error": "Authentication required"}), 401

        payload = decode_access_token(token)
        if not payload or "sub" not in payload:
            return jsonify({"error": "Invalid or expired session"}), 401

        # CSRF check on state-changing requests authenticated via cookie
        if from_cookie and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME, "")
            csrf_header = request.headers.get("X-CSRF-Token", "")
            if not csrf_cookie or not csrf_header or not secrets.compare_digest(csrf_cookie, csrf_header):
                return jsonify({"error": "Invalid or missing CSRF token"}), 403

        try:
            user_uuid = uuid.UUID(payload["sub"])
        except ValueError:
            return jsonify({"error": "Invalid session subject"}), 401

        with db_session() as db:
            user = db.get(User, user_uuid)
            if not user:
                return jsonify({"error": "User account not found"}), 401
            if payload.get("ver") != user.token_version:
                return jsonify({"error": "Session has been revoked"}), 401
            g.current_user_id = user.id
            g.current_user_email = user.email
            g.current_user_name = user.name

        return fn(*args, **kwargs)

    return wrapper


def enforce_rate_limit(scope: str, limit: int, window_seconds: int):
    def decorator(fn: Callable):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            identity = getattr(g, "current_user_id", None) or request.remote_addr or "unknown"
            key = f"{scope}:{identity}"
            allowed, retry_after = rate_limiter.allow(key, limit=limit, window_seconds=window_seconds)
            if not allowed:
                resp = jsonify({"error": "Rate limit exceeded. Please retry shortly.", "retry_after": retry_after})
                resp.headers["Retry-After"] = str(retry_after)
                return resp, 429
            return fn(*args, **kwargs)

        return wrapper

    return decorator
