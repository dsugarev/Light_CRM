# ADR 0034: SMTP transport security, and Gmail only as a fallback relay

Status: Accepted · Date: 2026-12-07 · Release 1 (v1.6.0) · Refines A6 and ADR 0028 item 4 (SMTP optional)

## Context
Email has been optional since Phase 1 (A6). With `SMTP_*` set, the CRM emails set-password and reset links (FR-AUTH-02) and sends security notices (ADR 0028, ASVS 2.2.3 and 2.5.5). Before this decision:
- only STARTTLS was possible. `SMTP_STARTTLS` existed in the settings, but `docker-compose.yml` never passed it to the containers, and there was no implicit TLS (port 465);
- with `SMTP_STARTTLS=false` and a password, the relay password would have crossed the network unencrypted;
- the real sending path had no tests, and operators had no way to check the settings except triggering a password reset.

The owner asked for the email setup to be completed and whether Gmail can be used. Requirements open question 4 asks for an *internal* relay. That relay has not been confirmed yet.

## Decision
1. **`SMTP_SECURITY`** = `starttls` | `ssl` | `none`.
   - Empty means `ssl` on port 465 and `starttls` otherwise.
   - The older `SMTP_STARTTLS=false` still means `none`, so existing `.env` files keep their meaning.
   - TLS always uses the system trust store and checks the host name. If the relay does not offer STARTTLS, sending fails; it never falls back to plain text.
2. **No relay password without TLS.**
   - The settings are refused (the application does not start) when `SMTP_USERNAME`/`SMTP_PASSWORD` are set together with `SMTP_SECURITY=none`.
   - They are also refused when only one of the two is set.
   - `SMTP_PASSWORD` is a secret value: it does not appear in the settings' representation, and production refuses the `change-me` placeholder.
3. **`python -m app.cli send-test-email --to …`** sends one message and prints the relay's answer (for example Gmail's "Application-specific password required"). It prints why invalid settings are refused without echoing them.
4. **Gmail is a documented fallback, not the target.**
   - The target is the company's internal relay (open question 4).
   - Until that relay is available, a dedicated Google account may be used: `smtp.gmail.com`, port 587 (`starttls`) or 465 (`ssl`), with an App Password.
   - The operations guide (section 2.1) lists the conditions: a dedicated mailbox, IT/DPO agreement, and the limits.
   - Moving to the internal relay later is a configuration change only.

## Consequences
- With Gmail, the CRM's email goes through Google: password links (valid 72 hours for new accounts and 2 hours for resets), security notices, and the users' names and addresses. That is a data flow outside the company. It is listed in operations guide section 7 and needs the same agreement as any other external processor.
- Google's sending limits are generous for about 20 users. Google can change its sign-in rules for App Passwords; if it does, `send-test-email` shows the error. OAuth 2.0 (XOAUTH2) is not supported. Adding it would need a new dependency and a new ADR.
- **Found in the first live Gmail test (2026-12-07):** the messages had no `Date` or `Message-ID` header, because `smtplib` adds neither. Gmail relayed them, and the company's mail filter then held them without a bounce, while mail written in the Gmail web interface arrived. The mailer now sets both. The `Message-ID` uses the sender's domain.
- No API, database or frontend change.
