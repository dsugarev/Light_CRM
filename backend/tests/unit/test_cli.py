"""Operator CLI."""

import json
import os
import smtplib
import subprocess
import sys
from pathlib import Path

import pytest
from pydantic import PostgresDsn, SecretStr, ValidationError

from app import cli
from app.core.config import Environment, Settings, SmtpSecurity
from app.core.mailer import Email, SmtpMailer


def test_FR_INT_10_export_openapi_writes_document(tmp_path: Path) -> None:
    target = tmp_path / "openapi.json"
    cli.main(["export-openapi", "--output", str(target)])
    document = json.loads(target.read_text(encoding="utf-8"))
    assert document["openapi"].startswith("3.1")
    assert "/api/health/ready" in document["paths"]


def test_export_openapi_defaults_to_stdout(capsys: pytest.CaptureFixture[str]) -> None:
    cli.main(["export-openapi"])
    assert json.loads(capsys.readouterr().out)["info"]["title"] == "Light CRM API"


def test_command_is_required() -> None:
    with pytest.raises(SystemExit):
        cli.main([])


def test_NFR_01_seed_demo_is_refused_in_production(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    production = Settings(
        env=Environment.PRODUCTION,
        database_url=PostgresDsn("postgresql+asyncpg://crm_app:s3cr3t@db:5432/crm"),
        app_secret_key="x" * 48,
        app_encryption_key="y" * 48,
    )
    monkeypatch.setattr(cli, "get_settings", lambda: production)
    with pytest.raises(SystemExit) as stopped:
        cli.main(["seed-demo", "--organizations", "1"])
    assert stopped.value.code == 1
    assert "not available in production" in capsys.readouterr().err


def _run_test_email(
    monkeypatch: pytest.MonkeyPatch, settings: Settings | Exception, *argv: str
) -> int:
    def fake_settings() -> Settings:
        if isinstance(settings, Exception):
            raise settings
        return settings

    monkeypatch.setattr(cli, "get_settings", fake_settings)
    with pytest.raises(SystemExit) as stopped:
        cli.main(["send-test-email", "--to", "admin@example.test", *argv])
    return int(stopped.value.code or 0)


def test_A6_send_test_email_without_smtp_host(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert _run_test_email(monkeypatch, Settings(smtp_host=None)) == 1
    assert "SMTP_HOST is empty" in capsys.readouterr().err


def test_A6_send_test_email_sends_one_message(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    sent: list[Email] = []

    async def deliver(self: SmtpMailer, email: Email) -> None:
        sent.append(email)

    monkeypatch.setattr(SmtpMailer, "deliver", deliver)
    settings = Settings(smtp_host="smtp.example.test", smtp_port=465, smtp_from="crm@example.test")

    assert _run_test_email(monkeypatch, settings) == 0

    [email] = sent
    assert email.to == "admin@example.test"
    out = capsys.readouterr().out
    assert "smtp.example.test:465 (ssl)" in out
    assert "crm@example.test" in out


def test_A6_send_test_email_reports_the_relay_answer(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    async def deliver(self: SmtpMailer, email: Email) -> None:
        raise smtplib.SMTPAuthenticationError(534, b"5.7.9 Application-specific password required")

    monkeypatch.setattr(SmtpMailer, "deliver", deliver)
    settings = Settings(
        smtp_host="smtp.example.test", smtp_username="crm", smtp_password=SecretStr("pw-123")
    )

    assert _run_test_email(monkeypatch, settings) == 1

    err = capsys.readouterr().err
    assert "SMTPAuthenticationError" in err
    assert "Application-specific password" in err
    assert "pw-123" not in err


def test_NFR_04_send_test_email_shows_invalid_settings_without_secrets(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    try:
        Settings(
            smtp_host="relay",
            smtp_security=SmtpSecurity.NONE,
            smtp_username="crm",
            smtp_password=SecretStr("pw-123"),
        )
    except ValidationError as error:
        invalid = error
    assert _run_test_email(monkeypatch, invalid) == 1
    err = capsys.readouterr().err
    assert "SMTP_SECURITY=starttls or ssl" in err
    assert "pw-123" not in err


def test_NFR_04_send_test_email_explains_invalid_settings_in_a_fresh_process() -> None:
    """The real entry point: importing the CLI must not build the app from bad settings."""
    env = {
        **os.environ,
        "ENV": "development",
        "SMTP_HOST": "relay.example.test",
        "SMTP_SECURITY": "none",
        "SMTP_USERNAME": "crm",
        "SMTP_PASSWORD": "pw-123",
    }
    done = subprocess.run(
        [sys.executable, "-m", "app.cli", "send-test-email", "--to", "a@example.test"],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert done.returncode == 1
    assert "SMTP_SECURITY=starttls or ssl" in done.stderr
    assert "Traceback" not in done.stderr
    assert "pw-123" not in done.stderr
