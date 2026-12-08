# User acceptance checklist: Release 1 and its updates

For the owner and a few users from the Commercial team, on the staging stack (`scripts/staging.sh`, fictional data) or on production before real data is loaded. Each line is a requirement from `docs/01-requirements.md`; the automated tests already cover them (see `docs/Test_strategy.md`), so this is the business check: does it work the way the team works?

Mark each line ✅ accepted, ❌ not accepted (with a note), or — not checked. Try each area in Bulgarian and in English at least once.

## Sign-in and users

| # | Check | Req. | Result | Note |
|---|---|---|---|---|
| 1 | An Admin creates a user; the user sets a password from the link and signs in | FR-AUTH-02, FR-ADM-01 | | |
| 2 | Five wrong passwords lock the account for 15 minutes; an Admin can unlock it | FR-AUTH-01 | | |
| 3 | A user turns on two-factor sign-in, signs out and in with a code, then with a recovery code | FR-AUTH-07 | | |
| 4 | "Require two-factor sign-in for Admins" makes an Admin without it set it up first | FR-AUTH-07 | | |
| 5 | Roles behave as expected: a Sales Rep cannot change another rep's records; a Viewer cannot change anything | FR-AUTH-05 | | |
| 6 | The interface follows each user's language; Cyrillic and Latin search both work | FR-I18N-01, FR-PARTY-04 | | |

## Organizations, contacts and leads

| # | Check | Req. | Result | Note |
|---|---|---|---|---|
| 7 | Creating an organization with an existing name or EIK warns about the duplicate | FR-PARTY-01 | | |
| 8 | The organization page shows its contacts, leads, opportunities, activities and figures | FR-PARTY-03 | | |
| 9 | A lead is captured, contacted, qualified with BANT and converted into an organization, contact and opportunity | FR-LEAD-01..04 | | |
| 10 | A lead is disqualified with a reason and reopened | FR-LEAD-03 | | |

## Opportunities, activities and reports

| # | Check | Req. | Result | Note |
|---|---|---|---|---|
| 11 | The board shows the pipeline with totals; a card moves by dragging and with the "Move … to" list | FR-OPP-03, NFR-10 | | |
| 12 | Closing as lost asks for a reason; a manager reopens a closed opportunity | FR-OPP-05 | | |
| 13 | Stale opportunities are marked (threshold under Settings) | FR-OPP-06 | | |
| 14 | Activities and tasks on records; My tasks shows overdue tasks first | FR-ACT-01..03 | | |
| 15 | The dashboard and the win/loss report match what the team expects; every list exports to Excel | FR-REP-01..03 | | |
| 16 | An Excel tracker is imported with a preview of problems, and a batch is rolled back | FR-IMP-01 | | |

## Integrations (with the teams; `docs/integration-readiness.md`)

| # | Check | Req. | Result | Note |
|---|---|---|---|---|
| 17 | Each of Conclusion, ERP and Billing completes its checklist in staging | FR-INT-01..12 | | |
| 18 | The delivery log shows webhook attempts; a failed delivery can be redelivered; the banner warns about failures | FR-INT-08, 12 | | |

## AI assistant

OpenRouter credits are available since 2026-11-18: the key in `.env` is funded and calls are served by Cerebras. Open question 1 is approved: switch the assistant on with `AI_ENABLED=true` (operations guide 8).

| # | Check | Req. | Result | Note |
|---|---|---|---|---|
| 19 | Questions in Bulgarian and English about the team's own pipeline get correct answers with links | FR-AI-02, 06 | | |
| 20 | On an opportunity, "Draft a follow-up email" gives a usable draft; "Save as note" stores the edited text | FR-AI-03, 04 | | |
| 21 | The live evaluation (`docs/assistant-eval.md`) passes with the production model | FR-AI-02 | ✅ 20/20 on 2026-11-18 (funded account, Cerebras); latest runs 2026-11-22: 38/38 gpt-oss-120b, 38/38 Gemini 3.5 Flash, 37/38 NVIDIA Nemotron 3 Ultra | Rerun after any prompt, tool or model change |
| 21a | An Admin switches the AI model in **Settings**; the next answer of another user names the new model under the question box; options without a key are greyed out and the "may keep prompts" warning appears (R1.1) | FR-AI-10 | | Check the provider terms (and DPO approval) before choosing a free or Gemini option with real data |

## Administration, privacy and operations

| # | Check | Req. | Result | Note |
|---|---|---|---|---|
| 22 | The audit log shows changes, sign-ins and exports, with filters | FR-ADM-03 | | |
| 23 | A contact's personal data is exported, and the contact is anonymized | FR-ADM-04 | | |
| 24 | Nightly backups appear in the backup directory; the restore drill is repeated on the production server | NFR-07 | | |
| 25 | Pages respond quickly with real data volumes (lists and search under half a second) | NFR-01 | | |
| 26 | The open items in `docs/security/asvs-l1.md` are decided | NFR-04 | | |

## Since Release 1 (v1.1.0 to v1.6.1)

Added after the Release 1 sign-off (see `docs/release-notes.md`). The automated tests cover them; this is the same business check.

