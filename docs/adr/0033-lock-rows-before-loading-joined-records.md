# ADR 0033: Lock rows before loading records with joined relations

Status: Accepted · Date: 2026-12-05 · After UI loop 4 · Refines how repositories take row locks for optimistic concurrency (architecture section 4)

## Context
Services load the record they change with a row lock (`for_update=True`), then compare the request's `version`. The repositories put the lock on the same statement that loads the record, for example `select(Opportunity).with_for_update(of=Opportunity)`. The models load some relations eagerly with a join (`lazy="joined"`), such as an opportunity's stage.

The end-to-end board journey (2026-12-05) produced a **500 instead of 409** on `POST /opportunities/{id}/move`:
- Two moves of the same opportunity overlapped. The second one waited for the first one's row lock.
- When the wait ended, PostgreSQL (READ COMMITTED) rechecked the locked opportunity row, which carried the new `stage_id`.
- The stage row joined to it still came from the old snapshot. It no longer matched, so the LEFT JOIN returned no stage.
- Building the 409 body then read `opp.stage.id` on `None`.

The same can happen to every locked loader whose joined foreign key can change:
- a lead's source or disqualification reason;
- an organization's industry;
- a contact's organization;
- a user's role.

A crash is the visible case. In the others the service would quietly see a missing relation.

## Decision
1. **Lock first, then load.** `app.core.db.lock_rows(session, Model.id, condition)` runs `SELECT id … FOR UPDATE` without joins. The repository then loads the entities with its usual statement and `populate_existing=True`. That statement takes a fresh snapshot, so it sees the committed row with all its relations. The row can't change again while the lock is held.
2. Applied to every locked loader of a model with joined relations whose foreign keys can change:
   - `get_lead` and `leads_of_person`;
   - `get_opportunity`;
   - `get_organization` and `get_contact`;
   - `get_user` and `get_user_by_email`.
3. Not changed:
   - Locked loaders whose joined relation never changes: the integration client's and external reference's `system`.
   - Queue queries with `skip_locked`.
   - Explicit inner joins whose keys never change: a webhook delivery's event and subscription.
4. **New locked loaders follow this rule.** A statement that locks must not also join relations whose keys can change.

## Consequences
- A locked load is now two statements, the lock and the load. It is a small cost on write paths only. Reads are unchanged.
- A move with an old version returns the documented `409 conflict.version_mismatch` with the current record, also when it had to wait for a concurrent change.
- The regression test is `test_FR_OPP_02_move_waiting_on_a_concurrent_change_answers_409`. It holds a concurrent transaction open, waits until the move blocks on the lock, then commits.
- No API change: `/api/v1` now returns the documented error instead of a 500.
