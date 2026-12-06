from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


ProviderType = Literal["openai", "openrouter", "deepseek", "gemini", "ollama", "openai_compatible"]


class AIProviderCreateRequest(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    name: str = Field(min_length=1, max_length=120)
    provider_type: ProviderType
    base_url: str = Field(min_length=3, max_length=512)
    api_key: str = Field(default="", max_length=512)
    model_id: str = Field(min_length=1, max_length=160)
    vision_model_id: str = Field(default="", max_length=160)
    temperature: float = Field(default=0.1, ge=0.0, le=2.0)
    max_tokens: int = Field(default=1600, ge=128, le=16384)
    timeout_seconds: int = Field(default=30, ge=5, le=180)
    max_retries: int = Field(default=2, ge=0, le=5)
    supports_vision: bool = False
    supports_structured_output: bool = True
    is_default: bool = False
    scan_token_limit: int = Field(default=24000, ge=1000, le=500000)


class AIProviderUpdateRequest(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    name: str | None = Field(default=None, min_length=1, max_length=120)
    provider_type: ProviderType | None = None
    base_url: str | None = Field(default=None, min_length=3, max_length=512)
    api_key: str | None = Field(default=None, max_length=512)
    model_id: str | None = Field(default=None, min_length=1, max_length=160)
    vision_model_id: str | None = Field(default=None, max_length=160)
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    max_tokens: int | None = Field(default=None, ge=128, le=16384)
    timeout_seconds: int | None = Field(default=None, ge=5, le=180)
    max_retries: float | None = Field(default=None, ge=0, le=5)
    supports_vision: bool | None = None
    supports_structured_output: bool | None = None
    is_default: bool | None = None
    scan_token_limit: int | None = Field(default=None, ge=1000, le=500000)
