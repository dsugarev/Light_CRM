"""Outgoing email (optional, A6). Without SMTP_HOST nothing is sent and every
flow still works: Admins hand out set-password links themselves (FR-AUTH-02).

Message bodies are never logged.
"""

import asyncio
import logging
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr
from typing import Protocol

from fastapi import Request

from app.core.config import Settings, SmtpSecurity

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class Email:
    to: str
    subject: str
    body: str


class Mailer(Protocol):
    @property
    def enabled(self) -> bool: ...

    async def send(self, email: Email) -> bool:
        """Send; return False (and log) on failure instead of raising."""
        ...


class DisabledMailer:
    enabled = False

    async def send(self, email: Email) -> bool:
        logger.info("email_not_sent_smtp_disabled")
        return False


class SmtpMailer:
    """Sends through the relay in SMTP_*: STARTTLS, implicit TLS (port 465) or, for a
    relay without sign-in, no encryption. TLS always checks the relay's certificate."""

    enabled = True

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def send(self, email: Email) -> bool:
        try:
            await self.deliver(email)
        except OSError, smtplib.SMTPException:
            logger.warning("email_send_failed", exc_info=True)
            return False
        logger.info("email_sent")
        return True

    async def deliver(self, email: Email) -> None:
        """Send or raise OSError / smtplib.SMTPException (for `cli send-test-email`)."""
        await asyncio.to_thread(self._send_sync, email)

    def _send_sync(self, email: Email) -> None:
        s = self._settings
        message = EmailMessage()
        message["From"] = s.smtp_from
        message["To"] = email.to
        message["Subject"] = email.subject
        # RFC 5322 requires Date and expects Message-ID; smtplib adds neither, and mail
        # filters hold or drop messages without them (seen with Gmail, ADR 0034).
        message["Date"] = formatdate(usegmt=True)
        message["Message-ID"] = make_msgid(domain=_sender_domain(s.smtp_from))
        message.set_content(email.body)
        assert s.smtp_host is not None  # noqa: S101 - guarded by create_mailer
        security = s.effective_smtp_security
        smtp: smtplib.SMTP
        if security is SmtpSecurity.SSL:
            smtp = smtplib.SMTP_SSL(
                s.smtp_host,
                s.smtp_port,
                timeout=s.smtp_timeout_seconds,
                context=ssl.create_default_context(),
            )
        else:
            smtp = smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=s.smtp_timeout_seconds)
        with smtp:
            if security is SmtpSecurity.STARTTLS:
                # Raises SMTPNotSupportedError rather than going on unencrypted.
                smtp.starttls(context=ssl.create_default_context())
            if s.smtp_username and s.smtp_password:
                smtp.login(s.smtp_username, s.smtp_password.get_secret_value())
            smtp.send_message(message)


def _sender_domain(sender: str) -> str | None:
    """The domain of the From address, for the Message-ID; None falls back to the host name."""
    _, address = parseaddr(sender)
    domain = address.rpartition("@")[2].strip()
    return domain or None


def create_mailer(settings: Settings) -> Mailer:
    return SmtpMailer(settings) if settings.smtp_enabled else DisabledMailer()


def get_mailer(request: Request) -> Mailer:
    mailer: Mailer = request.app.state.mailer
    return mailer
