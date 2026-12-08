# Implementation plan: owner dashboard (full stack)

Written 7 Dec 2026. Product rules live in `PG_Rent_Collection_Project_Brief.md`. Decided numbers and workflow status live in `n8n-build-decisions.md`. Visual rules live in `../design/` (boards, `tokens/globals.css`, `design-system-rules.md`). This file says what to build, in what order, and how to check each phase against the design and the n8n workflows.

## 1. Where things stand

| Area | State |
|---|---|
| Brief and decisions | Done |
| Design system, Overview screen | Done (boards 1 to 4) |
| Supabase | Migrations 1 to 3 applied: tables, row-level security, scheduling functions, `n8n_worker` role |
| n8n | Workflow "Rent Dues - Create Upcoming" and "Rent Reminders - Send" built and tested locally, not published |
| Dashboard code | Not started |
| WhatsApp intake, OCR, confirmation, grace escalation, owner summary | Not built (workflows C to F) |
| Screens designed | Overview, Sign in (and error), Forgot and reset password, Tenants list and its states, Add tenant, Tenant detail, Change rent, Mark inactive. Boards 4 to 8 |
| Screens not yet designed | Edit tenant (reuse Add tenant), Payments queue, Submission detail, Rent history, Settings, Notifications, and their states |

## 2. Decisions that shape the build

These are new on top of `n8n-build-decisions.md`.

