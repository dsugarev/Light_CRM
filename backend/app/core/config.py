"""Application settings, read from environment variables only (twelve-factor)."""

from enum import StrEnum
from functools import lru_cache
from typing import Self

from pydantic import Field, PostgresDsn, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Placeholder marker used in .env.example and in local defaults. The application
# refuses to start in production while any secret still contains it.
INSECURE_PLACEHOLDER = "change-me"


class Environment(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


class SmtpSecurity(StrEnum):
    """How the connection to the mail relay is protected."""

    STARTTLS = "starttls"  # plain connection upgraded with STARTTLS, usually port 587
    SSL = "ssl"  # TLS from the first byte (implicit TLS), usually port 465
    NONE = "none"  # no encryption: only for a relay that needs no sign-in


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", frozen=True)

    env: Environment = Environment.DEVELOPMENT
    app_version: str = "0.1.0"
    app_build: str = "dev"
    log_level: str = "INFO"

    # Origin users open the application on. Used for links in emails and for the
    # CSRF Origin check; extra trusted origins (e.g. the Vite dev server) can be added.
    public_url: str = "https://localhost"
    csrf_trusted_origins: list[str] = []

    # Signs opaque tokens such as sync cursors. Must be a long random value in production.
    app_secret_key: str = f"{INSECURE_PLACEHOLDER}-secret-key"
    # Encrypts secrets the application must read back, such as webhook signing secrets
    # (architecture 4.5). Changing it makes stored webhook secrets unreadable.
    app_encryption_key: str = f"{INSECURE_PLACEHOLDER}-encryption-key"

    # The application connects with a DML-only role; migrations use a separate
    # DDL role (architecture section 7, "Database").
    database_url: PostgresDsn = PostgresDsn(
        f"postgresql+asyncpg://crm_app:{INSECURE_PLACEHOLDER}@localhost:5432/crm"
    )
    migration_database_url: PostgresDsn | None = None
    database_pool_size: int = Field(default=10, ge=1)
    database_connect_timeout_seconds: float = Field(default=5.0, gt=0)

    health_check_timeout_seconds: float = Field(default=2.0, gt=0)

    # Sync mode only returns rows older than this, so a transaction that commits
    # late cannot slip behind a client's cursor (FR-INT-05 AC2).
    sync_safety_lag_seconds: float = Field(default=5.0, ge=0)
    worker_poll_interval_seconds: float = Field(default=5.0, gt=0)

    # Authentication (FR-AUTH-01..04). Session timeouts are runtime settings
    # (GET/PATCH /settings); these are fixed policy values.
    login_max_failed_attempts: int = Field(default=5, ge=1)
    login_lockout_minutes: int = Field(default=15, ge=1)
    password_set_token_hours: int = Field(default=72, ge=1)
    password_reset_token_hours: int = Field(default=2, ge=1)

    # Rate limits (API spec section 18).
    rate_limit_login_per_minute: int = Field(default=10, ge=1)
    rate_limit_password_per_15_minutes: int = Field(default=5, ge=1)
    rate_limit_user_per_minute: int = Field(default=600, ge=1)

    # Webhooks (API spec 19.6): hosts subscriptions may target, as exact names or
    # "*.suffix", separated by commas or spaces. Empty: no webhook URL is allowed.
    webhook_allowed_hosts: str = ""

    # AI assistant (architecture section 8, FR-AI-07/08). Off until the owner confirms the
    # LLM data flow (requirements section 8, question 1).
    ai_enabled: bool = False
    openrouter_api_key: SecretStr | None = None
    # Google AI Studio key for the Gemini option an Admin can choose (ADR 0031).
    gemini_api_key: SecretStr | None = None
    llm_model: str = "openrouter/openai/gpt-oss-120b"
    llm_provider: str = "cerebras"
    llm_timeout_seconds: float = Field(default=60.0, gt=0)
    # An OpenAI-compatible endpoint to use instead of OpenRouter's, e.g. a company gateway;
    # the end-to-end stack points it at the scripted server (app.llm.fake_server).
    llm_api_base: str | None = None
    # Development and end-to-end tests only: a scripted model instead of the provider.
    llm_fake: bool = False
    ai_daily_token_budget: int = Field(default=200_000, ge=1)
    ai_history_tokens: int = Field(default=8_000, ge=500)
    rate_limit_assistant_per_10_minutes: int = Field(default=20, ge=1)

    # Optional SMTP (A6): every flow works without it.
    smtp_host: str | None = None
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_from: str = "crm@localhost"
    # Unset: implicit TLS on port 465, otherwise STARTTLS (or none if SMTP_STARTTLS=false,
    # the older switch, kept so existing .env files mean what they meant).
    smtp_security: SmtpSecurity | None = None
    smtp_starttls: bool = True
    smtp_timeout_seconds: float = Field(default=10.0, gt=0)

    @property
    def smtp_enabled(self) -> bool:
        return bool(self.smtp_host)

    @field_validator("smtp_security", mode="before")
    @classmethod
    def _empty_smtp_security_means_default(cls, value: object) -> object:
        # docker-compose passes SMTP_SECURITY= when .env leaves it empty.
        return None if isinstance(value, str) and not value.strip() else value

    @property
    def effective_smtp_security(self) -> SmtpSecurity:
        if self.smtp_security is not None:
            return self.smtp_security
        if self.smtp_port == 465:
            return SmtpSecurity.SSL
        return SmtpSecurity.STARTTLS if self.smtp_starttls else SmtpSecurity.NONE

    @property
    def trusted_origins(self) -> frozenset[str]:
        return frozenset(
            {self.public_url.rstrip("/"), *(o.rstrip("/") for o in self.csrf_trusted_origins)}
        )

    @property
    def webhook_host_patterns(self) -> tuple[str, ...]:
        return tuple(
            h.strip().lower().rstrip(".")
            for h in self.webhook_allowed_hosts.replace(",", " ").split()
            if h.strip()
        )

    @property
    def is_production(self) -> bool:
        return self.env is Environment.PRODUCTION

    @property
    def effective_migration_database_url(self) -> str:
        return str(self.migration_database_url or self.database_url)

    @model_validator(mode="after")
    def _assistant_needs_a_model(self) -> Self:
        if self.llm_fake and self.is_production:
            raise ValueError("LLM_FAKE is for development and tests; refusing it in production")
        if (
            self.ai_enabled
            and not self.llm_fake
            and not self.openrouter_api_key
            and not self.gemini_api_key
        ):
            raise ValueError("AI_ENABLED needs OPENROUTER_API_KEY or GEMINI_API_KEY")
        return self

    @model_validator(mode="after")
    def _smtp_credentials_only_over_tls(self) -> Self:
        if not self.smtp_enabled:
            return self
        has_username = bool(self.smtp_username)
        has_password = bool(self.smtp_password and self.smtp_password.get_secret_value())
        if has_username != has_password:
            raise ValueError("Set both SMTP_USERNAME and SMTP_PASSWORD, or neither")
        if has_username and self.effective_smtp_security is SmtpSecurity.NONE:
            # ASVS 9.1.1, 9.2.1: a relay password never crosses the network unencrypted.
            raise ValueError("SMTP_USERNAME and SMTP_PASSWORD need SMTP_SECURITY=starttls or ssl")
        return self

    @model_validator(mode="after")
    def _refuse_default_secrets_in_production(self) -> Self:
        if not self.is_production:
            return self
        secrets = {
            "DATABASE_URL": str(self.database_url),
            "MIGRATION_DATABASE_URL": str(self.migration_database_url or ""),
            "SMTP_PASSWORD": (self.smtp_password.get_secret_value() if self.smtp_password else ""),
            "APP_SECRET_KEY": self.app_secret_key,
            "APP_ENCRYPTION_KEY": self.app_encryption_key,
        }
        insecure = sorted(name for name, value in secrets.items() if INSECURE_PLACEHOLDER in value)
        if insecure:
            raise ValueError(
                "Refusing to start with default secrets in production: " + ", ".join(insecure)
            )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
