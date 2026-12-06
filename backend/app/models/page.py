from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ScanPage(Base):
    __tablename__ = "scan_pages"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    scan_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("scans.id", ondelete="CASCADE"), nullable=False, index=True)
    url: Mapped[str] = mapped_column(String(1024), nullable=False)
    normalized_url: Mapped[str] = mapped_column(String(1024), nullable=False)
    title: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    status_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    load_time_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    depth: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    discovery_source: Mapped[str] = mapped_column(String(64), nullable=False, default="seed")
    tested_devices_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    console_errors_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    page_errors_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    failed_requests_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    internal_links_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    performance_json: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    dom_summary_json: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    scan = relationship("Scan", back_populates="pages")
    screenshots = relationship("Screenshot", back_populates="page", cascade="all, delete-orphan")
    issues = relationship("Issue", back_populates="page")


class Screenshot(Base):
    __tablename__ = "screenshots"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    scan_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("scans.id", ondelete="CASCADE"), nullable=False, index=True)
    page_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("scan_pages.id", ondelete="CASCADE"), nullable=False, index=True)
    device_name: Mapped[str] = mapped_column(String(64), nullable=False)
    viewport_width: Mapped[int] = mapped_column(Integer, nullable=False)
    viewport_height: Mapped[int] = mapped_column(Integer, nullable=False)
    file_path: Mapped[str] = mapped_column(String(512), nullable=False)
    full_page: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    image_width: Mapped[int] = mapped_column(Integer, nullable=False)
    image_height: Mapped[int] = mapped_column(Integer, nullable=False)
    perceptual_hash: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    scan = relationship("Scan", back_populates="screenshots")
    page = relationship("ScanPage", back_populates="screenshots")
    issues = relationship("Issue", back_populates="screenshot")
