"""SMTP mailer (A6, FR-AUTH-02): what goes over the wire to the relay, with a fake
smtplib so no network is used."""

import re
import smtplib
import ssl
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Any, ClassVar, Self

import pytest
from pydantic import SecretStr

from app.core.config import Settings, SmtpSecurity
from app.core.mailer import DisabledMailer, Email, SmtpMailer, create_mailer

EMAIL = Email(to="user@example.test", subject="Subject", body="Body text\n")


class FakeSmtp:
    """Records the calls smtplib.SMTP / SMTP_SSL would make."""

    instances: ClassVar[list[FakeSmtp]] = []
    fail_with: ClassVar[BaseException | None] = None

    def __init__(self, host: str, port: int, **kwargs: Any) -> None:
        self.host, self.port, self.kwargs = host, port, kwargs
        self.implicit_tls = False
        self.calls: list[str] = []
        self.login_args: tuple[str, str] | None = None
        self.sent: list[Any] = []
        self.closed = False
        FakeSmtp.instances.append(self)
        if FakeSmtp.fail_with is not None:
            raise FakeSmtp.fail_with

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc: object) -> None:
        self.closed = True

    def starttls(self, context: ssl.SSLContext | None = None) -> None:
        assert isinstance(context, ssl.SSLContext)
        assert context.verify_mode is ssl.CERT_REQUIRED
        assert context.check_hostname
        self.calls.append("starttls")

    def login(self, user: str, password: str) -> None:
        self.calls.append("login")
        self.login_args = (user, password)

    def send_message(self, message: Any) -> None:
        self.calls.append("send")
        self.sent.append(message)


class FakeSmtpSsl(FakeSmtp):
    def __init__(self, host: str, port: int, **kwargs: Any) -> None:
        super().__init__(host, port, **kwargs)
        self.implicit_tls = True


@pytest.fixture(autouse=True)
def fake_smtplib(monkeypatch: pytest.MonkeyPatch) -> None:
    FakeSmtp.instances = []
    FakeSmtp.fail_with = None
    monkeypatch.setattr(smtplib, "SMTP", FakeSmtp)
    monkeypatch.setattr(smtplib, "SMTP_SSL", FakeSmtpSsl)


def smtp_settings(**overrides: Any) -> Settings:
    values: dict[str, Any] = {
        "smtp_host": "smtp.example.test",
        "smtp_username": "crm@example.test",
        "smtp_password": SecretStr("app-password"),
        "smtp_from": "Light CRM <crm@example.test>",
    }
    return Settings(**(values | overrides))


def test_A6_without_smtp_host_the_mailer_is_disabled() -> None:
    mailer = create_mailer(Settings(smtp_host=None))
    assert isinstance(mailer, DisabledMailer)
    assert not mailer.enabled


async def test_A6_disabled_mailer_sends_nothing() -> None:
    assert await DisabledMailer().send(EMAIL) is False
    assert FakeSmtp.instances == []


async def test_A6_starttls_on_587_upgrades_before_signing_in() -> None:
    mailer = create_mailer(smtp_settings())
    assert isinstance(mailer, SmtpMailer)

    assert await mailer.send(EMAIL) is True

    [smtp] = FakeSmtp.instances
    assert (smtp.host, smtp.port, smtp.implicit_tls) == ("smtp.example.test", 587, False)
    assert smtp.kwargs["timeout"] == 10.0
    assert smtp.calls == ["starttls", "login", "send"]
    assert smtp.login_args == ("crm@example.test", "app-password")
    assert smtp.closed


async def test_A6_message_has_sender_recipient_subject_and_body() -> None:
    await SmtpMailer(smtp_settings()).send(EMAIL)

    [message] = FakeSmtp.instances[0].sent
    assert message["From"] == "Light CRM <crm@example.test>"
    assert message["To"] == "user@example.test"
    assert message["Subject"] == "Subject"
    assert message.get_content() == "Body text\n"


