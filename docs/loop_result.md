# CRM UI improvements — loop results

A loop applying CRM UI best practices to Light CRM after the UI polish (PR #22). Branch `ui-improvements`, stacked on `ui-polish`.

**Rules kept:**
- frontend changes only, with no new endpoints or dependencies;
- nothing from the owner-decision list (`docs/loops/ui-polish-backlog.md` section C: branding, dark mode, command palette, system status page, sign-in notice);
- tests with every change, the full quality gate, and documents kept current (`docs/Plan.md`, `docs/Test_strategy.md`).

## Iteration 1 — page titles and contact details as links (2026-11-18)

| Best practice | Before | After |
|---|---|---|
| Every page names itself in the browser tab (WCAG 2.4.2 *Page Titled*; several CRM tabs stay apart) | Every tab said "Light CRM" | "Leads · Light CRM", "Акме ЕООД · Light CRM", "Вход · Light CRM": the page header's title, in the user's language. Error and not-found pages too |
| One click to act on a record's details | Email was a link on contacts and leads; phone only on contacts; the organization website and the emails in an organization's contact list were plain text | Email (`mailto:`), phone (`tel:`, dialled without spaces or punctuation) and website links on contact, lead and organization pages and in the organization's contact list |
| External links are safe | — | Websites open in a new tab with `rel="noopener noreferrer"`. A missing scheme becomes `https://`. Anything that is not `http`/`https` (for example `javascript:`) stays plain text |

**Code:**
- `frontend/src/components/usePageTitle.ts`, used by `PageHeader`, `AuthCard` and `ErrorMessage`; `AppLayout` no longer overwrites the title.
- `frontend/src/components/ContactLinks.tsx` (`EmailLink`, `PhoneLink`, `WebsiteLink`) and `frontend/src/lib/url.ts` (`websiteHref`).
- Used in `features/leads/LeadPage.tsx`, `features/organizations/OrganizationPage.tsx` and `features/contacts/ContactPages.tsx`. Empty values still show "Not set".

**Tests:**
- `src/components/pageTitlesAndLinks.test.tsx`, 13 cases:
  - titles on a list, a record, sign-in in Bulgarian and the not-found page;
  - `tel:` digits, `mailto:`, the website link target and `rel`;
  - only http(s) addresses become links; `javascript:` stays text; empty values render nothing.
- `e2e/shell.spec.ts`: "the browser tab names the page" (Leads, then Audit log).

**Gate:**
- Frontend: lint, prettier, typecheck, Vitest 270/270, i18n 1200 keys.
- Playwright Chromium: 45/48 in a run that took 4.1 minutes under host load. The 3 failures were timeouts in the accessibility, assistant and identity specs, which this change does not touch; they passed alone (10/10).
- Visual 4/4 (no baseline changed); backend pytest 1305 passed.

## Iteration 2 — recently viewed records (2026-11-18)

| Best practice | Before | After |
|---|---|---|
| Get back to what you were working on in one click | Users had to search or browse lists again | A **Recently viewed** card on the home page: the last 8 organizations, contacts, leads and opportunities this user opened, newest first, with type and "x minutes ago", kept current across tabs |
| Shared-computer privacy | — | Kept per user in this browser only (`localStorage`, never sent to the server), cleared on sign-out |
| No dead links | — | A record that answers 404 (deleted) is dropped from the list when it is opened |

**Code:**
- `frontend/src/features/recent/`:
  - `recentRecords.ts`: the per-user store (max 8, deduplicated, `clearAllRecent`);
  - `useRecentRecords.ts`: `useSyncExternalStore` over the `storage` event and a same-tab event, plus `useTrackRecent`, called by the organization, contact, lead and opportunity pages once the record has loaded;
  - `RecentlyViewed.tsx`: the home page card.
- `AppLayout` clears the list on sign-out.
- New texts `home.recent.*` in en/bg.

**Tests:**
- `src/features/recent/recentlyViewed.test.tsx`, 7 cases:
  - nothing shown before a record is opened;
  - opened records are listed newest first without duplicates, with the right links and types;
  - only the latest 8 are kept;
  - each user's records stay apart;
  - a 404 record is forgotten;
  - sign-out clears the list;
  - Bulgarian type labels.
- The two 768 px home baselines were updated: the visual test opens records before that pass, so the (masked) card now appears there. The visual suite then passed twice in a row.

**Gate:**
- Frontend: lint, prettier, typecheck, Vitest 277/277, i18n 1205 keys.
- Playwright Chromium 48/48. Visual 4/4 (twice).
- Axe on the home page with the card, en/bg at 1440 and 768 px: no violations.
- Backend: pytest 1305 passed.

## Iteration 3 — empty lists that say what to do next (2026-11-22)

| Best practice | Before | After |
|---|---|---|
| Distinguish "no matches" from "no records" and offer the next step | Every empty list said "Nothing to show." | With a search or filter active: "No records match the search or filters." and **Clear filters**. With no filter: "There is nothing here yet." and the create action (**New organization**, **New contact**, **New lead**, **New opportunity**) for users who may create; viewers get no create button |
| Clearing keeps the user's view | — | **Clear filters** removes search, filters and "show archived" and keeps the sort |

**Code:**
- `frontend/src/components/ListEmptyState.tsx`, on the organizations, contacts, leads and opportunities lists.
- `useListParams` gained `filtered` and `clear()`.
- **Defect found and fixed:** `SearchInput` was uncontrolled and kept its old text after the URL was cleared. It now follows its `value` when that changes from outside, without disturbing text that is still waiting for the 300 ms pause.
- New texts `states.noMatches`, `states.clearFilters`, `states.noRecords` in en/bg.

**Tests:**
- `src/components/listEmptyState.test.tsx`, 4 cases:
  - the create action is offered, and not to a viewer;
  - **Clear filters** keeps the sort and empties the search box;
  - Bulgarian.
- Two existing tests now expect the specific texts instead of "Nothing to show.". They check the same behaviour.
- 16 visual baselines (the four lists, en/bg, 1440/768) were updated after reviewing the new empty state. The suite then passed twice in a row.
- Axe on the filtered empty state (Bulgarian): no violations.

**Also fixed (found by this iteration's gate):** `tests/api/test_operations.py::test_housekeeping_removes_expired_sessions` failed from 2026-11-20 on. The worker purges by the system clock, but the session meant to survive expired 3 days after the fixed test date. It is now measured from the real clock, and the test still asserts one session removed and one kept (separate commit).

**Environment note:** the machine was restarted during this iteration. This wiped the scratchpad, including the local test database on port 5433 and the E2E admins' password. The test database now runs as a throwaway `postgres:18.7-trixie` container set up with `deploy/postgres/init-roles.sh`. The two local E2E admins got a new password, hashed by the backend's own Argon2 code. No project file changed for this.

**Gate:**
- Frontend: lint, prettier, typecheck, Vitest 281/281, i18n 1208 keys.
- Playwright Chromium 48/48. Visual 4/4 (twice).
- Backend: ruff, mypy, import-linter 14/14, pytest 1305 passed.

## Summary of the loop

| # | Improvement | Value |
|---|---|---|
| 1 | Descriptive browser-tab titles; email, phone and website as safe links | Orientation with several tabs (WCAG 2.4.2); one click to email, call or open a site |
| 2 | Recently viewed records on the home page | Get back to work in progress; per user, private to the browser, cleared on sign-out |
| 3 | Empty lists with a next step (clear filters or create) | Fewer dead ends; the search box now resets correctly |

All three are frontend-only, with no API change and no new dependency. Owner-decision items (backlog section C) were not built.

## After the loop — rebased on PR #22's CI fixes (2026-11-22)

PR #22's CI found two end-to-end failures; they are fixed on `ui-polish`, see `docs/loops/ui-polish-progress.md`:
- the contacts list now fits at 768 px;
- sign-in now reports a lost session even when `/me` is the first request to fail.

`ui-improvements` was rebased onto that. One conflict, in the contacts email column, was resolved by keeping both the narrow-screen classes and the email link. The housekeeping test fix, already on `ui-polish`, was dropped here as a duplicate.

Gate on the rebased branch:
- Vitest 282/282, i18n 1208 keys;
- Playwright Chromium 47/48: one sign-in "Welcome" timeout in `opportunities.spec.ts`, which passed alone twice;
- visual 4/4;
- pytest 1305 passed.

---

# Loop 2 — colour, responsive layout and motion (started 2026-11-22)

Prompt: apply CRM UI best practices for the **colour scheme**, **responsive design** and **interface dynamics**, keep every document current, and record each improvement here. Three iterations, same branch (`ui-improvements`).

**Rules kept** (same as loop 1):
- frontend only, with no endpoint, API change or new dependency;
- no owner-decision item from `docs/loops/ui-polish-backlog.md` section C. In particular, the brand colour (C-01, the `--brand` token stays neutral) and dark mode (C-02, no theme switch) are **not** part of "improving the colour scheme";
- tests with every change and documents kept current.

**Plan:**

| Iteration | Theme | Scope |
|---|---|---|
| 1 | Colour | Semantic status colours (success, warning, info) as theme tokens with tested contrast; status badges use them consistently |
| 2 | Responsive | Lists, record pages and forms at tablet width and below (NFR-11: "usable down to tablet width") |
| 3 | Dynamics | Subtle transitions and loading feedback that respect `prefers-reduced-motion` |

## Loop 2, iteration 1 — semantic status colours (2026-11-22)

| Best practice | Before | After |
|---|---|---|
| Colour carries meaning, consistently, across the CRM | Statuses were grey (`secondary`), black (`default`), outlined or red. "Won" was black, "Qualified" black, "Active" grey. Green existed only as an icon/dot colour | Three status tokens next to `--destructive`: **success** (green), **warning** (amber), **info** (blue). Badge variants `success`, `warning`, `info` use the same light-tint pattern as `destructive` |
| One mapping per status, everywhere | Each page chose its own variant | Lead: *New* blue, *Contacted* neutral, *Qualified* green, *Converted* outlined, *Disqualified* red. Opportunity stage: open blue, *Won* green, *Lost* red; *Needs attention* (stale) amber. Imports: steps in progress blue, *Imported* green, *Rolled back* outlined. Webhook deliveries: *Delivered* green, *Retrying* amber, *Failed* red, *Waiting* outlined. *Active* users, clients, subscriptions and reference values green |
| Contrast is tested, not assumed (WCAG 1.4.3, NFR-10) | The success green (emerald 500) was 2.5:1 on white. That was acceptable for an icon next to text, too low for text | Green and amber 800 and blue 700: 7.1, 7.1 and 6.8:1 on white, and 6.1, 6.1 and 5.8:1 on the 10% badge tint. A unit test reads the tokens from `src/index.css` and fails below 4.5:1 |
| Never colour alone (WCAG 1.4.1) | — | Every coloured badge keeps its text label; colour only adds a faster scan |

**Code:**
- `frontend/src/index.css`: `--success` darkened; `--warning` and `--info` added, with dark-theme values for completeness (no theme switch is offered).
- `frontend/src/components/ui/badge.tsx`: variants `success`, `warning`, `info`.
- `LeadStatusBadge`, `StageBadge`/`StaleBadge`, the new `features/imports/ImportStatusBadge.tsx` (used by the imports list and the batch page), the delivery status badge, and the active badges on users, integration clients, webhook subscriptions and reference lists.
- The darker green also applies to the password checklist ticks, the API status dot and the *Won* column border on the board.

**Tests:**
- `src/app/statusColors.test.tsx`, 8 cases:
  - NFR-10: success, warning, info and destructive keep 4.5:1 on white and on their 10% tint (computed from the OKLCH tokens in `index.css`); the helper is checked against black on white = 21:1;
  - the lead, stage/stale and import status mappings.

**Gate:**
- Frontend: lint, prettier, typecheck, Vitest 291/291 (38 files), i18n 1208 keys.
- Backend: not touched in this iteration.
- **Not run: Playwright journeys and visual baselines.** The E2E admins' password is not recorded, and creating separate loop-only admin accounts was refused by the session's permission policy. The visual baselines that show status badges (lists, home, record pages) are expected to change. To run: set `E2E_ADMIN_EMAIL_EN/_BG` and `E2E_ADMIN_PASSWORD`, then `pnpm e2e` and `pnpm e2e:visual`, review the diffs, and update with `--update-snapshots` if correct.
- The production-like stack was rebuilt with these changes (https://localhost).

## Loop 2, iteration 2 — touch tablets and narrow screens (2026-11-22)

NFR-11 asks for layouts "usable down to tablet width". Tablets are touch devices, so this iteration covers touch target size as well as width.

| Best practice | Before | After |
|---|---|---|
| Touch targets big enough for a finger (WCAG 2.5.8 needs 24 px; 44 px is the usual touch guideline) | Buttons were 32 px (small 28 px), inputs and selects 32 px, icon buttons 24-36 px, on every device | On a **coarse pointer** (touch screen) buttons, inputs and selects are 44 px, small buttons 40 px and the smallest icon buttons 32 px. Mouse users keep the compact desktop sizes, so lists stay dense where a pointer is precise. Measured in Chromium: 32 px with a mouse, 44 px with touch emulation |
| No sideways page scroll on a narrow screen | The search box in every list's filter bar had a fixed 20 rem (320 px) minimum, wider than the content of a 360 px phone | It keeps 20 rem when there is room and takes the full width when there is not. Sign-in at 360 px: no horizontal overflow |
| Pagination fits | "Page 1 of 4 · 100 records" and the two buttons never wrapped | The summary and buttons wrap onto two lines when needed |
| Tell the user a table has more columns | A table wider than the screen scrolled sideways with nothing to show it | A soft shadow appears on the edge where more columns are hidden and disappears at either end (CSS only: covers that scroll with the content, `scroll-shadow-x` in `index.css`) |
| Record details readable on a phone | Label and value side by side always. A long Bulgarian label took the width and squeezed the value; long emails could overflow | From the `sm` breakpoint (640 px) unchanged. Below it, each label sits above its value, and long values wrap. Organization, contact, lead, opportunity, user, audit entry and profile pages |
| Controls in a row line up | — | The password field's "Show password" button matches the field's height on touch too (found in the touch screenshot) |

**Code:**
- `frontend/src/components/ui/button.tsx`, `ui/input.tsx`, `NativeSelect.tsx`, `PasswordInput.tsx`: `pointer-coarse:` sizes (Tailwind 4 variant for `@media (pointer: coarse)`).
- `frontend/src/components/FilterBar.tsx`: `[&>input]:min-w-[min(20rem,100%)]`.
- `frontend/src/components/Pagination.tsx`: `flex-wrap`.
- `frontend/src/components/ui/table.tsx` and the `scroll-shadow-x` utility in `src/index.css`.
- `frontend/src/components/detailList.ts` (`detailListClass`), used by the seven record and detail pages.

**Tests:**
- `src/components/responsive.test.tsx`, 15 cases:
  - every button size (8) and the text input grow on a coarse pointer;
  - the search box minimum never exceeds the screen; pagination wraps; the table container carries the scroll hint;
  - the detail list stacks below `sm`; no feature page hard-codes the old two-column list; the four main record pages use the shared one.
- jsdom has no layout or media queries, so the rendering was measured in Chromium (Playwright library, sign-in page, which needs no account): desktop 1440 px (mouse) button and input 32 px; tablet 768 px and phone 360 px with touch emulation 44 px; no horizontal overflow at any width. The production build was checked for the `pointer: coarse`, `scroll-shadow-x`, stacked-list and search-box rules.

**Gate:**
- Frontend: lint, prettier, typecheck, Vitest 306/306 (39 files), i18n 1208 keys; production build.
- **Not run: Playwright journeys, axe and visual baselines**, for the same reason as iteration 1 (no E2E admin credentials in this session). Desktop baselines use a mouse pointer and are not expected to change from the touch sizes. The 768 px baselines may change where a table now shows its scroll shadow.
- Stack rebuilt (https://localhost).

## Loop 2, iteration 3 — interface dynamics (2026-11-22)

| Best practice | Before | After |
|---|---|---|
| Show that something is happening (Nielsen: visibility of system status) | Lists keep the previous rows while the next page, sort or filter loads (`keepPreviousData`), with no sign of loading: on a slow connection a click seemed to do nothing | While the previous rows are shown, the table is marked `aria-busy`, the rows dim to 60% and a thin blue bar slides above them. All of it starts only after 200 ms, so fast answers do not flicker. Organizations, contacts, leads, opportunities, users, audit log, imports and My tasks |
| Navigation reads as navigation | Pages swapped instantly | The page rises 4 px over 200 ms when the address changes (movement only, no fade; see "Defect found by the end-to-end run" below). A change of search, filter, sort or page keeps the same page (no fade), so working in a list does not flash |
| Feedback on pointer interaction | Sidebar links changed background abruptly | Sidebar links fade their hover and active background (150 ms) and are taller on touch (as in iteration 2). Buttons, rows and badges already had transitions and a 1 px press |
| Respect "reduce motion" (WCAG 2.3.3, user preference) | No handling: dialogs, the drawer, skeleton pulses and toasts always moved | With "reduce motion" set in the operating system, every animation and transition finishes at once (states still change, nothing moves) and the busy bar becomes a still line |

**Code:**
- `frontend/src/components/DataTable.tsx`: `busy` prop (track, bar, `aria-busy`, dimmed body). The eight lists pass `busy={query.isPlaceholderData}`.
- `frontend/src/index.css`: `busy-track`/`busy-bar` utilities with their keyframes; the `prefers-reduced-motion: reduce` block.
- `frontend/src/app/AppLayout.tsx`: the page wrapper keyed by path with `animate-in fade-in-0` (tw-animate-css, already a dependency).
- `frontend/src/app/AppNav.tsx`: link transition and touch padding.
- Not changed: the webhook deliveries page polls and keeps its rows with its own table, not `DataTable`; it has no busy bar yet.

**Tests:**
- `src/components/motion.test.tsx`, 6 cases:
  - a busy table has `aria-busy`, a dimmed body and the (hidden from assistive technology) bar; an idle one has none of these;
  - the lead list, end to end with MSW: **Next** marks the table busy while page 2 is held back, the old rows stay, and the busy state ends with the new rows;
  - the page wrapper is replaced when the path changes and kept when only the search changes;
  - the reduced-motion block and the 200 ms delay are in the theme.
- Checked in Chromium against the rebuilt stack (sign-in page): a button's `transition-duration` is 0.15 s normally and effectively zero with `reducedMotion: 'reduce'`.

**Gate:**
- Frontend: lint, prettier, typecheck, Vitest 312/312 (40 files), i18n 1208 keys, production build. The page wrapper now remounts a page on a path change, and no existing test was affected.
- **Not run: Playwright journeys, axe and visual baselines** (no E2E admin credentials in this session; see iteration 1). Playwright's screenshots stop CSS animations, so the fade and the busy bar should not destabilise the baselines.
- Stack rebuilt (https://localhost).

## Summary of loop 2

| # | Theme | Improvement | Value |
|---|---|---|---|
| 1 | Colour | Semantic status colours (green, amber, blue, red) with tested contrast, one mapping per status | Statuses scan at a glance, consistently; text contrast ≥ 5.8:1 and never colour alone |
| 2 | Responsive | Touch-sized controls on touch screens, no forced width on narrow screens, wrapping pagination, table scroll hint, stacked record details | Usable on tablets (NFR-11) and readable on phones, with desktop density unchanged |
| 3 | Dynamics | Busy state for updating lists, page fade-in, softer navigation feedback, reduced-motion support | The interface shows that it is working; motion is short, purposeful and can be switched off |

All three are frontend-only, with no API change and no new dependency. Brand colour (C-01) and dark mode (C-02) remain owner decisions.

**Open before merging** (owner or a session with credentials):
1. ~~Run `pnpm e2e` and `pnpm e2e:visual`~~ Done 2026-11-22, see below.
2. ~~Commit~~ Done 2026-11-22, one commit per iteration (`feat(ui): semantic status colours …`, `feat(ui): touch-sized controls …`, `feat(ui): busy state for updating lists …`) and this documentation commit.
3. Optional follow-up: the webhook deliveries page has its own table and no busy bar.

## Loop 2 — end-to-end run (2026-11-22)

Run on the committed branch (`6d42f62`) against the production-like stack with the scripted model (`docker-compose.e2e.yml`). Two loop-only admins (`e2e-loop-admin-en/bg@example.test`) were created by the owner with the CLI; their password is random and not recorded in the repository.

| Run | Result |
|---|---|
| Chromium journeys, first attempt | 18 passed, 30 failed: every failure was the sign-in rate limit ("Too many attempts"). The local `.env` keeps the production limit of 10 sign-ins per minute; CI raises it for E2E (`RATE_LIMIT_LOGIN_PER_MINUTE=500`, `RATE_LIMIT_PASSWORD_PER_15_MINUTES=500`). Not a product defect |
| Chromium journeys with CI's limits (temporary compose override, `.env` untouched) | **47/48 passed**, including all axe accessibility checks (NFR-10, UX-12), the UX-13 768 px layout check and the keyboard walkthroughs. 1 failure: `party.spec.ts` (en) waited 5 s for "Welcome" while the sign-in was still running (no error shown), the same timing flake recorded in loop 1 |
| `party.spec.ts` alone | 5/6 with default workers, then 9/9 (three repeats, two workers): the flake appears only under many parallel sign-ins (Argon2 hashing) |
| Visual baselines (`pnpm e2e:visual`) | **4/4 passed, no baseline changed.** The baseline pages show no status badges (lists open on their empty filtered state), and desktop runs use a mouse pointer |
| Firefox journeys | Not run: Firefox did not start in this session's sandbox ("Could not find profile folder", also with a different temp directory); all 43 failures were launch errors, no test executed. CI runs Firefox |

Afterwards the stack was returned to its normal configuration (default limits, no scripted model).

### Follow-up — defect found by the end-to-end run, and the sign-in wait (2026-11-22)

**Defect (loop 2, iteration 3):** the page **fade-in** made `shell.spec.ts` fail intermittently (about 1 run in 3): axe scanned the Contacts page while the fade was finishing and measured the pagination summary (`text-muted-foreground`, normally 4.6:1) at 4.35:1, slightly transparent. Any opacity animation lowers text contrast while it runs, and muted text has little margin. **Fix:** the page now enters with a 4 px rise (`slide-in-from-bottom-1`) and no opacity change. `motion.test.tsx` now also asserts there is no fade class.

**Test change:** `e2e/support.ts` `expectSignedIn` waits up to 15 s (was the 5 s default) for the home heading. Sign-in hashes the password with Argon2, which can take longer than 5 s when many specs sign in at once on a loaded machine. The assertion is unchanged.

**Runs (Chromium, scripted model, CI's sign-in limits):**

| Run | Result |
|---|---|
| Before the fix, default workers | 46/48: the axe contrast failure above, plus a sign-in timeout |
| Two runs while macOS background services held the load average at about 24 | 44/48 and 40/48: every failure a timeout (test 30 s or 120 s, browser launch 180 s), no assertion about the UI; not evidence either way |
| Shell, accessibility, 768 px layout and session specs, twice each, two workers | **18/18** |
| Full suite, two workers | **48/48** |
| Visual baselines | **4/4**, no baseline changed |
| Vitest | 312/312; lint, typecheck, i18n clean |

Firefox still could not start in this session's sandbox; CI runs it.

# Loop 3 — warm colours, interactivity, best-in-class CRM look (started 2026-11-22)

Prompt: apply a **warm colour scheme** to the interface, **add interactivity** to the screens with a look and feel like the best CRM products, keep every document current, and record each improvement here. Two iterations, same branch (`ui-improvements`).

**Owner decision taken by the prompt:** loop 2 kept the brand colour neutral because C-01 (company branding) was an owner decision. The owner now asks for a warm scheme, so this loop sets the brand colour and the neutral tones. The **logo and favicon** of C-01 still need company assets and are not invented here; the header shows a lettermark until then. Dark mode (C-02) is still not switched on; its tokens were only kept in step.

**Rules kept:**
- frontend only, with no endpoint, API change or new dependency;
- every text colour pair keeps 4.5:1 and every focus ring or chart mark keeps 3:1 (NFR-10), tested from the tokens;
- tests with every change and documents kept current.

**Plan:**

| Iteration | Theme | Scope |
|---|---|---|
| 1 | Warm colour scheme | Warm neutrals, terracotta brand, cream page with white panels, warm sidebar and active state, warm charts |
| 2 | Interactivity | Hover and press feedback, clickable rows and cards, and an interactive stage path on the opportunity record, as in leading CRMs |

## Loop 3, iteration 1 — warm colour scheme (2026-11-22)

**What leading CRMs do:** HubSpot, Pipedrive and Salesforce Lightning show lists and records as white panels on a lightly tinted page. One strong brand colour goes on primary actions and the active navigation item. Neutrals are tinted rather than pure grey. This iteration applies the same structure in warm tones.

**Changes** (`frontend/src/index.css` unless named):
- **Warm neutrals.** Every neutral token is a warm stone tone (hue 45–75, low chroma) instead of pure grey:
  - page `--background` is cream (`#fdfaf6`);
  - cards and popovers stay white;
  - text is a warm near-black;
  - muted text is a warm brown-grey;
  - borders and inputs are warm.
- **Terracotta brand.** `--brand` is `oklch(0.53 0.16 40)` (`#b4410d`), with a new `--brand-hover` / `--primary-hover` shade.
  - The primary button and the default badge darken on hover (`hover:bg-primary-hover`) instead of going 80% transparent, which on terracotta would drop the white text below 4.5:1.
  - The focus ring uses the brand colour: 5.4:1 on the page.
- **Warning moved off the brand hue.** The amber-orange warning (hue 46) was close to terracotta (hue 40). Warning is now yellow 800 (hue 62), so a "Needs attention" badge does not read as a brand accent. Contrast is 6.9:1 on white.
- **Warm sidebar and active page** (`AppNav.tsx`, `AppLayout.tsx`). The sidebar has its own cream surface.
  - The active page is a peach tint with terracotta text and a 3 px terracotta bar on its leading edge. The bar is an inset shadow, so the text does not shift.
  - Other links warm on hover.
- **Header and footer** are white with a hairline shadow. The app name has a terracotta lettermark (decorative, `aria-hidden`) until the owner supplies a logo.
- **Lists as panels.** A table directly on a page (not inside a card) sits on a white panel with a warm border, rounded corners and a soft shadow. This is a CSS rule in `index.css`, so every list gets it.
  - Table headers are small semi-bold muted text on a warm tint.
  - Rows are a little taller (`py-2.5`) and warm to peach on hover.
  - The scroll-shadow covers now carry the card colour.
- **Cards** get a hairline shadow (`ui/card.tsx`).
- **Warm charts.** The dashboard series are amber (totals) and deep terracotta (weighted), each with at least 3:1 against the card. The screen-reader table is unchanged.
- **Overlay** (dialog backdrop) uses the warm near-black instead of pure black.

**Defect caught and fixed during the iteration.** The first version made table headers uppercase with letter spacing and widened the cell padding. The UX-13 end-to-end check ("Bulgarian at 768 px: no sideways scrolling") then failed on four tables (leads, win/loss, webhook deliveries, stages), which scrolled by 11–37 px. Uppercase Cyrillic is wide. The headers are now small semi-bold text without uppercase, and the side padding is back to `px-2`. The check passes.

**Tests:**
- `src/app/warmTheme.test.ts` (32 cases) parses the tokens from `index.css`. It checks that:
  - every neutral token is warm-tinted;
  - the brand is terracotta and `--primary` follows it;
  - warning is at least 15° of hue away from the brand;
  - 14 text and surface pairs keep 4.5:1, plus the table-header tint and the hover tint;
  - the ring keeps 3:1 on page, card and sidebar;
  - the two chart series keep 3:1.
- `src/app/warmShell.test.tsx` (4 cases) checks the sidebar surface, the active and hover link classes, the decorative brand mark, and the primary hover shade.
- The contrast maths moved to a shared helper, `src/test/themeContrast.ts`. It also resolves `var(--other)` aliases. `statusColors.test.tsx` now imports it.

**Runs:**
- Frontend gate: lint, typecheck, Vitest 348/348, i18n 1208 keys.
- Chromium end-to-end (E2E stack with CI's sign-in limits): the first full run found the UX-13 defect above. After the fix, layout, accessibility (axe), shell and keyboard (focus contrast) passed 12/12.
- Visual (UX-14): every baseline changed, as intended. They were updated with `--update-snapshots`, and the next run passed 4/4.
- Firefox can't start in the sandbox and is left to CI.

## Loop 3, iteration 2 — interactivity like leading CRMs (2026-11-22)

**What leading CRMs do:**
- Salesforce shows a clickable "Path" of stages on every opportunity.
- HubSpot and Pipedrive open a record from anywhere on its row.
- CRM home pages use their KPI tiles as entry points.
- Kanban boards respond to hover and drag with lift and colour.

This iteration adds each of these through endpoints that already exist.

**Changes:**
- **Sales path on the opportunity page** (new `features/opportunities/StagePath.tsx`, used in `OpportunityPage.tsx`):
  - The active open stages run left to right in pipeline order, followed by an outcome step.
  - Passed stages are peach with a tick and a screen-reader "(passed)". The current stage is filled terracotta and marked `aria-current="step"`. Upcoming stages are muted.
  - The outcome step reads "Closed" (dashed) while the deal is open, and becomes "Closed Won" in green or "Closed Lost" in red when closed.
  - For someone who may edit the deal, every other open stage is a button named "Move to {stage}". It calls the existing `POST /opportunities/{id}/move` with the version (FR-OPP-02); on success the toast, the history and the badge refresh as before.
  - Viewers and non-owners see the path without buttons. Buttons are disabled while a move is pending.
  - On touch screens the segments are 44 px high. On narrow screens the path scrolls sideways inside its own strip, and the page itself doesn't scroll sideways.
  - The existing "Stage" list and **Move** button stay. They are the form way, and the journeys use them.
- **Clickable rows** (`DataTable` prop `rowHref`; organizations, opportunities, leads, contacts, users, imports):
  - A click anywhere on a row opens the record; Ctrl-click or Cmd-click opens it in a new tab.
  - Clicks on links, buttons, form controls and the row menu keep their own action, and selecting text in a row doesn't navigate.
  - The link in the row stays the keyboard and screen-reader way in, so there is no extra tab stop.
  - The row logic sits in a child component, so `DataTable` still works outside a router.
- **KPI cards as entry points** (`reports/Dashboard.tsx`):
  - "Open pipeline" opens the board, "Lead conversion rate" the leads, "Win rate" the win/loss report, and "My open tasks" the tasks, as before.
  - The label link is stretched over the card (`after:inset-0`), so each card is one tab stop named by its label.
  - The card lifts 2 px with a deeper shadow and a terracotta edge on hover, and shows a focus ring when its link has keyboard focus.
- **Livelier board** (`BoardPage.tsx`):
  - Each column has a terracotta top edge.
  - A card lifts and its border warms on hover, and the cursor changes to "grabbing" while dragging.
  - A dragged card tilts 1° with a brand ring.
  - The column under a dragged card turns peach. The Won and Lost drop areas fill green or red when a card is over them, and their labels are now in green or red text.

**Tests:**
- `src/components/interactivity.test.tsx` (7 cases):
  - path order and passed, current and upcoming steps;
  - clicking a stage sends `move` with the version, and the path follows;
  - no buttons for a non-owner;
  - a won deal has every stage passed and a green outcome;
  - a row click opens the record;
  - Ctrl-click opens a new tab without navigating;
  - selecting text doesn't navigate.
- `src/features/reports/reports.test.tsx` (+1): the KPI card links and their targets, the stretched link, and the hover and focus classes.

**Runs:**
- Frontend gate: lint, typecheck, Vitest 356/356, i18n 1212 keys (4 new `opportunities:path.*` keys in en and bg).
- Chromium end-to-end: 48/48, including axe on every page (the opportunity page with the path), keyboard focus contrast, and the Bulgarian 768 px layout.
- Visual: the board and opportunity baselines changed, as intended (8 images). They were updated, and the next two runs passed 4/4 each.
  - One run before the update also reported the English forgot-password page. It passed on its own and in both later runs, so it was a one-off timing difference, not a change.
- Checked by hand in Chromium: a row click on the opportunities list opened the record, and the path renders at 1440 and 768 px.
- Firefox can't start in the sandbox and is left to CI.

## Summary of loop 3

| Iteration | Improvement | Where |
|---|---|---|
| 1 | Warm theme: warm stone neutrals, cream page with white panels, terracotta brand with a darker hover, warning off the brand hue, warm sidebar and active state, lettermark, warm charts | `index.css`, `AppLayout`, `AppNav`, `ui/table`, `ui/card`, `ui/button`, `ui/badge` |
| 2 | Interactivity: clickable sales path, clickable list rows, KPI cards as entry points, livelier board | `StagePath`, `OpportunityPage`, `DataTable` + 6 lists, `Dashboard`, `BoardPage` |

Owner items still open: logo and favicon (C-01, assets needed), dark mode (C-02).

## Loop 4, iteration 1 — search results as you type (2026-12-05)

Branch `ui-loop-4`. The rules from the earlier loops still apply: frontend only, with no new endpoint or dependency, and nothing from the owner-decision list (`docs/loops/ui-polish-backlog.md` section C).

**What leading CRMs do:** in HubSpot, Salesforce and Pipedrive, the global search shows matching records under the box while you type. You open a record without going through a results page.

**Before:** the header box did nothing until **Enter**, then opened `/search`. A rep looking up one customer always needed two steps. The box's name also said "organizations and contacts", but the endpoint searches leads and opportunities too.

**Changes (`features/search/HeaderSearch.tsx`):**
- **Results as you type.**
  - The box asks the existing `GET /api/v1/search` once typing pauses for 250 ms, from two characters on.
  - Up to 5 hits per type appear under the box, each with its type badge and detail. The last line is **See all results for "…"**.
  - "Searching…" and "Nothing found." show while the request runs or when nothing matches.
  - The query key is the one the search page uses, so **See all results** shows the answer at once, with no second request.
- **ARIA 1.2 combobox with a list box.**
  - **Arrow keys** move through the results and wrap at the ends; the highlight is announced through `aria-activedescendant`.
  - **Enter** opens the highlighted record. With nothing highlighted, it opens the search page as before, so the old way still works.
  - **Esc** closes the list; a second **Esc** clears the box.
  - Mouse hover moves the same highlight, and a click opens the record.
  - Leaving the box closes the list.
  - A polite status region announces "3 results" for screen readers.
- **"/" focuses the search** from anywhere on the page, except while typing in a field. It is declared with `aria-keyshortcuts` and named in the box's tooltip.
- **Ctrl/Cmd+K is not bound.** Backlog item C-04 ("Command palette (Ctrl+K) with global search") is still an owner decision. A first draft of this iteration bound Ctrl+K; that was removed when the C list was checked again. The type-ahead covers the search half of C-04, and the palette with commands remains open.
- **Accurate name:** "Search organizations, contacts, leads and opportunities", with the Bulgarian version to match.
- `HIT_PATHS` moved to `features/search/hitPaths.ts`, so the search page and the header share it.

**Tests:**
- `src/features/search/headerSearch.test.tsx`, 9 cases:
  - results after the pause, with exactly one request;
  - no request below two characters;
  - arrow keys plus Enter open the record and clear the box;
  - ArrowUp wraps to **See all results**, and Enter with no highlight opens `/search?q=…`;
  - a click opens a record;
  - "Nothing found.", with **See all results** still offered;
  - Escape twice;
  - "/" focuses the box, "/" typed in a field stays there, and Ctrl+K is left alone;
  - the list closes on blur.
- The header search is now a `combobox`, so two existing tests look it up by that role and the new name: `contacts.test.tsx` (FR-PARTY-04) and `e2e/party.spec.ts`. Their assertions are unchanged.

**Runs:**
- Frontend gate passed:
  - lint and typecheck;
  - Vitest 386/386 in 47 files;
  - i18n 1250 keys in en and bg (7 new or changed `party:search.*` keys).
- API types are unchanged, since the API did not change.
- Not run: the Playwright journeys and the visual baselines. The Light CRM stack was not running in this session.
  - `e2e/party.spec.ts` was changed and should pass: **Enter** with no highlight still opens the search page.
  - The visual baselines should not change: the list is hidden until you type.

**Documents:** the search sections of the user guides (en, bg) and the four role manuals describe the type-ahead and "/". The manual PDFs have not been rebuilt (`scripts/build-manual-pdfs.sh`).

## Loop 4, iteration 2 — a board that answers at once, with Undo (2026-12-05)

**What leading CRMs do:**
- Pipedrive, HubSpot and Trello move a dropped card immediately and confirm afterwards.
- Gmail, Pipedrive and Linear offer **Undo** in the confirmation instead of asking first.

**Before:** after a drop, the card jumped back to its old column until the server answered and the board reloaded. On a slow line, the move seemed to fail and then happen. There was no quick way back from a wrong drop.

**Changes (`features/opportunities/BoardPage.tsx`, new `boardMoves.ts`):**
- **Optimistic move.**
  - On a drop, or a choice in **Move to…**, the card goes first into its new column at once. A won card leaves the board.
  - The server's answer then refreshes the board as before.
  - If the move is refused (for example a version conflict), the card goes back and the error toast says why.
  - Counts and totals are not guessed. Cards don't carry their own probability, so a client-side weighted total could be wrong. The totals stay the server's, marked `aria-busy` and dimmed until the fresh board arrives.
- **The moved card glows** for 1.5 s: a brand ring with a short zoom-in, so the eye can follow it. Reduced-motion users get no animation, through the existing `prefers-reduced-motion` block.
- **Undo** in the toast after a stage move.
  - Undo moves the card back with the version the server returned. The undo is a real move, recorded in the stage history and the audit log like any other.
  - The toast stays 10 s and pauses on hover or focus (WCAG 2.2.1). The **Move to…** list remains the way back without a timer.
  - Closing as **Won** has no Undo, because reopening is a Manager's action (FR-OPP-05). An undo offers no second Undo.
  - **Lost** still asks for the loss reason first (`CloseForm`), unchanged.
- `useNotify().success` accepts an optional action, `{ label, onClick }`. `clearNotifications()` closes all toasts. Both stay inside `lib/notify.ts`, so the UX-05 rule against importing `toast` directly still holds.

**Tests:**
- `src/features/opportunities/boardDynamics.test.tsx`, 6 cases:
  - while the server holds its answer, the card is already in the target column, marked as moved, with the totals `aria-busy`; after the answer, the totals come from the server and the highlight ends;
  - a 409 puts the card back and shows the conflict text;
  - Undo sends the reverse move with version 3 after version 2, the card returns, and no second Undo appears;
  - won removes the card at once, without Undo;
  - `moveCard` unit cases.
- The file passed three runs in a row.

**Runs:**
- Frontend gate passed:
  - lint and typecheck;
  - Vitest 392/392 in 48 files;
  - i18n 1252 keys (`board.undo` and `toasts.movedBack` in en and bg).
- No API change.
- Not run: Playwright and the visual baselines, because the stack was not running.
  - The board journey uses **Move to…**, which still works; the toast now carries a button.
  - The board baseline should not change, since nothing moves on load.

**Documents:** the board sections of the user guides (en, bg) and of the Sales Rep and Sales Manager manuals.

## Loop 4, iteration 3 — quicker work with activities (2026-12-05)

**What leading CRMs do:**
- Task lists in HubSpot, Pipedrive and Asana tick a task off at once and offer **Undo**.
- New-task forms offer one-click due times, such as "Today", "Tomorrow" and "In a week".
- A form opened from a button puts the cursor in its first text field.

**Before:**
- Ticking a task waited for the server, with the box disabled.
- In **My tasks**, a done task disappeared from the list, and the only way back was **Show done** and unticking it.
- The due time had to be typed or picked in the browser's date-time control.
- After **Log activity**, you had to click into **Subject** before typing.

**Changes:**
- **Instant tick** (`TaskCheckbox.tsx`).
  - The box shows its new state at once. It is disabled until the answer arrives, and goes back if the server refuses, with the conflict message as before.
  - The shown state is cleared only after the lists have refreshed, so the box does not flicker.
- **Undo after completing.**
  - The "Task done." toast has **Undo**, which reopens the task with the version the server returned.
  - It works after the row has left **My tasks**: the call is not tied to the row that started it.
  - Reopening a task offers no Undo.
  - The toast stays 10 s and pauses on hover (WCAG 2.2.1). **Show done** remains the way back without a timer.
- **Quick due times** (`ActivityForm.tsx`, `activityValues.ts`).
  - Under **Due**, the buttons **Today 17:00**, **Tomorrow 09:00** and **In a week** (09:00) fill the field in browser time. The field stays editable.
  - The chosen button shows as pressed (`aria-pressed`), in a group named "Quick due times".
  - Touch screens get bigger targets through the existing `pointer-coarse` sizes.
- **Cursor in Subject** when the form opens. The form only appears after a click on **Log activity**, so moving focus there is expected, not a surprise (WCAG 3.2.1).
- `useActivityMutation` gained an optional `action` for its success toast. `refreshActivities()` is the shared refresh of timelines, tasks and opportunities.

**Tests:**
- `src/features/activities/activityDynamics.test.tsx`, 7 cases:
  - the box is ticked and disabled while the server holds its answer, then enabled and still ticked;
  - a 409 unticks the box and shows the conflict text;
  - Undo after the row has left the list sends `reopen` with version 3 after `complete` with version 2, and the task comes back;
  - reopening has no Undo;
  - the cursor is in Subject when the form opens;
  - **Tomorrow 09:00** fills Due, shows as pressed, and is sent as that time;
  - `duePresetValue` across the year end (31 December, 14:25).
- The file passed three runs in a row.

**Runs:**
- Frontend gate passed:
  - lint and typecheck;
  - Vitest 399/399 in 49 files;
  - i18n 1257 keys (`form.duePresets`, `form.due_today`, `form.due_tomorrow`, `form.due_nextWeek` and `task.undo` in en and bg).
- No API change.
- Not run: Playwright and the visual baselines, because the stack was not running.
  - The journey's task step types into **Due**, which still works.
  - The presets appear only for a task, so the call-form screenshots should not change.

**Documents:** the user guides (en, bg) and the Sales Rep and Sales Manager manuals.

## Summary of loop 4

| Iteration | Improvement | Where |
|---|---|---|
| 1 | Search results as you type (ARIA combobox); "/" focuses the search | `HeaderSearch`, `hitPaths` |
| 2 | Board moves cards at once, totals marked as updating, moved card glows, Undo | `BoardPage`, `boardMoves`, `notify` |
| 3 | Instant task ticks with Undo; quick due times; cursor in Subject | `TaskCheckbox`, `ActivityForm`, `activityValues`, `useActivityMutation` |

Still to do, outside the loop:
- run the Playwright journeys, axe and the visual baselines on a running stack;
- rebuild the manual PDFs.

Owner decisions still open:
- the command palette (C-04): Ctrl/Cmd+K is deliberately left unbound;
- logo and favicon (C-01);
- dark mode (C-02).

## Loop 4 — end-to-end run and two fixes (2026-12-05)

**Set-up:**
- The stack was started with the scripted model (`COMPOSE_FILE=docker-compose.yml:docker-compose.e2e.yml scripts/start-mac.sh`) on an empty database: Docker had no Light CRM volumes left.
- The E2E admins were created with the CLI.
- The login and password rate limits were raised for the run, as in CI (`RATE_LIMIT_LOGIN_PER_MINUTE=500`, `RATE_LIMIT_PASSWORD_PER_15_MINUTES=500`), through the shell environment and not `.env`.

**Runs (Chromium):**

| Run | Result | Cause |
|---|---|---|
| 1, default limits | 21/48 | "Too many attempts": every browser shares one IP address, so the default login limit applied (CI raises it) |
| 2, raised limits | 43/48 | Two defects from this loop (below); three sign-in or timing failures |
| 3, the five failed specs after the fixes | 7/8 | All five passed; "Leads in en" failed to sign in, with "Something went wrong" |
| 4, full suite, `--workers=2` | **48/48** | axe clean on every page |

**Defects found and fixed:**
- **Board, iteration 2:** a card showed in its new column while its move was still being saved. A second move in that window, by the journey or by a quick user, carried the old version, was refused, and put the card back.
  - Fix: while its change is on its way, the card can't be moved again. Its **Move to…** list and drag handle are disabled, and the card is marked `aria-busy`.
  - The confirmed version is also written into the board as soon as the server answers (`withVersion`).
  - The unit test now checks the lock.
- **Activity form, iteration 3:** the group name "Бърз избор на срок" (and "Quick due times") contained the Due field's label, so `getByLabel('Срок')` found two elements, and a screen reader would hear the label twice.
  - Fix: the group is now "Quick picks" ("Бърз избор").

**Found, not fixed (backend, before this loop):** `POST /opportunities/{id}/move` with an old version answers **500 instead of 409**.
- Building the conflict body reads `opp.stage`, which is not loaded at that point (`sales/service/opportunities.py:261` → `pipelines.py:36`, `AttributeError: 'NoneType' object has no attribute 'id'`).
- The board's double move set it off in run 2. The fix above stops the board from sending such moves, but any client sending an old version still gets a 500.

**Sign-in failures under load:**
- Docker Desktop's VM has 2.3 GB in total, shared with another project's six containers.
- With many Argon2 sign-ins at once, a uvicorn worker process died ("Child process died") and sign-ins in flight got "Something went wrong".
- With two Playwright workers, the full suite passed.
- This is an environment limit, not a code defect.

**Firefox:**
- The Playwright Firefox 159 build (v1572) can't run on macOS 27.2. It exits with "Could not find profile folder" even when started directly, and 1.65.2 ships the same build.
- Run in Playwright's Linux image instead, with Docker memory raised to 4 GB: **48/48** (command in `docs/Test_strategy.md` section 30).

**Gate after the fixes:**
- lint and typecheck;
- Vitest 399/399;
- i18n 1257 keys.

## Loop 5 — Undo on the sales path (2026-12-05)

Chosen by the owner from three proposals (Undo on the sales path, a quick filter on the board, inline field editing). Frontend only, with no API change and no new dependency.

**Before:** on an opportunity's page, a click on the sales path waited for the server, and a wrong click could only be fixed by moving back by hand. The board has answered at once, with Undo, since loop 4.

**Changes:**
- **Instant stage change** (`useOpportunityMutation` gains an optional `optimistic` update).
  - The path, the stage badge and the Stage list show the new stage at once.
  - The path buttons and **Move** are disabled until the answer arrives, so no second move goes out with the old version.
  - A refused move restores what was shown before. A version conflict shows the server's current opportunity, as before.
- **Undo** in the "Moved to …" toast (new `useUndoMove`). It applies to moves from the path and from the Stage list with **Move**.
  - Undo moves back to the stage before, with the version the server returned. Its call doesn't depend on the component that made the move, so it works after the page re-renders on the new version.
  - Undo is offered only between open stages. Closing as Won or Lost has no Undo, because reopening is a Manager's action (FR-OPP-05).
  - Reuses the board's texts (`board.undo`, `toasts.movedBack`), so there are no new i18n keys.

**Tests:** `src/features/opportunities/salesPathUndo.test.tsx`, 6 cases:
- the new stage is current, and the path buttons are disabled, while the server holds its answer; afterwards the toast has Undo;
- Undo sends the reverse move with version 3 after version 2, the path follows, and the toast closes;
- the Stage list with **Move** offers Undo too;
- a refused move restores the path, without Undo;
- a version conflict shows the server's stage and the conflict text;
- closing as won has no Undo.

The file passed three runs in a row.

**Runs:**
- Frontend gate passed: lint, typecheck, Vitest 405/405 in 50 files, i18n 1257 keys.
- Not run locally: Playwright. The local stack holds the restored demo data, and the journeys would add test data to it. CI runs Chromium and Firefox on the pull request.

**Documents:** the user guides (en, bg), the Sales Rep and Sales Manager manuals and their PDFs.

## Loop 6 — dark mode, command palette, board filter, inline editing (2026-12-06)

Owner decision: "continue with all suggestions" after v1.1.0. This covers backlog C-02 (dark mode) and C-04 (command palette), and the two remaining loop 5 proposals (a quick filter on the board, inline field editing). C-01 logo and favicon stay open: they need the company's assets. Frontend only, with no API change and no new dependency.

**Dark mode (C-02):**
- Warm charcoal tokens in `.dark` (hue 50 to 60), a lighter terracotta brand with dark text on it, and lighter status and chart colours. `color-scheme` follows the theme.
- **Theme** in the account menu: **Same as system** (the default, follows `prefers-color-scheme` as it changes), **Light** or **Dark**. The choice is kept in `localStorage` (`crm.theme`, a display preference only).
- `public/theme-init.js` sets the class before the first paint. It is a file, not an inline script, because the CSP allows `script-src 'self'` only. Toasts follow the theme.

**Command palette (C-04):**
- **Ctrl+K** or **Cmd+K** anywhere, even in a text field, and **Commands…** in the account menu, open a dialog (Base UI, already a dependency) with an ARIA 1.2 combobox and grouped list box.
- It offers:
  - every page the user may open (`useNavGroups`, now shared with the sidebar, so permissions match);
  - **New** organization, contact, lead or opportunity (with `records.create`);
  - theme switches;
  - recently viewed records;
  - records found by name through the quick-search endpoint (same query key as the header search).
- Arrow keys wrap, Enter runs, Escape closes. The header search keeps **/**.

**Board quick filter:**
- A **Filter cards…** box above the columns keeps the cards whose name, organization or owner contains every typed word. **Needs attention** shows stale cards only; **Clear filter** resets both.
- It filters the loaded cards in the browser, so it answers as you type and makes no server call. The board's query key now holds only the owner filter.
- Each column says how many cards match, and its totals stay the server's, for the whole column. A status line says "n of m cards shown". The filter is in the URL (`q`, `stale`).

**Inline editing:**
- `components/InlineEdit.tsx`. A pencil (visible on hover, on keyboard focus and on touch screens) or a double-click opens an input with the value. **Enter** or **Save** sends `PATCH` with the version; **Escape** or **Cancel** leaves the value unchanged; an emptied value is sent as `null`; an unchanged one sends nothing.
- A 422 field error stays under the input (`aria-invalid`, `aria-describedby`) with the typed value. A version conflict closes the input, because the page shows the latest version (existing mutation hooks). Focus returns to the pencil.
- Opportunity: amount, expected close date, competitor, next step, when the user may edit it and it is open and not archived (the Edit button's rule).
- Lead: company, contact name, email, phone, estimated value, unless converted, disqualified or archived.

**Tests:** 63 new cases (Vitest 468 in 55 files):
- `src/app/darkTheme.test.ts`: 27;
- `src/app/theme.test.tsx`: 10, including the early script run as the browser loads it;
- `src/app/commandPalette.test.tsx`: 11;
- `src/features/opportunities/boardQuickFilter.test.tsx`: 5;
- `src/components/inlineEdit.test.tsx`: 10.

Two existing tests followed the decisions:
- the header search case that asserted Ctrl+K stays unbound (C-04 was pending) now asserts that Ctrl+K opens the palette, not the box;
- a board case that found "Needs attention" by text now finds the card's badge by its tooltip, because the filter button has the same words.

**Checked in a browser** (the local stack rebuilt from the branch):
- the dark theme follows a dark system, and **Light** survives a reload;
- the palette, the board filter and the inline editor were screenshotted at 1440 px light and 768 px dark.
- Two fixes came from this:
  - the inline editor's **Cancel** wrapped to its own line;
  - pencils showed on a closed deal, unlike the Edit button.

**Documents:** user guides (en, bg); all four role manuals (screen, quick reference; Sales Rep 5.6 and chapter 6), the two board screenshots and the PDFs; accessibility record; backlog C-02 and C-04.

## Loop 7 — Admin system status page (C-05, 2026-12-06)

Owner decision: "start with 1" (backlog C-05), with the option **New endpoint, no migration**. The API spec was updated first.

**Backend:**
- `GET /api/v1/system/status`, Admin only and closed to integration clients. It returns:
  - version and build;
  - `database.status`, using the readiness check (database reachable and migrations at head);
  - the worker's state from the outbox: events waiting, when the oldest happened, and the last dispatch;
  - webhook totals: failing deliveries and suspended subscriptions.
- The worker is `delayed` when the oldest waiting event is more than 2 minutes old and `stalled` after 10. A quiet system is `ok`, and `last_dispatched_at` shows when the worker last worked.
- No hostnames, configuration or secrets in the answer.

**Frontend:**
- **System status** under Administration (`/admin/system`). Four cards: database, background worker, webhooks (with a link to the delivery log) and version. A summary line says whether everything works and when it was checked.
- **Check now** asks again, and the page checks by itself every 30 seconds while open. Badges use the existing success, warning and destructive tones; the help text tells the Admin when to call IT.

**Tests:**
- Backend, `tests/api/test_webhooks.py`, 5 cases:
  - a quiet system is ok;
  - delayed, then stalled, then caught up;
  - webhook totals across two clients, including the 24-hour window;
  - database not ready;
  - Admin only, and closed to integrations.
- The authorization matrix and route catalog pick up the endpoint from the spec.
- Frontend, `src/features/admin/systemStatus.test.tsx`, 5 cases: healthy; problems flagged; Check now; in the navigation; a Sales Rep has neither link nor page.

**Not checked in a browser:** the stack was rebuilt from the branch and the endpoint answers 401 without a session, but the demo password was not available to the session. A visual check is left for the owner or the PR review.

## Loop 8 — failing deliveries counted from the failure; locked-users filter (2026-12-06)

Owner decision: "change the failing rule and build C-09".

**Failing deliveries:**
- A failed delivery now counts as failing for 24 hours from its last attempt, which is when it failed. Before, the window ran from the delivery's creation, so a delivery that gave up after 72 hours of retries never showed as failing.
- No migration: the worker sets `failed` only right after recording an attempt.
- Affects the Integrations page figures, the admin banner and menu badge, and the System status page. Integration clients cannot read these figures, so `/api/v1` stays compatible.

**C-09 locked-users filter:**
- `GET /api/v1/users?is_locked=true|false`.
- **Locked** in the Users status filter. **Active** now leaves locked accounts out, so each choice matches its badge.

**Tests:**
- Backend:
  - `test_C_09_list_filters_locked_users` covers locked, expired lock, not locked, combined filters, an invalid value, and the lock running out;
  - the system status totals case now expects a delivery that gave up after 72 hours to count, and to stop counting 24 hours after the failure. It fails under the old rule.
- Frontend: `C-09 the status filter lists locked users, and Active leaves them out`.
