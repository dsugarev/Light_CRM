# Release notes

## v1.6.1: System status shows the release version (tagged 2026-12-07 on `main` d823b3b; PR #53)

### For IT (operators)
- **System status** (and `GET /api/v1/system/status`) shows the release, such as `1.6.0`, and the commit as the build, instead of `0.1.0` / `dev`. The start and staging scripts take both from git (`scripts/app-version.sh`), and the backend image keeps them.
- If you build with `docker compose` directly, run `source scripts/app-version.sh` first (operations guide, section 4). Otherwise the version stays `0.1.0`.
- No API, database or screen change.

## v1.6.0: Email setup completed; Gmail as a fallback (tagged 2026-12-07 on `main` ca2ab63; PRs #49, #50 and #51)

### For IT (operators)
- **New settings:** `SMTP_SECURITY` (`starttls`, `ssl` or `none`) and `SMTP_TIMEOUT_SECONDS`, now passed to the containers. Leave `SMTP_SECURITY` empty for `ssl` on port 465 and `starttls` otherwise. Implicit TLS on port 465 is new. The relay's certificate is always checked, and sending never falls back to plain text.
- **New command:** `docker compose exec backend python -m app.cli send-test-email --to you@company.bg` sends one message and shows the relay's answer.
- **Stricter settings:** the backend refuses to start when a relay username or password is set without TLS (`SMTP_SECURITY=none` or the older `SMTP_STARTTLS=false`), or when only one of username and password is set. Check `.env` before upgrading if you use either.
- **Gmail** works as a fallback until the company relay is available: a dedicated account with an App Password, `smtp.gmail.com` on 587 or 465. Get IT and the DPO to agree first: password links and notices then go through Google. Steps and an error table are in operations guide section 2.1 (ADR 0034).
- **Fix:** emails now carry the `Date` and `Message-ID` headers the email standard requires. Without them, the company's mail filter held the CRM's emails sent through Gmail without telling anyone. This affected every email since email was added (Phase 1), whatever the relay.
- No API, database or screen change. Users see emails only when the relay is configured, as before.

## v1.5.0: Webhook problems you can act on; Bulgarian gender agreement (tagged 2026-12-06 on `main` f8b8fd0; PRs #46 and #47)

### For users
- **Archived records** are labelled **Archived** in the lead and opportunity lists (shown with **Show archived**).
- **Bulgarian:** labels agree in gender with the record: "Архивирана" for an organization or opportunity, "Архивиран" for a lead or contact, on lists, detail pages, the activity timeline and duplicate warnings. Counts use the singular for one ("1 неуспешна доставка").

### For administrators
- **Delivery log:** the **Status** filter has **Failing**: the deliveries the warnings count (retrying now, or failed in the last 24 hours; test events excluded).
- **Banner and System status:** they name only the problems there are, with a link for each: **Open the delivery log** opens the log filtered to **Failing**; **Open Integrations** appears when a subscription is suspended. With only a suspension, the banner's title is **Webhook subscriptions are suspended**.
- **Integrations list:** separate badges for failing deliveries and suspended subscriptions, never "0 failing".
- **A client's webhooks:** each subscription counts the deliveries created in the last 24 hours as delivered, **not delivered** (retrying or failed) and waiting.
- **Import rollback:** the summary counts archived, reverted and kept records with correct plurals (and gender in Bulgarian).
- API, additive: `failing` value for the `status` filter of `GET /api/v1/webhook-deliveries` (Admin only, closed to integration clients). No configuration or database change.
- The user manuals' screenshots and PDFs are retaken for v1.4.0 and these changes.

## v1.4.0: Locked-users filter; failing deliveries counted from the failure (tagged 2026-12-06 on `main` 1f02c30; UI loop 8, PRs #43 and #44)

### For administrators
- **Users:** the **Status** filter has **Locked**, listing accounts blocked now after wrong passwords. **Active** now lists only accounts that are neither locked nor deactivated, as the badges show.
- **Webhook problems:** a failed delivery now counts as failing for 24 hours from when it failed, so a delivery that gives up after 72 hours of retries is shown, not only its suspended subscription. This affects the Integrations page, the banner and badge, and **System status**.
- API, additive: optional `is_locked` filter on `GET /api/v1/users`. No configuration or database change.

## v1.3.0: System status page for Admins (tagged 2026-12-06 on `main` 895fd86; UI loop 7, PR #41)

### For administrators
- **System status** under **Administration** shows whether the database works, whether the background worker is sending webhooks (**Working**, **Behind**, **Stopped**), failing deliveries and suspended subscriptions, and the version and build. It checks again every 30 seconds; **Check now** checks at once.
- New endpoint `GET /api/v1/system/status` (Admin only, closed to integration clients). The change is additive; there is no configuration or database change.

