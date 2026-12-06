from __future__ import annotations

from pydantic import BaseModel, Field

from app.schemas.common import ViewportConfig


class IgnoredRegion(BaseModel):
    x: float = Field(ge=0.0, le=1.0)
    y: float = Field(ge=0.0, le=1.0)
    width: float = Field(gt=0.0, le=1.0)
    height: float = Field(gt=0.0, le=1.0)
    label: str = Field(default="Dynamic region", max_length=120)


class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    base_url: str = Field(min_length=3, max_length=1024)
    description: str = Field(default="", max_length=1000)
    excluded_paths: list[str] = Field(default_factory=list, max_length=30)
    custom_viewports: list[ViewportConfig] = Field(default_factory=list, max_length=8)


class ProjectUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    excluded_paths: list[str] | None = Field(default=None, max_length=30)
    custom_viewports: list[ViewportConfig] | None = Field(default=None, max_length=8)
    ignored_regions: list[IgnoredRegion] | None = Field(default=None, max_length=20)


class AuthProfileUpsertRequest(BaseModel):
    enabled: bool = True
    login_url: str = Field(min_length=3, max_length=1024)
    username: str = Field(default="", max_length=256)
    password: str = Field(default="", max_length=256)
    username_selector: str = Field(default="", max_length=255)
    password_selector: str = Field(default="", max_length=255)
    submit_selector: str = Field(default="", max_length=255)
    success_indicator: str = Field(default="", max_length=512)
    allowed_paths: list[str] = Field(default_factory=list, max_length=30)
    session_ttl_minutes: int = Field(default=60, ge=5, le=720)
