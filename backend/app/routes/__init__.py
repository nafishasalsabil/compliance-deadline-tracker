"""Route modules; `api_router` is mounted at `/api` in `app.main`."""

from app.routes.router import api_router

__all__ = ["api_router"]
