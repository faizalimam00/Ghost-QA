from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Issue(Base):
    __tablename__ = "issues"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    scan_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("scans.id", ondelete="CASCADE"), nullable=False, index=True)
    page_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("scan_pages.id", ondelete="SET NULL"), nullable=True, index=True)
    screenshot_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("screenshots.id", ondelete="SET NULL"), nullable=True)

    fingerprint: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)  # layout | responsive | visual | functional | accessibility | performance
    severity: Mapped[str] = mapped_column(String(32), nullable=False, index=True)  # critical | high | medium | low
    confidence: Mapped[str] = mapped_column(String(32), nullable=False, default="confirmed")  # confirmed | suspected
    detection_source: Mapped[str] = mapped_column(String(32), nullable=False, default="deterministic")  # deterministic | ai | axe-core
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="open", index=True)  # open | fixed | false_positive | accepted_risk | ignored

    page_url: Mapped[str] = mapped_column(String(1024), nullable=False)
    device_name: Mapped[str] = mapped_column(String(64), nullable=False, default="desktop")
    viewport_width: Mapped[int] = mapped_column(Integer, nullable=False, default=1440)
    viewport_height: Mapped[int] = mapped_column(Integer, nullable=False, default=900)
    selector: Mapped[str] = mapped_column(String(512), nullable=False, default="")

    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    why_it_matters: Mapped[str] = mapped_column(Text, nullable=False, default="")
    expected_behavior: Mapped[str] = mapped_column(Text, nullable=False, default="")
    observed_behavior: Mapped[str] = mapped_column(Text, nullable=False, default="")
    reproduction_steps_json: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    evidence_json: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    bounding_box_json: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # {x, y, width, height, norm_x, norm_y, norm_w, norm_h}
    suggested_fix: Mapped[str] = mapped_column(Text, nullable=False, default="")
    ai_fix_prompt: Mapped[str] = mapped_column(Text, nullable=False, default="")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    scan = relationship("Scan", back_populates="issues")
    page = relationship("ScanPage", back_populates="issues")
    screenshot = relationship("Screenshot", back_populates="issues")
