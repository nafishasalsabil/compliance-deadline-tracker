import json

from pydantic import AliasChoices, Field, computed_field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = Field(validation_alias=AliasChoices("DATABASE_URL"))

    supabase_url: str = Field(validation_alias=AliasChoices("SUPABASE_URL"))
    supabase_anon_key: str = Field(validation_alias=AliasChoices("SUPABASE_ANON_KEY"))
    # Service role: required for admin user provisioning and company invites (Supabase Admin API).
    supabase_service_role_key: str = Field(default="", validation_alias=AliasChoices("SUPABASE_SERVICE_ROLE_KEY"))
    # Optional: if set, verify tokens with HS256 using this secret.
    # If empty, verifier falls back to JWKS (RS256).
    supabase_jwt_secret: str = Field(default="", validation_alias=AliasChoices("SUPABASE_JWT_SECRET"))

    supabase_jwt_audience: str = Field(default="authenticated", validation_alias=AliasChoices("SUPABASE_JWT_AUDIENCE"))

    frontend_origin: str = "http://localhost:5173"
    cors_origins: list[str] = Field(default_factory=list)

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_csv_origins(cls, v):
        if v is None or v == "":
            return []
        if isinstance(v, str):
            s = v.strip()
            # Support JSON array env values (common in docker-compose setups), e.g.
            # CORS_ORIGINS=["http://localhost:5173","http://127.0.0.1:5173"]
            if s.startswith("[") and s.endswith("]"):
                try:
                    parsed = json.loads(s)
                    if isinstance(parsed, list):
                        return [str(x).strip() for x in parsed if str(x).strip()]
                except Exception:
                    # Fall back to CSV parsing below.
                    pass
            parts = [p.strip() for p in v.split(",")]
            return [p for p in parts if p]
        if isinstance(v, list):
            return v
        return v

    def resolved_cors_origins(self) -> list[str]:
        origins = list(self.cors_origins)
        if self.frontend_origin and self.frontend_origin not in origins:
            origins.append(self.frontend_origin)
        # Local dev: Vite often runs on :5173 while Supabase "Site URL" defaults to :3000. If only one is
        # listed, the browser blocks the other with a CORS error (misleading "Failed to fetch").
        def _is_local(u: str) -> bool:
            return "localhost" in u or "127.0.0.1" in u

        if _is_local(self.frontend_origin) or any(_is_local(o) for o in origins):
            for dev in (
                "http://localhost:5173",
                "http://localhost:3000",
                "http://127.0.0.1:5173",
                "http://127.0.0.1:3000",
            ):
                if dev not in origins:
                    origins.append(dev)
        return origins

    @computed_field  # type: ignore[prop-decorator]
    @property
    def supabase_jwt_issuer(self) -> str:
        # Supabase GoTrue issuer for hosted projects.
        return self.supabase_url.rstrip("/") + "/auth/v1"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def supabase_jwks_url(self) -> str:
        return self.supabase_url.rstrip("/") + "/auth/v1/.well-known/jwks.json"


settings = Settings()  # type: ignore[call-arg]

