from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.models.user import User


class UserService:
    def __init__(self, db: Session):
        self.db = db

    def ensure_user(self, user_id: uuid.UUID, email: str | None) -> User:
        user = self.db.get(User, user_id)
        if user is None:
            user = User(id=user_id, email=email or "")
            self.db.add(user)
            self.db.commit()
            self.db.refresh(user)
            return user

        if email and user.email != email:
            user.email = email
            self.db.commit()
            self.db.refresh(user)

        return user

