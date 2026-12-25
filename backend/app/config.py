from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from cryptography.fernet import Fernet
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    FLASK_ENV: str = "development"
    SECRET_KEY: str = "ghostqa-dev-secret-change-in-production-32bytes"
    JWT_SECRET_KEY: str = "ghostqa-dev-jwt-secret-change-in-production-32bytes"
    ENCRYPTION_KEY: str = ""

    DATABASE_URL: str = "postgresql+psycopg2://faizal@localhost:5432/ghostqa"
    SCREENSHOT_STORAGE_DIR: str = str(BASE_DIR / "storage" / "screenshots")
    SCREENSHOT_RETENTION_DAYS: int = 30

    ALLOW_LOCAL_TESTING: bool = True
    MAX_CONCURRENT_SCANS: int = 1
    WORKER_POLL_INTERVAL_SECONDS: float = 1.0
    WORKER_LEASE_SECONDS: int = 90
    DEFAULT_MAX_PAGES: int = 8
    DEFAULT_SCAN_TIMEOUT_SECONDS: int = 180
    DEFAULT_NAVIGATION_TIMEOUT_MS: int = 15000

    FRONTEND_ORIGIN: str = "http://localhost:5173"
    JWT_EXPIRY_HOURS: int = 72
    COOKIE_SECURE: bool = False
    SERVE_FRONTEND: bool = False

    def validate_production_secrets(self) -> None:
        if self.FLASK_ENV == "production":
            if self.ALLOW_LOCAL_TESTING or not self.COOKIE_SECURE:
                raise RuntimeError("Production requires ALLOW_LOCAL_TESTING=false and COOKIE_SECURE=true")
            if "change-in-production" in self.SECRET_KEY or len(self.SECRET_KEY) < 24:
                raise RuntimeError("SECRET_KEY must be set to a strong random value in production")
            if "change-in-production" in self.JWT_SECRET_KEY or len(self.JWT_SECRET_KEY) < 24:
                raise RuntimeError("JWT_SECRET_KEY must be set to a strong random value in production")
            if not self.ENCRYPTION_KEY:
                raise RuntimeError("ENCRYPTION_KEY must be set in production")

    def resolved_encryption_key(self) -> bytes:
        if self.ENCRYPTION_KEY:
            return self.ENCRYPTION_KEY.encode("utf-8")
        # Deterministic dev fallback derived from SECRET_KEY only in non-production
        if self.FLASK_ENV == "production":
            raise RuntimeError("ENCRYPTION_KEY must be set in production")
        key_file = BASE_DIR / ".dev_fernet.key"
        if key_file.exists():
            return key_file.read_bytes().strip()
        generated = Fernet.generate_key()
        key_file.write_bytes(generated)
        os.chmod(key_file, 0o600)
        return generated


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
