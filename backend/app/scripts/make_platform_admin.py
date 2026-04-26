from __future__ import annotations

import sys

from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.user import User


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print("Usage: python -m app.scripts.make_platform_admin <email>", file=sys.stderr)
        return 2

    email = argv[1].strip().lower()
    if not email:
        print("Email cannot be empty.", file=sys.stderr)
        return 2

    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if user is None:
            print(f"User not found for email: {email}", file=sys.stderr)
            return 1

        if user.is_platform_admin:
            print(f"Already platform admin: {email}")
            return 0

        user.is_platform_admin = True
        db.commit()
        print(f"Promoted to platform admin: {email}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))