## v1.2.0: Dark theme, command palette, board filter and inline editing (tagged 2026-12-06 on `main` ca37ff8; UI loop 6, PR #38)

### For users
- **Dark theme:** under your name, **Theme** offers **Same as system** (the default), **Light** and **Dark**. The choice is remembered in the browser.
- **Commands (Ctrl+K, or Cmd+K on a Mac):** go to any page you may open, start a new record, switch the theme, reopen a recently viewed record or find a record by name, without the mouse. **Commands…** under your name opens it too.
- **Board filter:** the **Filter cards…** box keeps the cards whose name, organization or owner matches, as you type; **Needs attention** shows stale deals only. Each column says how many cards match; its totals stay those of the whole stage.
- **Change a field in place:** on an open opportunity, the amount, expected close date, competitor and next step; on a lead, the company, contact name, email, phone and estimated value. Click the pencil next to the value (or double-click it), type, and press **Enter**.

### For administrators
- No configuration, database or API change. The theme choice is stored in each browser only.

## v1.1.0: Assistant actions with confirmation, a choice of AI model, and a faster interface (tagged 2026-12-06 on `main` 60b61c5; Phases 9 and 10, R1.1; UI loops 4 and 5, PRs #33, #35 and #37)

### For users
- **The assistant can do things for you.** Ask it to create a task, log a call, move or close a deal, create a lead, organization or contact, reassign a record, and more.
  - It shows a **card** with exactly what will happen; nothing changes until you press **Confirm**.
  - It works with your permissions, and confirmed changes are audited as yours "via assistant".
  - Admins can also manage users, settings, lists and stages this way.
