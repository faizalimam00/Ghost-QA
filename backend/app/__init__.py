from __future__ import annotations

from pathlib import Path
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from app.api.ai_providers_bp import ai_providers_bp
from app.api.auth_bp import auth_bp
from app.api.health_bp import health_bp
from app.api.projects_bp import projects_bp
from app.api.scans_bp import scans_bp
from app.api.screenshots_bp import screenshots_bp
from app.config import BASE_DIR, get_settings


def create_app() -> Flask:
    settings = get_settings()
    settings.validate_production_secrets()
    app = Flask(__name__)
    app.config["SECRET_KEY"] = settings.SECRET_KEY
    app.config["MAX_CONTENT_LENGTH"] = 2 * 1024 * 1024  # 2MB request body limit

    Path(settings.SCREENSHOT_STORAGE_DIR).mkdir(parents=True, exist_ok=True)

    CORS(
        app,
        origins=[settings.FRONTEND_ORIGIN, "http://127.0.0.1:5173", "http://localhost:5173"],
        supports_credentials=True,
        allow_headers=["Content-Type", "Authorization", "X-CSRF-Token"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )

    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(projects_bp)
    app.register_blueprint(scans_bp)
    app.register_blueprint(screenshots_bp)
    app.register_blueprint(ai_providers_bp)

    if settings.SERVE_FRONTEND:
        dist_dir = BASE_DIR / "frontend" / "dist"
        if dist_dir.exists():
            @app.get("/", defaults={"path": ""})
            @app.get("/<path:path>")
            def serve_spa(path: str):
                if path.startswith("api/"):
                    return jsonify({"error": "Endpoint not found"}), 404
                candidate = (dist_dir / path).resolve()
                if path and str(candidate).startswith(str(dist_dir.resolve())) and candidate.is_file():
                    return send_from_directory(dist_dir, path)
                return send_from_directory(dist_dir, "index.html")

    @app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none';",
        )
        return response

    @app.errorhandler(404)
    def not_found(_err):
        return jsonify({"error": "Endpoint not found"}), 404

    @app.errorhandler(500)
    def internal_error(_err):
        return jsonify({"error": "Internal server error"}), 500

    return app
