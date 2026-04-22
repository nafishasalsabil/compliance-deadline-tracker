from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.settings import settings
from app.db.session import engine
from app.routes import api_router
from app.utils.exceptions import register_exception_handlers
from app.utils.logging import configure_logging


configure_logging()


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    engine.dispose()


def create_app() -> FastAPI:
    application = FastAPI(title="Compliance Deadline Tracker API", lifespan=lifespan)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.resolved_cors_origins(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_exception_handlers(application)
    application.include_router(api_router, prefix="/api")
    return application


app = create_app()