| # | Check | Ref. | Result | Note |
|---|---|---|---|---|
| 27 | The assistant prepares a task, a stage move and a logged call as cards; nothing changes until **Confirm**; the audit log shows the change as made via the assistant (v1.1) | FR-AI-09 | | |
| 28 | Search shows results while typing; **/** jumps to the box; a task created with **Tomorrow 09:00** gets that due date (v1.1) | UI loop 4 | | |
| 29 | A card moved on the board, a stage clicked on the sales path and a ticked task each show **Undo**, which puts it back (v1.1) | UI loops 4–5 | | |
| 30 | **Theme**: **Dark** and **Same as system** work and are remembered after a reload; pages stay readable (v1.2) | C-02 | | |
| 31 | **Ctrl+K** (Cmd+K) opens the commands box: go to a page, start a new record, find a record by name; a Sales Rep sees no admin pages there (v1.2) | C-04 | | |
| 32 | **Filter cards…** and **Needs attention** narrow the board; the column totals stay those of the whole stage (v1.2) | UI loop 6 | | |
| 33 | The pencil changes an amount, a next step and a lead's phone in place; a closed deal and a Viewer have no pencils (v1.2) | UI loop 6 | | |
| 34 | As an Admin, **System status** shows the database, the background worker, webhook problems and the version; with the `worker` service stopped and then a record changed, the worker shows **Behind** after 2 minutes and **Stopped** after 10, and **Working** again once it is started (v1.3) | C-05 | | Try on staging |
| 35 | On **Users**, the **Locked** status lists an account after five wrong passwords; **Active** no longer lists it (v1.4) | C-09 | | |
| 36 | A webhook delivery that keeps failing shows on **Integrations**, in the banner and on **System status** until 24 hours after it gives up (v1.4) | FR-INT-08 | | With check 18 |
| 37 | With a failing delivery, the banner's **Open the delivery log** shows only failing deliveries (**Failing** filter); with a suspended subscription alone, the banner reads **Webhook subscriptions are suspended**, **Open Integrations** leads to the client's **suspended** badge, and no "0 failing" count shows anywhere (v1.5) | FR-INT-08 | | With checks 18 and 36 |
| 38 | With the mail settings filled in (operations guide 2.1), `send-test-email` reports **Sent**; a new user receives the set-password email, and **Forgot your password?** sends a reset email that works (v1.6) | FR-AUTH-02, A6 | ✅ Passed 2026-12-07 (owner, local stack) | Company relay, or Gmail as a fallback with IT/DPO agreement (ADR 0034). Run with Gmail (`smtp.gmail.com:587`, App Password) after PR #50; IT/DPO agreement still to be recorded |
| 39 | After `scripts/start-linux.sh` (or the Mac or Windows script) on a release tag, **System status** shows that version (for example **1.6.1**) and a build code, not **0.1.0** / **dev** (v1.6.1) | C-05 | ✅ Passed 2026-12-08 (owner, local stack) | Shows **1.6.1**; stack built with `scripts/start-mac.sh` from `main` |

## Open questions (requirements section 8)

Answered by the owner on 2026-11-18; recorded in `docs/01-requirements.md` and ADR 0028.

| # | Question | Status | Answer / decision | Affects |
|---|---|---|---|---|
| 1 | LLM data flow: DPO or security sign-off and a data-processing agreement for sending CRM content to OpenRouter and Cerebras | ✅ Answered | Approved. Switch on with `AI_ENABLED=true` and the key | Checks 19–21; `AI_ENABLED` |
| 2 | Sample copies of the current Excel trackers for the import templates | ✅ Answered | None shared; documented format with sample files (`docs/import-format.md`) | Check 16 |
| 3 | Default pipeline stages and probabilities | ✅ Answered | Defaults stay; Admins change them under **Stages** | Checks 11–13 |
| 4 | Internal SMTP relay for password and reminder emails | ✅ Answered | Optional setting; with it, security notices by email too. The company relay's details are still to come; Gmail is a documented fallback (ADR 0034) | Checks 1–2, 38; ASVS 2.2.3, 2.5.5 |
| 5 | Where nightly backups are stored, and who owns restore | ✅ Answered | Copied to another machine; 10 days on the server | Check 24 |
| 6 | Record visibility: everyone sees everything (A1), or restricted | ✅ Answered | A1 for now; restriction possible later (ADR 0028) | Check 5 |
| 7 | Data flows for Conclusion, ERP and Billing (purpose, records, identifiers, webhooks, contacts) | ⏳ Partly | Every integration scope for now; addresses and detailed flows still to come | Checks 17–18 |
| 8 | Company policy requiring OAuth 2.0 or mutual TLS instead of API keys | ✅ Answered | API keys; OAuth 2.0 or mutual TLS possible later (ADR 0028) | Checks 17–18 |

## Sign-off

| Role | Name | Date | Decision |
|---|---|---|---|
| Owner | | 2026-11-18 | Accepted with the listed items: open question 7 (team addresses and detailed flows), the off-server backup copy and production restore drill, the ASVS and manual accessibility items. `v1.0.0` tagged |

Tagged `v1.0.0` on 2026-11-18 (`docs/release-notes.md`; GitHub release `v1.0.0`).
