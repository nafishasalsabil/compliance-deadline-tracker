from __future__ import annotations

import logging


logger = logging.getLogger(__name__)


class EmailService:
    """
    Stub email provider.

    Wire this up to a real provider later (SMTP/SendGrid/etc). This is intentionally
    separate from Supabase Auth invite/reset emails.
    """

    def send(self, *, to_email: str, subject: str, body_text: str) -> None:
        logger.info("EMAIL_STUB to=%s subject=%s body=%s", to_email, subject, body_text)