1. **Owner actions go through Supabase functions, not n8n webhooks.** The dashboard calls database functions as the signed-in owner. Row-level security, the audit trail and "who confirmed" come for free. n8n is used only for WhatsApp work. This replaces the line in the decisions file saying the dashboard calls n8n webhooks.
2. **Reads are direct from Supabase** through the owner's session, protected by the existing row-level security. No separate backend.
3. **Owners cannot sign themselves up.** You or an operator create the workspace, owner login, plan and Wapio session in Supabase (a script, Phase 1). The dashboard has only sign in, forgot password and reset password.
4. **Tenant confirmation message** is sent by n8n after the owner marks Paid. The database function writes an outbox row; an n8n workflow sends it (Phase 6).
5. **Stack:** Next.js (App Router) and TypeScript, shadcn/ui from the CLI with `design/tokens/globals.css`, Supabase Auth, Supabase Storage for screenshots, `@supabase/ssr` for sessions.
6. **Location:** `D:\Agency\pg management\dashboard\`. New migrations continue in `supabase/migrations/` with the next number.

## 3. How every phase is checked

Each phase ends with the same three checks. Do not start the next phase until all three pass.

| Check | How |
|---|---|
| Design | Open the screen next to its board. Colours come from variables, never hex in components. Statuses use the Badge variants with icon and word. Touch targets are 44 px, money actions 48 px. Check at 390 px, 768 px and 1280 px. No horizontal scroll on phone |
| Workflow | Run the n8n workflow the phase depends on against the test workspace. Confirm the dashboard shows what the workflow wrote, and nothing is created twice when it runs again |
| Isolation | Sign in as a second owner in a second workspace. They must see nothing from the first. Add a test for each new table or function |

Each phase also keeps a short "done" note at the bottom of this file (date, what changed, anything left over).

## 4. Phases

### Phase 0: Project foundation

Goal: an empty app that builds, uses the design tokens and can talk to Supabase.

- Create `dashboard/` with Next.js, TypeScript and Tailwind. Run `shadcn init`, then replace the theme variables with `design/tokens/globals.css`. Load Plus Jakarta Sans as `--font-jakarta`.
- Install the shadcn components the design uses: button, badge, card, input, label, select, tabs, toggle-group, switch, alert, alert-dialog, sheet, table, sidebar, skeleton, sonner, avatar, progress, separator, dropdown-menu, popover, calendar, form.
- Add variants: Badge `upcoming`, `due`, `overdue`, `not_verified`, `paid`, `paused`, `inactive`; Button size `lg` (48 px). Statuses read colours from `--status-*` variables.
- Add the Supabase browser and server clients, a typed database file generated from the schema, and `.env.example` with names only.
- Add a small `lib/format.ts`: rupees with lakh grouping from minor units, dates (5 Jan), phone (+91 98765 43210), due-date and period lines.
- Add a status page at `/design-check` (development only) that renders every Badge variant, Button, field and card beside the design values.

Design check: `/design-check` matches Foundations and Components boards.
Exit: `npm run dev` runs, the check page matches the boards, a Supabase read works.

### Phase 1: Sign in and app shell

Design: done. Boards 5a to 5e.

Build:
- Email and password sign in, sign out, forgot and reset password with Supabase Auth.
- Route protection through the proxy or middleware. Signed-out users go to sign in.
- Workspace context: look up the owner's membership, load the workspace, show the PG name in the header. A user with no membership sees a plain "No PG is linked to this account" message.
- App shell from the Patterns board: bottom tab bar on phone (Overview, Tenants, Payments, Rent history, Settings), shadcn Sidebar from 1120 px, header with PG name and bell.
- Operator script `supabase/scripts/create-workspace.sql`: creates workspace, owner auth user link, plan, subscription and integration row (Wapio session id) in one run.

Workflow: none.
Isolation test: two owners, two workspaces, each sees only their own name.
Exit: you can create a workspace by script, sign in as its owner, and move between the five empty tabs.

### Phase 2: Tenants

Design: done. Boards 6a, 6b, 7, 8a, 8b. Edit tenant reuses the Add tenant layout with the saved values filled in and the title "Edit tenant".

Database (migration 4):
- Functions called by the dashboard, all `security definer`, `set search_path = ''`, checking `private.can_access_workspace`, writing `audit_events`, and revoked from `anon`:
  - `create_tenant(...)`: normalises the phone, checks the plan's active tenant limit, inserts the tenant and first rent term. No silent upgrade.
  - `change_rent(tenant_id, amount_minor, effective_from)`: adds a rent term, never edits history. Warns in the UI that only future rent dues change.
  - `set_reminders_paused(tenant_id, paused)`.
  - `deactivate_tenant(tenant_id, move_out_date)`: marks inactive, keeps history, stops future dues.
  - `update_tenant(...)` for name, phone and note.
- Remove the direct owner write policies on `tenants` and `tenant_rent_terms` so every change goes through these functions.
- Read view `tenant_list_v`: tenant, current rent, due day, current rent due status, overdue flag (due date plus grace days passed and not Paid), reminders paused, active.

Build:
- Tenants list: search by name or phone, filter chips with counts (status, overdue, paused, inactive), 30 rows per page, sort by urgency (Not verified, Overdue, Due, Upcoming, Paid).
- Add or edit form with validation (10 digit phone, positive rent, due date, move-in date). The due day is the joining day by default, as decided.
- Tenant detail: contact, current rent and effective date, due date and period on separate lines, reminder switch, rent history, payment history, audit events, actions.
- Plan usage line: "148 of 200 active tenants". Add tenant disabled at the limit, with the reason.

Workflow: re-run "Rent Dues - Create Upcoming". Add a tenant from the dashboard whose due date is 2 days away, run it, and confirm one rent due appears and a second run adds none. Pause reminders in the dashboard and confirm "Rent Reminders - Send" skips that tenant.
Exit: 150 test tenants load, search and filter fast; rent change keeps old dues unchanged; limit enforced.

### Phase 3: Overview

Design: Overview screen is done. The Upcoming label is now in the design system (Foundations and Components boards).

Database (migration 6; migration 5 is the status vocabulary, see `docs/status-spec.md`): `overview_metrics(period_start, period_end)` returning expected, collected, due, overdue count, active tenants, not verified count. Definitions, to match the brief and decisions file:
- Expected: sum of rent dues with due date in the period.
- Collected: dues in the period with status Paid.
- Due: unpaid and Not verified dues in the period whose due date has arrived. Upcoming dues are left out of Due and Overdue counts.
- Overdue: unpaid dues where today is past due date plus grace days.

Build: period picker, four totals, collected bar with basis text, "Not verified" (top 3), "Recent confirmations" (top 2), WhatsApp health line from `integrations.status` and last reminder time, notifications bell from `notifications` with read marking.

Workflow: with the reminders workflow running, send a real reminder to the test number and confirm the Overview "last reminder" line updates. Failed sends must show in the WhatsApp health line.
Exit: totals match a hand count from SQL for the test data. Numbers are identical on the Overview and in the Tenants filters.

### Phases 4 and 5 (merged): WhatsApp intake and verification (workflows 0, C and D)

One n8n workflow, "PG Management - Intake - Incoming WhatsApp", built in stages. Prompt: `docs/prompts/phase-4-5-intake-and-verification.md`. Design: done. Boards 9a, 9b (queue and states), 10a (Not verified detail).

Stage A, gate: Wapio proof of concept on the test number (text, image, media download, duplicates, reconnect, rate limits) plus a vision-model check on three real screenshots. Result in `docs/wapio-poc-results.md`. Decide whether Wapio is suitable.

Stage B, intake: one Webhook node, map `sessionId` to workspace, deduplicate, match tenant, create a `payment_submissions` row, send "We have received your payment screenshot and it is being checked." Migration 6 (`private.worker_receive_message`) and `supabase/tests/intake-phase-4.sql` already exist. Screenshot files are never stored.

Stage C, verification: download the image into memory, read amount and reference with a vision model through OpenRouter (swappable step), then migration 7 `private.worker_apply_verification`. Paid automatically only when the amount equals the rent due, a reference was read, and it was not used before in the workspace (`screenshot_auto`). Otherwise Not verified with a one-line reason, a clearer screenshot is requested (up to 2 resends), then the owner is notified in the dashboard. The image is deleted right after reading and execution data for this workflow is not saved.

Stage D, dashboard: Payments tab with the Not verified queue and tab badge count, and the Not verified detail (reason line, due date and period lines, link to the tenant, no image). Mark as Paid is Phase 6.

Workflow check: clear, blurred, wrong-amount and reused-reference screenshots behave per `docs/status-spec.md`; the same screenshot twice, or the same webhook replayed, gives one result; an unknown number creates nothing; a second workspace with the same phone number is never touched; no image exists anywhere afterwards.
Exit: a screenshot from the test phone is acknowledged at once and ends as Paid or Not verified within a minute, and the dashboard matches the boards.

### Phase 6: Confirmation and tenant message (workflow E)

Database (migration 7):
- `mark_rent_due_paid(rent_due_id, submission_id)`: checks access, checks not already Paid, inserts `payment_confirmations` (`owner_manual`, confirmer id), sets the rent due Paid in one transaction, writes audit, writes a notification and a message outbox row. A second call does nothing and returns "already Paid".
- Optional `mark_rent_due_paid_without_submission` for cash or bank payments outside WhatsApp, same checks.

Build (dashboard): Mark as Paid confirm (AlertDialog on tablet and desktop, bottom Sheet on phone) using the exact wording from the Components board, then a toast. Disable the button while saving to prevent double taps. Paid rows leave the Not verified queue.

n8n workflow E: picks up the outbox row, sends the "payment confirmed" message once (idempotency key), marks the outbox row sent, retries on failure. Reminders stop automatically because the rent due is Paid.

Workflow check: confirm a payment, confirm one message arrives, confirm no more reminders, press confirm twice quickly and confirm one confirmation row.
Exit: the whole normal rent cycle from the brief runs end to end on the test number.

### Phase 7: Rent history, notifications and escalation (workflow F)

Design: done. Boards 11a (Rent history, phone), 11b (Rent history, desktop table), 11e (Rent history states), 11c (Notifications sheet), 11d (Notification states).

Build (dashboard): Rent history with tenant, period, due date, amount, status, submission date, confirmation date and source, filters (period, tenant, status, overdue), and tenant-specific history. Notifications list with read state.

n8n workflow F: after the grace period, create one owner notification per overdue rent due (dedupe key), and send the owner summary on WhatsApp. Content and time are still open (see open items). Tenant reminders continue per schedule.

Workflow check: move a test due 4 days back and confirm exactly one grace notification, repeated runs add none.
Exit: owner is told about overdue rent in the dashboard and on WhatsApp once.

### Phase 8: Settings and connection health

Design: done. Boards 12a (Settings), 12b (Reminders), 12c (WhatsApp connection: connected, disconnected, checking, still disconnected), 12d (Settings states and the disconnected banner), 12e (Reminders errors and saved, plan limit reached), 12f (Settings, desktop).

Build:
- WhatsApp connection card: status, last check, and reconnect steps (open the Wapio dashboard, reconnect the number, come back). A red banner with a Reconnect button, linking to the WhatsApp screen, shows on every screen while disconnected. `private.worker_record_connection_status` writes `integrations.status` and creates one `whatsapp_disconnected` notification per outage. Built; nothing sets the status until the health check below exists.
- Reminder schedule and grace period editable with validation (1 to 4 reminder days from 7 before to 14 after, each day once; sending window inside 6:00 to 22:00 with the end after the start; grace 0 to 30), saved through a function with audit.
- Message templates shown read only, as the brief allows.
- Plan and tenant usage, account details, sign out.

Workflow check: change the schedule, run the reminders workflow, and confirm it uses the new offsets and window.
Exit: an owner can change timing without anyone touching n8n.

Parked, to a later phase (decided 8 Dec 2026): the health check and everything that depends on it. That means the n8n health check workflow, which asks Wapio whether each session is connected (the Wapio status endpoint is not yet known) and calls `worker_record_connection_status`; a failed send with `409 session_not_connected` marking the session disconnected; and "Check now" and "Check again" with their Checking and Still disconnected states (board 12c frames 3 and 4). Agreed direction for that phase: a scheduled check each morning before the 9:00 sending window, and "Check again" through an n8n webhook that verifies the owner's login token and allows one check per workspace per minute. A Wapio error or timeout must never mark a session disconnected. Decide there, from the Phase 4 proof of concept, whether reconnecting can happen inside the dashboard.

### Phase 9: Hardening and pilot

- Every state from the brief exists and is reachable: no tenants, no submissions, no obligations in period, no search results, WhatsApp disconnected, delivery failed, upload or processing failed, unreadable image, duplicate reference, payment confirmed, tenant deactivated, limit reached, network error with retry.
- Accessibility: contrast, focus rings, labels on every control, status never by colour alone.
- Tests: row-level security across two workspaces for every table and function, double confirmation, duplicate webhook, month-end due dates (29, 30, 31), rent change, move-out.
- Operations: publish all n8n workflows, always-on n8n server, Wapio paid plan, rotate the exposed Wapio token, delete the test tenant, set the real sending window, database backups and a restore test, screenshot retention rule, error logging check with a real failure.
- Pilot with a small consenting group before all 130 to 180 tenants. Then a second workspace to prove isolation and the plan limit.
- Update the brief's acceptance checklist and tick it off.

Exit: the acceptance checklist in the brief passes for the pilot workspace.

## 5. Open items that block specific phases

| Item | Blocks | Source |
|---|---|---|
| Wapio suitability result | Phase 4 gate | Brief, risk 1 |
| Wapio incoming image and media format | Phase 4 | Decisions file, item 7 |
| Whether the owner alert number differs from the business number | Phases 3 and 7 | Decisions file, item 4 |
| Owner summary time and content (decided 8 Dec 2026: daily digest at 10:00) | Phase 7 | Decisions file, item 6 |
| Plan names, prices and billing | Phase 9 (limit enforcement works without prices) | Brief, section 12 |
| Screenshot retention period | Phase 9 | Brief, section 13 |
| Trusted bank or UPI feed | Not in the MVP. Manual confirmation only | Brief, risk 2 |

## 6. Rules to hold in every phase

- Paid only by the owner or by the AI OCR workflow under the auto-pay rule in `docs/status-spec.md`. Unreadable or mismatching screenshots are Not verified, never Paid. Screenshots are deleted after reading and never shown.
- Due date and rental period are always separate fields and separate lines on screen.
- Historical rent amounts and rent dues are never edited. Changes add new rows with an effective date.
- Every table and function is workspace scoped. A new table without a policy does not merge.
- Money is stored as whole minor units (paise), never floats.
- No rooms, beds, partial payments, late fees, staff accounts or tenant login.

## 7. Phase log

Add an entry here when a phase ends: date, what changed, what was left over.

| Phase | Done on | Notes |
|---|---|---|
| 0 | 8 Dec 2026 (awaiting review) | `dashboard/` created: Next.js 16, Tailwind 4, shadcn `base-nova` with theme tokens, Plus Jakarta Sans, status Badge variants, Button lg 48 px, 48 px fields, overlay shadows, Supabase browser and server clients, `.env.example`, `lib/format.ts`, `/design-check`. `/design-check` returns 200 in dev. `database.types.ts` generated through the Supabase MCP and the clients are typed. Supabase read check reaches the database; signed-out reads of `subscription_plans` are refused by row-level security (code 42501), so the row count shows after Phase 1 sign in. Left over: `form` has no file in this shadcn style, `field` added instead; not compared to the boards by eye or at 390/1280 px; `cacheComponents` turned off. |
| 1 | 8 Dec 2026 (approved by owner) | Built: sign in, sign out, forgot and reset password (Supabase Auth), `src/proxy.ts` route protection, workspace lookup, "No PG is linked" state, app shell (bottom tab bar under 1120 px, shadcn Sidebar from 1120 px, header with PG name, bell and account menu with Sign out), five empty tabs, `supabase/scripts/create-workspace.sql`, `supabase/tests/isolation-phase-1.sql`. Checked: signed-out redirects and public pages respond correctly in dev. Not run: sign in with a real owner, the two SQL scripts (MCP is read-only), the isolation test, the reset email link, and the board comparison at 390/768/1280 px. Left over: bell does nothing until Phase 3; Payments count badge waits for Phase 3 or 4. Supabase Auth must allow the redirect URL `/auth/confirm` for the site URL. Review pass 8 Dec 2026: the five tabs now show the title only, the "No PG is linked" screen shows the message and Sign out only, the sidebar logo no longer uses hex colours, and `create-workspace.sql` is safe to run twice. Owner signed in and confirmed the PG name and tab navigation work. Route renamed from `/sign-in` to `/login`. Carried over, not yet checked: the isolation test (`supabase/tests/isolation-phase-1.sql`), the reset email link end to end (allow `http://localhost:3001/auth/confirm` in Supabase Auth), the design comparison at 390, 768 and 1280 px, and the "No PG is linked" screen with a user who has no membership. |
| 2 | 8 Dec 2026 (awaiting review) | Migration 4 applied 8 Dec 2026 (`supabase/migrations/20261208000004_tenant_functions.sql`), isolation-phase-2 passed (run through the MCP, rolled back), 150-tenant seed loaded (1,022 rent dues). Database time as the signed-in owner with row-level security: first page of 30 about 33 ms, filter counts about 37 ms, search about 36 ms. Page and browser timing not measured. Built: (create_tenant, update_tenant, change_rent, set_reminders_paused, deactivate_tenant, `tenant_list_v`, `tenant_counts`, owner write policies on tenants and rent terms removed, select grants), `supabase/tests/isolation-phase-2.sql`, `supabase/scripts/seed-150-tenants.sql`. Dashboard: `/tenants` list (search, chips with counts, groups, Load more, empty, no-result, loading and limit states), `/tenants/new`, `/tenants/[id]/edit`, `/tenants/[id]` with Change rent and Mark inactive (sheet on phone, dialog from 768 px) and the reminders switch. `tsc` passes and there is no hex colour in `src/components` or `src/app`. Not run: any signed-in screen, the 390/768/1280 px board comparison, the n8n checks. `database.types.ts` entries for the new view and functions were checked against the generated types and match. Detail and form screens sit in a `(flow)` layout without the bottom tab bar, as the boards show. |
| 3 | 8 Dec 2026 (built, awaiting review) | Overview at `/overview`, built on `rent_history_totals` and `rent_history` instead of a separate `overview_metrics` function: Expected, Collected, To collect (replaces Due) and Overdue tiles, collected bar with a status legend, Last 6 months chart, Needs your attention, Recent payments, Coming up, month picker, empty and error states. Loaded at 390, 768 and 1280 px with no overflow and no console errors. Totals are the same function the Phase 7 test checks against a hand count. Differs from board 4: see `docs/hardening-results.md`. Not done: the WhatsApp health row on the Overview (the red banner covers disconnection). |
| 4 and 5 (merged) | 8 Dec 2026 (database done, live checks deferred) | Migrations 6 and 7 applied. `intake-phase-4.sql` (9 checks) and `verification-phase-5.sql` (8 checks) pass. Intake workflow imported into n8n (id `F0jp2YMoj8xbzQ7R`, inactive, saves no execution data). Not done, deferred with Wapio: the Wapio proof of concept (`docs/wapio-poc-results.md` says not completed), image event shape, `decryptMedia`, reading accuracy on real screenshots, whether the OpenRouter model slug is valid, redelivery, and a public address for the webhook. Exit condition (a test-phone screenshot ends as Paid or Not verified within a minute) not met. |
| 6 | 8 Dec 2026 (built, migration applied and test passing, workflow import and live checks pending) | Applied: migration 8 (`20261208000008_mark_as_paid.sql`: `public.mark_rent_due_paid`, outbox columns on `message_log`, `private.worker_claim_confirmation_messages`, `worker_mark_message_sent`, `worker_mark_message_failed`), `supabase/tests/mark-as-paid-phase-6.sql`, workflow E exported to `n8n/workflows/confirmation-send-paid-message.json` (any hour, decided by owner). Dashboard: Mark as Paid button, confirm sheet or dialog, toast, Confirmed by line on the payment detail, and the "Marked Paid by you" activity line. `tsc` and eslint pass. Migrations 6, 7 and 8 applied 8 Dec 2026 and `mark-as-paid-phase-6.sql` passed. Deferred until development is done (Wapio free trial ended): import and run workflow E, the double-send, broken-send and reminder checks, the test tenant and connected session setup, and the full rent cycle on the test number. Not run: any signed-in screen and the board comparison at 390 and 1280 px. |
| 7 | 8 Dec 2026 (built, awaiting migration 9, workflow import and review) | Applied: migration 9 (`20261208000009_history_notifications.sql`: `rent_history_v`, `rent_history`, `rent_history_totals`, `mark_notifications_read`, `mark_all_notifications_read`, `private.worker_create_overdue_notifications`, `worker_claim_overdue_alerts`, `worker_mark_notification_sent/failed`), test `supabase/tests/history-notifications-phase-7.sql`, workflow `n8n/workflows/escalation-overdue-alerts.json`. Dashboard: Rent history at `/rent-history` and the Notifications sheet on the bell. Migrations 9 and 10 applied and the 8 SQL checks pass (8 Dec 2026). Migration 11 (`20261208000011_history_totals_amounts.sql`, amounts per status for the summary bar) applied. Workflow imported into n8n (id `u0TDRZFIjIPzBMUy`, not published) and run once: created, claimed one digest, Wapio refused the send (409 session not connected, trial ended), alert went back to pending. Still open: live WhatsApp delivery, the second-run and break-the-send checks, query timing at 150 tenants, visual check of the screens |
| 8 | 8 Dec 2026 (partly done, awaiting review) | Applied and tested: migration 12 (`20261208000012_settings_and_connection.sql`: `update_reminder_settings` with validation and an audit row, `settings_overview`, `private.worker_list_integrations_to_check`, `private.worker_record_connection_status` with one `whatsapp_disconnected` notification per outage, `integrations.disconnected_since`). `supabase/tests/settings-connection-phase-8.sql` passes and rolls back. Sending window limit is 6:00 to 22:00 so reminders never wake a tenant. The reminder and overdue-alert functions already read offsets, window and grace days from the database on every run, so no workflow change was needed. Dashboard built, loaded in Chrome at 390 and 1280 px with no console errors: Settings, Reminders form, WhatsApp, Message texts (read only, sample names), plan bar, account and Sign out, and the red disconnected banner. Left over: saving from the screen and the banner were not exercised; screens not yet compared with boards 12a to 12f. Parked, as agreed on 8 Dec 2026: the reconnect flow, meaning "Check now" and "Check again", the Wapio session-status call (endpoint not yet known), the health check workflow and a failed send marking the session disconnected. Until that workflow exists nothing sets the status, so the WhatsApp row reads Not set up and the banner never shows. Differs from the Phase 8 scope above: the banner has a Reconnect button and the WhatsApp screen shows reconnect steps (open Wapio, reconnect, come back), kept in place on request. `n8n/README.md` not updated. |
| 9 | 8 Dec 2026 (Parts A and B started) | Results in `docs/hardening-results.md`. New tests: `supabase/tests/rent-engine.sql` (passes) and `supabase/tests/isolation-all.sql` (reads, anon, worker and function checks pass; the update and delete attempts still need running in the SQL Editor). Advisors: leaked password protection is off (turn it on); 12 unindexed foreign keys, none urgent. Two touch targets fixed. Parts C and D need the owner. |
