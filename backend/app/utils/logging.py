from __future__ import annotations

import logging
import os


def configure_logging() -> None:
    """
    Basic structured-ish logging defaults suitable for local dev + container logs.
    """
    level_name = os.getenv("LOG_LEVEL", "INFO").upper()
    level = getattr(logging, level_name, logging.INFO)

    if not logging.getLogger().handlers:
        logging.basicConfig(
            level=level,
            format="%(asctime)s %(levelname)s %(name)s %(message)s",
        )
