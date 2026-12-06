from __future__ import annotations

import threading
import time
from collections import defaultdict
from contextlib import contextmanager
from typing import Iterator

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


_engine = None
_SessionLocal = None


def get_engine():
    global _engine
    if _engine is None:
        settings = get_settings()
        _engine = create_engine(
            settings.DATABASE_URL,
            pool_pre_ping=True,
            pool_size=10,
            max_overflow=10,
            future=True,
        )
    return _engine


def get_session_factory():
    global _SessionLocal
    if _SessionLocal is None:
        _SessionLocal = sessionmaker(
            bind=get_engine(),
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
            class_=Session,
        )
    return _SessionLocal


@contextmanager
def db_session() -> Iterator[Session]:
    factory = get_session_factory()
    session = factory()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def reset_engine_for_tests(database_url: str | None = None) -> None:
    global _engine, _SessionLocal
    if _engine is not None:
        _engine.dispose()
    if database_url:
        _engine = create_engine(database_url, pool_pre_ping=True, future=True)
    else:
        _engine = None
    _SessionLocal = None


def get_fernet() -> Fernet:
    settings = get_settings()
    return Fernet(settings.resolved_encryption_key())


def encrypt_secret(plaintext: str) -> str:
    if not plaintext:
        return ""
    return get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str | None) -> str:
    if not ciphertext:
        return ""
    try:
        return get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        raise ValueError("Unable to decrypt stored secret with current ENCRYPTION_KEY")


def mask_secret(plaintext: str) -> str:
    if not plaintext:
        return ""
    if len(plaintext) <= 4:
        return "••••"
    return f"••••{plaintext[-4:]}"


class InMemoryRateLimiter:
    """Thread-safe sliding-window rate limiter without Redis dependency."""

    def __init__(self) -> None:
        self._buckets: dict[str, list[float]] = defaultdict(list)
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            if len(self._buckets) > 2000:
                stale_keys = [k for k, ts_list in self._buckets.items() if not ts_list or ts_list[-1] <= cutoff]
                for sk in stale_keys:
                    del self._buckets[sk]
                if len(self._buckets) > 2000:
                    self._buckets.clear()
            entries = [ts for ts in self._buckets[key] if ts > cutoff]
            if len(entries) >= limit:
                self._buckets[key] = entries
                retry_after = max(1, int(entries[0] + window_seconds - now))
                return False, retry_after
            entries.append(now)
            self._buckets[key] = entries
            return True, 0


rate_limiter = InMemoryRateLimiter()
