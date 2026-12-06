from __future__ import annotations

from pydantic import BaseModel, Field


class ViewportConfig(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    width: int = Field(ge=240, le=3840)
    height: int = Field(ge=320, le=2400)
    is_mobile: bool = False


DEFAULT_DEVICES: list[dict] = [
    {"name": "desktop", "width": 1440, "height": 900, "is_mobile": False},
    {"name": "laptop", "width": 1280, "height": 800, "is_mobile": False},
    {"name": "tablet", "width": 768, "height": 1024, "is_mobile": True},
    {"name": "mobile", "width": 390, "height": 844, "is_mobile": True},
    {"name": "small_mobile", "width": 360, "height": 800, "is_mobile": True},
]
