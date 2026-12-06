from __future__ import annotations

import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.project import AuthProfile, Project


class ProjectRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_projects(self, user_id: uuid.UUID) -> list[Project]:
        stmt = select(Project).where(Project.user_id == user_id).order_by(Project.updated_at.desc())
        return list(self.db.scalars(stmt).all())

    def get_project(self, project_id: uuid.UUID, user_id: uuid.UUID) -> Project | None:
        stmt = select(Project).where(Project.id == project_id, Project.user_id == user_id)
        return self.db.scalar(stmt)

    def find_by_base_url(self, user_id: uuid.UUID, base_url: str) -> Project | None:
        stmt = select(Project).where(Project.user_id == user_id, Project.base_url == base_url)
        return self.db.scalar(stmt)

    def get_auth_profile(self, project_id: uuid.UUID) -> AuthProfile | None:
        stmt = select(AuthProfile).where(AuthProfile.project_id == project_id)
        return self.db.scalar(stmt)