async def test_A6_message_has_date_and_message_id() -> None:
    """RFC 5322: without them, company mail filters held the Gmail test email."""
    await SmtpMailer(smtp_settings()).send(EMAIL)

    [message] = FakeSmtp.instances[0].sent
    sent_at = parsedate_to_datetime(message["Date"])
    assert sent_at.tzinfo is not None
    assert abs((datetime.now(UTC) - sent_at).total_seconds()) < 60
    assert re.fullmatch(r"<[^<>@\s]+@example\.test>", message["Message-ID"])


async def test_A6_each_message_gets_its_own_message_id() -> None:
    mailer = SmtpMailer(smtp_settings(smtp_from="crm@example.test"))
    await mailer.send(EMAIL)
    await mailer.send(EMAIL)

    first, second = (smtp.sent[0]["Message-ID"] for smtp in FakeSmtp.instances)
    assert first != second
    assert first.endswith("@example.test>")


async def test_A6_cyrillic_subject_and_body_are_encoded() -> None:
    email = Email(to="user@example.test", subject="Нова парола за CRM", body="Здравейте\n")
    await SmtpMailer(smtp_settings()).send(email)

    [message] = FakeSmtp.instances[0].sent
    assert message["Subject"] == "Нова парола за CRM"
    assert message.get_content() == "Здравейте\n"
    assert "Нова" not in message.as_bytes().decode("ascii", errors="replace")


async def test_A6_port_465_uses_implicit_tls_with_certificate_checks() -> None:
    await SmtpMailer(smtp_settings(smtp_port=465)).send(EMAIL)

    [smtp] = FakeSmtp.instances
    assert smtp.implicit_tls
    context = smtp.kwargs["context"]
    assert isinstance(context, ssl.SSLContext)
    assert context.verify_mode is ssl.CERT_REQUIRED
    assert context.check_hostname
    assert smtp.calls == ["login", "send"]  # no STARTTLS inside a TLS connection


async def test_A6_smtp_security_ssl_works_on_any_port() -> None:
    settings = smtp_settings(smtp_port=2465, smtp_security=SmtpSecurity.SSL)
    await SmtpMailer(settings).send(EMAIL)
    assert FakeSmtp.instances[0].implicit_tls


async def test_A6_relay_without_sign_in_and_without_tls() -> None:
    settings = smtp_settings(
        smtp_port=25,
        smtp_security=SmtpSecurity.NONE,
        smtp_username=None,
        smtp_password=None,
    )
    await SmtpMailer(settings).send(EMAIL)

    [smtp] = FakeSmtp.instances
    assert not smtp.implicit_tls
    assert smtp.calls == ["send"]


async def test_A6_relay_without_sign_in_still_uses_starttls_by_default() -> None:
    await SmtpMailer(smtp_settings(smtp_username=None, smtp_password=None)).send(EMAIL)
    assert FakeSmtp.instances[0].calls == ["starttls", "send"]


@pytest.mark.parametrize(
    "error",
    [
        ConnectionRefusedError("refused"),
        TimeoutError("timed out"),
        smtplib.SMTPAuthenticationError(535, b"5.7.8 Username and Password not accepted"),
        smtplib.SMTPNotSupportedError("STARTTLS extension not supported by server."),
        smtplib.SMTPRecipientsRefused({"user@example.test": (550, b"no such user")}),
    ],
)
async def test_A6_failures_return_false_and_are_logged_without_the_body(
    error: BaseException, caplog: pytest.LogCaptureFixture
) -> None:
    FakeSmtp.fail_with = error

    assert await SmtpMailer(smtp_settings()).send(EMAIL) is False

    assert "email_send_failed" in caplog.text
    assert "Body text" not in caplog.text
    assert "app-password" not in caplog.text


async def test_A6_deliver_raises_for_the_test_command() -> None:
    FakeSmtp.fail_with = smtplib.SMTPAuthenticationError(535, b"not accepted")
    with pytest.raises(smtplib.SMTPAuthenticationError):
        await SmtpMailer(smtp_settings()).deliver(EMAIL)
