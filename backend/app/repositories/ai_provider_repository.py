from __future__ import annotations

import uuid
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.ai_provider import AIProviderConfig, AIUsageLog


class AIProviderRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_providers(self, user_id: uuid.UUID) -> list[AIProviderConfig]:
        stmt = (
            select(AIProviderConfig)
            .where(AIProviderConfig.user_id == user_id)
            .order_by(AIProviderConfig.is_default.desc(), AIProviderConfig.created_at.asc())
        )
        return list(self.db.scalars(stmt).all())

    def get_provider(self, provider_id: uuid.UUID, user_id: uuid.UUID) -> AIProviderConfig | None:
        stmt = select(AIProviderConfig).where(
            AIProviderConfig.id == provider_id,
            AIProviderConfig.user_id == user_id,
        )
        return self.db.scalar(stmt)

    def get_default_provider(self, user_id: uuid.UUID) -> AIProviderConfig | None:
        stmt = (
            select(AIProviderConfig)
            .where(AIProviderConfig.user_id == user_id, AIProviderConfig.is_default.is_(True))
            .limit(1)
        )
        provider = self.db.scalar(stmt)
        if provider:
            return provider
        return self.db.scalar(
            select(AIProviderConfig)
            .where(AIProviderConfig.user_id == user_id)
            .order_by(AIProviderConfig.created_at.asc())
            .limit(1)
        )

    def clear_default_flag(self, user_id: uuid.UUID) -> None:
        self.db.execute(
            update(AIProviderConfig)
            .where(AIProviderConfig.user_id == user_id)
            .values(is_default=False)
        )

    def list_usage_logs(self, user_id: uuid.UUID, limit: int = 50) -> list[AIUsageLog]:
        stmt = (
            select(AIUsageLog)
            .where(AIUsageLog.user_id == user_id)
            .order_by(AIUsageLog.created_at.desc())
            .limit(limit)
        )
        return list(self.db.scalars(stmt).all())
