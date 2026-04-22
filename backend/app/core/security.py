from __future__ import annotations

import time
from dataclasses import dataclass
import logging
from typing import Any, Literal

import httpx
from jose import jwt
from jose.exceptions import ExpiredSignatureError, JWTClaimsError, JWTError

from app.core.settings import settings

logger = logging.getLogger(__name__)


VerifyAlg = Literal["ES256", "RS256"]


@dataclass(frozen=True)
class JwtHeader:
    alg: VerifyAlg
    kid: str


class AuthError(Exception):
    """Raised for authentication failures with user-facing reasons."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


_JWKS_CACHE: dict[str, Any] | None = None
_JWKS_CACHE_TS: float | None = None


def _parse_jwt_header(token: str) -> JwtHeader:
    try:
        header = jwt.get_unverified_header(token)
    except Exception as e:
        raise AuthError("malformed token") from e

    alg = header.get("alg")
    kid = header.get("kid")

    if alg not in ("ES256", "RS256"):
        raise AuthError("malformed token: unsupported alg")
    if not isinstance(kid, str) or not kid:
        raise AuthError("malformed token: missing kid")
    return JwtHeader(alg=alg, kid=kid)


def _get_jwks() -> dict[str, Any]:
    global _JWKS_CACHE, _JWKS_CACHE_TS
    now = time.time()
    if _JWKS_CACHE is not None and _JWKS_CACHE_TS is not None and (now - _JWKS_CACHE_TS) < 600:
        return _JWKS_CACHE

    url = settings.supabase_url.rstrip("/") + "/auth/v1/.well-known/jwks.json"
    try:
        r = httpx.get(url, timeout=httpx.Timeout(5.0, connect=5.0))
        r.raise_for_status()
        data = r.json()
    except httpx.HTTPStatusError as e:
        status = e.response.status_code
        body = e.response.text[:500] if e.response is not None else ""
        msg = f"failed to fetch JWKS: HTTP {status} {body}".strip()
        logger.error(msg)
        raise AuthError(msg) from e
    except httpx.RequestError as e:
        msg = f"failed to fetch JWKS: {type(e).__name__}: {e}"
        logger.error(msg)
        raise AuthError(msg) from e
    except ValueError as e:
        msg = f"failed to fetch JWKS: invalid JSON: {e}"
        logger.error(msg)
        raise AuthError(msg) from e

    if not isinstance(data, dict) or "keys" not in data or not isinstance(data.get("keys"), list):
        msg = "invalid JWKS response: missing 'keys' array"
        logger.error(msg)
        raise AuthError(msg)

    _JWKS_CACHE = data
    _JWKS_CACHE_TS = now
    return data


def _jwk_for_kid(kid: str) -> dict[str, Any]:
    jwks = _get_jwks()
    keys = jwks["keys"]
    for k in keys:
        if isinstance(k, dict) and k.get("kid") == kid:
            return k
    raise AuthError("unknown kid")


def verify_supabase_jwt(token: str) -> dict[str, Any]:
    """
    Verify Supabase-issued asymmetric JWTs using the project's JWKS endpoint.

    Validates at minimum:
    - signature
    - exp
    - iss == `{SUPABASE_URL}/auth/v1`
    - aud == `authenticated` (or configured `SUPABASE_JWT_AUDIENCE`)

    Note: Supabase may use ES256 (common) or RS256 depending on project settings.
    """
    if not token:
        raise AuthError("missing token")

    header = _parse_jwt_header(token)
    jwk = _jwk_for_kid(header.kid)

    try:
        claims = jwt.decode(
            token,
            jwk,
            algorithms=[header.alg],
            audience=settings.supabase_jwt_audience,
            issuer=settings.supabase_jwt_issuer,
            options={"verify_at_hash": False},
        )
    except ExpiredSignatureError as e:
        raise AuthError("token expired") from e
    except JWTClaimsError as e:
        msg = str(e).lower()
        if "audience" in msg:
            raise AuthError("audience mismatch") from e
        if "issuer" in msg:
            raise AuthError("issuer mismatch") from e
        raise AuthError("invalid claims") from e
    except JWTError as e:
        raise AuthError("signature failure") from e

    if not isinstance(claims, dict):
        raise AuthError("malformed token")
    return claims

