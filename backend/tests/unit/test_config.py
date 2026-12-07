"""Settings: secrets come from the environment; defaults are refused in production."""

import pytest
from pydantic import PostgresDsn, SecretStr, ValidationError

from app.core.config import Environment, Settings, SmtpSecurity

REAL_URL = PostgresDsn("postgresql+asyncpg://crm_app:s3cr3t-from-vault@db:5432/crm")


def test_NFR_04_production_refuses_default_database_secret() -> None:
    with pytest.raises(ValidationError, match="DATABASE_URL"):
        Settings(env=Environment.PRODUCTION)


def test_NFR_04_production_refuses_default_migration_secret() -> None:
    with pytest.raises(ValidationError, match="MIGRATION_DATABASE_URL"):
        Settings(
            env=Environment.PRODUCTION,
            database_url=REAL_URL,
            migration_database_url=PostgresDsn(
                "postgresql+asyncpg://crm_migrator:change-me@db:5432/crm"
            ),
            app_secret_key="x" * 48,
            app_encryption_key="y" * 48,
        )


def test_NFR_04_production_starts_with_real_secrets() -> None:
    settings = Settings(
        env=Environment.PRODUCTION,
        database_url=REAL_URL,
        app_secret_key="x" * 48,
        app_encryption_key="y" * 48,
    )
    assert settings.is_production


def test_NFR_04_production_refuses_default_encryption_key() -> None:
    with pytest.raises(ValidationError, match="APP_ENCRYPTION_KEY"):
        Settings(env=Environment.PRODUCTION, database_url=REAL_URL, app_secret_key="x" * 48)


def test_FR_INT_07_webhook_hosts_are_parsed_from_a_list() -> None:
    settings = Settings(
        webhook_allowed_hosts=" ERP.internal., *.billing.internal  hooks.example.test"
    )
    assert settings.webhook_host_patterns == (
        "erp.internal",
        "*.billing.internal",
        "hooks.example.test",
    )
    assert Settings().webhook_host_patterns == ()


def test_NFR_04_production_refuses_default_secret_key() -> None:
    with pytest.raises(ValidationError, match="APP_SECRET_KEY"):
        Settings(env=Environment.PRODUCTION, database_url=REAL_URL)


def test_development_allows_placeholder_secrets() -> None:
    assert not Settings(env=Environment.DEVELOPMENT).is_production


def test_settings_are_read_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ENV", "test")
    monkeypatch.setenv("LOG_LEVEL", "DEBUG")
    settings = Settings()
    assert settings.env is Environment.TEST
    assert settings.log_level == "DEBUG"


def test_migration_url_falls_back_to_database_url() -> None:
    settings = Settings(database_url=REAL_URL)
    assert settings.effective_migration_database_url == str(REAL_URL)


def test_A6_smtp_security_follows_the_port_and_the_older_switch() -> None:
    assert Settings(smtp_host="relay").effective_smtp_security is SmtpSecurity.STARTTLS
    assert Settings(smtp_host="relay", smtp_port=465).effective_smtp_security is SmtpSecurity.SSL
    assert (
        Settings(smtp_host="relay", smtp_port=25, smtp_starttls=False).effective_smtp_security
        is SmtpSecurity.NONE
    )
    explicit = Settings(smtp_host="relay", smtp_port=465, smtp_security=SmtpSecurity.STARTTLS)
    assert explicit.effective_smtp_security is SmtpSecurity.STARTTLS


def test_A6_smtp_security_is_read_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SMTP_HOST", "smtp.example.test")
    monkeypatch.setenv("SMTP_SECURITY", "ssl")
    monkeypatch.setenv("SMTP_PASSWORD", "app-password")
    monkeypatch.setenv("SMTP_USERNAME", "crm@example.test")
    settings = Settings()
    assert settings.effective_smtp_security is SmtpSecurity.SSL
    assert "app-password" not in repr(settings)


def test_A6_empty_smtp_settings_from_compose_mean_defaults(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for name in ("SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_SECURITY"):
        monkeypatch.setenv(name, "")
    settings = Settings()
    assert not settings.smtp_enabled
    assert settings.smtp_security is None
    monkeypatch.setenv("SMTP_HOST", "relay")
    assert Settings().effective_smtp_security is SmtpSecurity.STARTTLS


def test_NFR_04_smtp_password_is_refused_without_tls() -> None:
    with pytest.raises(ValidationError, match="SMTP_SECURITY=starttls or ssl"):
        Settings(
            smtp_host="relay",
            smtp_security=SmtpSecurity.NONE,
            smtp_username="crm",
            smtp_password=SecretStr("secret"),
        )


def test_A6_smtp_username_and_password_come_together() -> None:
    with pytest.raises(ValidationError, match="both SMTP_USERNAME and SMTP_PASSWORD"):
        Settings(smtp_host="relay", smtp_username="crm")
    with pytest.raises(ValidationError, match="both SMTP_USERNAME and SMTP_PASSWORD"):
        Settings(smtp_host="relay", smtp_password=SecretStr("secret"))


def test_A6_smtp_checks_do_not_apply_while_smtp_is_off() -> None:
    assert not Settings(smtp_host=None, smtp_username="crm").smtp_enabled


def test_NFR_04_production_refuses_placeholder_smtp_password() -> None:
    with pytest.raises(ValidationError, match="SMTP_PASSWORD"):
        Settings(
            env=Environment.PRODUCTION,
            database_url=REAL_URL,
            app_secret_key="x" * 48,
            app_encryption_key="y" * 48,
            smtp_host="relay",
            smtp_username="crm",
            smtp_password=SecretStr("change-me"),
        )
