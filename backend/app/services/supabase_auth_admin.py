from __future__ import annotations

import secrets
import uuid
from typing import Any

import httpx
from fastapi import HTTPException, status

from app.core.settings import settings


def _service_headers() -> dict[str, str]:
    key = (settings.supabase_service_role_key or "").strip()
    if not key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="User provisioning is not configured (missing SUPABASE_SERVICE_ROLE_KEY on the server).",
        )
    return {
        "Authorization": f"Bearer {key}",
        "apikey": key,
        "Content-Type": "application/json",
    }


def _auth_base() -> str:
    return settings.supabase_url.rstrip("/") + "/auth/v1"

def _anon_headers() -> dict[str, str]:
    key = (settings.supabase_anon_key or "").strip()
    if not key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Password reset email is not configured (missing SUPABASE_ANON_KEY on the server).",
        )
    return {
        "apikey": key,
        "Content-Type": "application/json",
    }


def _supabase_upstream_error(*, operation: str, status_code: int) -> HTTPException:
    """User-facing errors only — never echo Supabase response bodies (may contain secrets or internals)."""
    if status_code in (401, 403):
        detail = (
            "Could not reach the authentication provider with the server credentials. "
            "Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the backend environment."
        )
    elif status_code == 422:
        detail = "The authentication provider rejected this request (invalid email or user already exists)."
    elif status_code == 429:
        detail = "Too many requests to the authentication provider. Try again in a moment."
    elif status_code >= 500:
        detail = "The authentication provider returned a server error. Try again later."
    else:
        detail = f"The authentication provider returned an error while {operation} (HTTP {status_code})."
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail)


def find_auth_user_id_by_email(email: str) -> uuid.UUID | None:
    """Return Supabase Auth user id for email, or None if not found."""
    page = 1
    per_page = 200
    email_l = email.strip().lower()
    with httpx.Client(timeout=30.0) as client:
        while True:
            url = f"{_auth_base()}/admin/users?page={page}&per_page={per_page}"
            r = client.get(url, headers=_service_headers())
            if r.status_code >= 400:
                raise _supabase_upstream_error(operation="looking up users", status_code=r.status_code)
            payload = r.json()
            users = payload.get("users") if isinstance(payload, dict) else None
            if not isinstance(users, list):
                return None
            for u in users:
                if not isinstance(u, dict):
                    continue
                em = u.get("email")
                uid = u.get("id")
                if isinstance(em, str) and em.strip().lower() == email_l and isinstance(uid, str):
                    try:
                        return uuid.UUID(uid)
                    except ValueError:
                        continue
            if len(users) < per_page:
                return None
            page += 1


def admin_create_user_with_email(*, email: str, password: str | None = None) -> uuid.UUID:
    """Create a confirmed email/password user via Supabase Admin API (no public signup)."""
    pwd = password or secrets.token_urlsafe(32)
    body: dict[str, Any] = {
        "email": email.strip().lower(),
        "password": pwd,
        "email_confirm": True,
    }
    with httpx.Client(timeout=30.0) as client:
        r = client.post(f"{_auth_base()}/admin/users", headers=_service_headers(), json=body)
    if r.status_code in (200, 201):
        data = r.json()
        uid = data.get("id") if isinstance(data, dict) else None
        if isinstance(uid, str):
            try:
                return uuid.UUID(uid)
            except ValueError:
                pass
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The authentication provider did not return a user id after creation.",
        )

    if r.status_code in (409, 422):
        existing = find_auth_user_id_by_email(email)
        if existing is not None:
            return existing
    raise _supabase_upstream_error(operation="creating a user", status_code=r.status_code)


def admin_invite_user_by_email(*, email: str) -> uuid.UUID:
    """Invite user by email via Admin API (sends Supabase invite email when mailer is configured)."""
    body = {"email": email.strip().lower()}
    with httpx.Client(timeout=30.0) as client:
        r = client.post(f"{_auth_base()}/invite", headers=_service_headers(), json=body)
    if r.status_code in (200, 201):
        data = r.json()
        uid = data.get("id") if isinstance(data, dict) else None
        if isinstance(uid, str):
            try:
                return uuid.UUID(uid)
            except ValueError:
                pass
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The authentication provider did not return a user id after sending an invite.",
        )

    if r.status_code in (409, 422):
        existing = find_auth_user_id_by_email(email)
        if existing is not None:
            return existing
    raise _supabase_upstream_error(operation="inviting a user", status_code=r.status_code)

def send_password_reset_email(*, email: str, redirect_to: str) -> None:
    """
    Trigger Supabase's standard password reset email (no public signup required).

    This uses the public Auth endpoint (/recover) but is called from the backend,
    and includes a redirect_to back into this app (e.g. /reset-password).
    """
    body = {"email": email.strip().lower(), "redirect_to": redirect_to}
    with httpx.Client(timeout=30.0) as client:
        r = client.post(f"{_auth_base()}/recover", headers=_anon_headers(), json=body)
    if r.status_code in (200, 201):
        return
    raise _supabase_upstream_error(operation="sending a password reset email", status_code=r.status_code)


def admin_delete_user(*, user_id: uuid.UUID) -> None:
    """
    Delete a Supabase Auth user via Admin API.

    Note: this is destructive. Callers should ensure the user should truly be deleted
    (e.g. no remaining company memberships and not a platform admin).
    """
    with httpx.Client(timeout=30.0) as client:
        r = client.delete(f"{_auth_base()}/admin/users/{user_id}", headers=_service_headers())
    # Supabase returns 200/204 on success; 404 if already deleted.
    if r.status_code in (200, 204, 404):
        return
    raise _supabase_upstream_error(operation="deleting a user", status_code=r.status_code)