- **Kept on the screens:** password links, API keys, GDPR tools and imports.
- **Better answers:** the assistant finds contacts, a colleague's records, win/loss and conversion figures and an organization's full history (PR #28). An answer built on a tool call the model only imagined is never shown.
- **The model in use is shown** under the question box (Phase 10).
- **The assistant answers more questions** (ADR 0032): the team's and a colleague's tasks (open, overdue, due or logged in a period), the pipeline stages and the lists. Admins can also ask about users (how many, roles, locked or deactivated accounts) and the current settings and AI model.
- **Search shows results as you type** (UI loop 4):
  - Matching organizations, contacts, leads and opportunities appear under the box in the top bar.
  - Use the arrow keys and **Enter**, or click, to open one; **See all results** opens the results page.
  - Press **/** anywhere outside a text field to jump to the search box.
- **The pipeline board answers at once:**
  - A moved card goes to its new column immediately and is highlighted for a moment. The column totals update a moment later.
  - The confirmation has **Undo**, which puts the card back.
  - Closing as Won has no Undo, because reopening is a Sales Manager's action.
- **The sales path answers at once too** (UI loop 5, PR #35): on an opportunity's page, a stage chosen on the path or in the **Stage** list shows immediately, and the confirmation has **Undo**.
- **Tasks:**
  - Ticking a task off shows at once, and the confirmation has **Undo**, even after the task has left **My tasks**.
  - When you create a task, **Today 17:00**, **Tomorrow 09:00** and **In a week** fill the due date in one click.
  - The cursor starts in **Subject** when you log an activity.

### For administrators
- **Choose the AI model for everyone** in **Settings → AI assistant** (Phase 10, FR-AI-10, ADR 0031):
  - NVIDIA Nemotron 3 Ultra, free, through OpenRouter: **the new default** (migration `0014` switches installations still on gpt-oss-120b);
  - gpt-oss-120b through OpenRouter and Cerebras (the default until now);
  - Gemini 3.5 Flash through Google, with the new `GEMINI_API_KEY` in `.env`.

  A model without its key is greyed out. The free and Gemini options are marked "the provider may keep or use prompts": check with the DPO before using them with real data (operations guide 8.1).
- **Live evaluation** (28 questions, `docs/assistant-eval.md` run 6): Gemini 3.5 Flash 28/28, Nemotron 3 Ultra 28/28, gpt-oss-120b 27/28 (one case that passes on rerun). The free Nemotron model needs an OpenRouter account with at least 10 USD of credits bought, or OpenRouter allows only 50 free requests a day.
- Three additive migrations (`0012_assistant_actions`, `0013_ai_model_setting`, `0014_free_model_by_default`).
- The assistant uses about 12,000 tokens per answer; consider raising `AI_DAILY_TOKEN_BUDGET` (default 200,000, roughly 16 answers per user per day).

### Fixes
- **A change made at the same moment as a colleague's no longer fails with an error** (ADR 0033).
  - Before: when two people (or the board and a person) changed the same opportunity at once, the second change could answer "Something went wrong" (500).
  - Now it answers as intended: someone else changed the record, here is the latest version.
  - The same protection covers leads, organizations, contacts and users.
- **No API change:** `/api/v1` now returns the documented `409 conflict.version_mismatch` instead of a 500.
- **Libraries updated for security advisories:** patched versions of two libraries used by the build and lint tools (`cross-spawn`, `minimatch`), and of `filelock`, which the AI client library uses (4.2.11 to 4.3.0, a minor update).

## v1.0.1: Release 1 completion (tagged 2026-11-22 on `main` 56cfa38; PRs #24, #25 and #26)

Interface improvements after v1.0.0, the remaining Release 1 items that could be done without other teams, and manuals for new users. No database migration. The API change is limited to the export endpoints, which integrations can't call. Upgrade as in the operations guide, section 4.

### For users
- **Look and feel:**
  - a warm colour scheme with a terracotta brand colour;
  - colour-coded statuses;
  - larger touch targets on tablets;
  - lists that stay readable on narrow screens;
  - subtle loading and page transitions, which respect "reduce motion".
- **Getting around faster:**
  - a clickable **sales path** on opportunities;
  - click anywhere on a list row to open the record;
  - dashboard figures that open the list behind them;
  - **recently viewed** records on the home page;
  - page titles in browser tabs;
  - empty lists that suggest the next step.
- **Password strength** bar when setting or changing a password.
- **Exports follow the role matrix** (requirements section 4):
  - Viewers can no longer export;
  - a Sales Rep's export contains only their own records, and the screen says so;
  - Sales Managers and Admins export everything, as before.
- **Accessibility:** tables that scroll sideways can be scrolled by keyboard. The organization page no longer scrolls sideways at 200% zoom.
- **User manuals** for each role, with screenshots and PDFs, in `docs/manual/`.

### Release 1 items still open (need people outside the team)
- **The integrating teams' addresses and detailed flows (open question 7).** After that, narrow the integration scopes.
- **IT:** the nightly copy of backups to another machine, and a restore drill on the production server (operations guide, section 5).
- **ASVS 8.3.3:** a privacy notice text from the DPO, to be linked from the sign-in page.
- **Accessibility:** a screen-reader walkthrough by a person (`docs/accessibility.md`, "Results"). Zoom and 1024 px checks are done.

## v1.0.0: Release 1 (tagged 2026-11-18 on `main` 026719d after the owner's acceptance)

The first release of Light CRM: lead and opportunity management for the Commercial team, an AI assistant, and an integration API for Conclusion, ERP and Billing. On-premises, one Docker Compose stack.

### What is in it
- **Accounts and access** (Phases 1, 8a): invitation links, password policy, lockout, session timeouts, four roles, optional two-factor sign-in (can be required for Admins), audit log of every change, sign-in and export.
- **Organizations and contacts** (Phase 2): duplicate warnings across scripts, the organization 360 view, search in Cyrillic and Latin.
- **Leads** (Phase 3): capture, BANT qualification, lifecycle, assignment, conversion.
- **Opportunities and activities** (Phase 4): configurable pipeline, Kanban board (drag or choose), closing with reasons, stale marking, notes, calls, meetings, emails, tasks and record timelines.
- **Reports, export and import** (Phase 5): dashboard, win/loss report, Excel/CSV export of every list, Excel/CSV import with preview and rollback.
- **Integration API** (Phase 6): one API for the web app and integrated systems, scoped API keys, sync mode, external IDs, idempotency, signed webhooks with retries and a delivery log, an integration guide and Postman collection.
- **AI assistant** (Phase 7): chat drawer with streamed answers from read-only tools, record context, drafts saved as notes on request, daily budgets. Off by default.
- **Hardening** (Phase 8): GDPR export and anonymization; OWASP ASVS Level 1 review; accessibility checks; backup restore drill; operations, user (English, Bulgarian) and integration-readiness guides.

### Owner answers to the open questions (2026-11-18, ADR 0028)
The assistant's data flow is approved; a documented import format with samples replaces tracker copies; the default stages stay (editable); SMTP is optional and adds security notices; backups stay 10 days on the server and are copied to another machine; everyone sees everything for now; the integrations get every integration scope for now; API keys stay, with OAuth 2.0 or mutual TLS possible later.

### Before go-live (owner)
- The integrating teams' addresses and detailed flows (open question 7).
- The ASVS open items (`docs/security/asvs-l1.md`) and the manual accessibility checks (`docs/accessibility.md`).
- The live assistant evaluation passed 20/20 on 2026-11-18 (`docs/assistant-eval.md`); rerun it before switching the assistant on in production.
- The user acceptance checklist (`docs/acceptance-checklist.md`): accepted by the owner on 2026-11-18; `v1.0.0` tagged.

### Upgrading from a pre-release build
Follow the operations guide, section 4. After this release's upgrade, restart `proxy` and `backup` (`docker compose restart proxy backup`): the Content-Security-Policy and the certificate mount changed.
