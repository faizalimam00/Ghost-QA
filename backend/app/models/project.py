from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    base_url: Mapped[str] = mapped_column(String(1024), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    default_devices_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    custom_viewports_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    excluded_paths_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    ignored_regions_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="projects")
    scans = relationship("Scan", back_populates="project", cascade="all, delete-orphan")
    auth_profile = relationship("AuthProfile", back_populates="project", uselist=False, cascade="all, delete-orphan")


class AuthProfile(Base):
    __tablename__ = "auth_profiles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), unique=True, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    login_url: Mapped[str] = mapped_column(String(1024), nullable=False, default="")
    username_encrypted: Mapped[str] = mapped_column(Text, nullable=False, default="")
    password_encrypted: Mapped[str] = mapped_column(Text, nullable=False, default="")
    username_selector: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    password_selector: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    submit_selector: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    success_indicator: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    allowed_paths_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    session_ttl_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status: Mapped[str] = mapped_column(String(64), nullable=False, default="untested")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    project = relationship("Project", back_populates="auth_profile")
