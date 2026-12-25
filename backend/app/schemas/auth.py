from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


class PasswordBounded(BaseModel):
    @field_validator("password", check_fields=False)
    @classmethod
    def validate_password_bytes(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes.")
        return value


class RegisterRequest(PasswordBounded):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(PasswordBounded):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)
