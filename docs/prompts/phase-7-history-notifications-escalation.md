# Prompt: Phase 7, Rent history, Notifications and overdue alerts

Paste everything below the line into a new Claude Code session opened in `D:\Agency\pg management`.

This phase has three parts: the Rent history screen, the Notifications sheet, and one n8n workflow that tells the owner about overdue rent (in the dashboard and once on WhatsApp). It asks you one question before it builds the WhatsApp part.

Before you paste:

1. Phases 4, 5 and 6 are approved, so Paid, Not verified and owner confirmations all exist.
2. The test workspace has mixed rent dues: Paid by screenshot, Paid by owner, Not verified, Due, Overdue and one not yet due. Use or extend `supabase/seed-test.sql`.
3. You can run SQL in the Supabase SQL Editor. The session's Supabase connection is read-only, so it gives you SQL and you apply it.
4. The owner's alert goes to the owner's own personal WhatsApp number, which is different from the connected business number. Make sure `workspaces.owner_phone` is set for the test workspace to a number you can read messages on (your own, not the test tenant's).

---

Build Phase 7 of the PG rent project: Rent history, Notifications, and overdue alerts for the owner. Stop and wait for my review at the end.

## Read first

1. `docs/status-spec.md`. Status words come only from here. Badge words: Upcoming, Due, Overdue, Not verified, Paid.
2. `docs/IMPLEMENTATION_PLAN.md`: sections 2, 3, 6 and Phase 7.
3. `docs/n8n-build-decisions.md`: grace period, owner summary, sending window, open items 4 (decided) and 6.
4. `docs/PG_Rent_Collection_Project_Brief.md`: reporting basis, rent history, notifications and escalation.
5. `supabase/migrations/`, all of them. Check the real columns of `rent_dues`, `payment_submissions`, `payment_confirmations`, `notifications`, `workspaces` and the tenant and rent views, because the first migration is out of date.
6. Boards in `design/boards/`: `11a-rent-history`, `11b-rent-history-desktop`, `11e-rent-history-states`, `11c-notifications`, `11d-notification-states`, plus `4-overview-screen` and `8a-tenant-detail` for the existing patterns.
7. The dashboard in `dashboard/`. Phase 3 may already have built a notifications bell with read marking, and Phase 2 built the tenant history list. Reuse them. Do not build a second copy.
8. `n8n/workflows/` and `n8n/README.md` for style: credentials `PG Rent n8n_worker` and `Wapio account`, Error Trigger followed by "Log Error", names starting "PG Management - ".

If anything is unclear, ask me before building.

## Decided, and one question to ask me first

Decided: the owner's alert goes to the owner's own personal WhatsApp number, stored as `workspaces.owner_phone`. It is a different number from the connected business number, so the Wapio session sends to it like to any other number. If `owner_phone` is empty, skip the WhatsApp alert, keep the dashboard notification, and show that in the report.

Ask me:
1. What does the owner message say, and when does it go? Working assumption from the decisions file: one daily digest. Propose short wording and a time inside the sending window, and wait for my yes.

## Rules that never bend

- Owner actions run as the signed-in owner. Reads use row-level security through views or functions. Never an n8n webhook for dashboard actions, never the service-role key.
- n8n connects only as `n8n_worker` through narrow `security definer` functions in the `private` schema.
- Every number on Rent history uses the same display-label logic and the same basis as the Overview and the Tenants list: counted by due date. Use the existing database view or function. Do not recompute labels in the dashboard.
- Rent dues and amounts are never edited. This phase is read-only for rent data.
- Screenshots are never shown or stored. There is no image anywhere in these screens.
- Duplicate protection comes from the database. A notification is created once per rent due, enforced by the unique dedupe key, however many times the workflow runs.
- Status words and messages exactly as the spec. No hex colours in the dashboard, shadcn components only, status badge on the right of a row on one line, flat readable code, no leading underscores, no unrequested files.
- Do not build Settings or the WhatsApp connection check. That is Phase 8. Do not publish workflows or put secrets in files.

## Database: next free migration number

Give me the SQL. Do not apply it yourself. Adapt names to what really exists.

1. Rent history read model: a view or function that returns, per rent due, the tenant, rental period, due date, amount, display label, days late, paid date, source (`Screenshot`, `You`) and the owner-facing reason where it is Not verified. It filters by period (month), status label, overdue only, and tenant, searches by tenant name, and pages 30 at a time. It also returns the period totals for the summary bar: collected, expected, and the count per label, all counted by due date, matching the Overview. Index it for 150 tenants over a year and show me the query plan timing as the signed-in owner.
2. `mark_notifications_read(notification_ids)` and `mark_all_notifications_read()` for the signed-in owner, workspace checked. Skip them if Phase 3 already has them, and say what you found.
3. A worker function `private.worker_create_overdue_notifications()` for `n8n_worker` only: for each rent due that is past the grace period and still unpaid or Not verified, insert one `grace_period_passed` notification with a dedupe key from the rent due id, and set `grace_alert_sent_at`. Running it again creates nothing. A rent that becomes Paid before the run creates nothing.
4. Worker functions to hand the WhatsApp alert to n8n once: return notifications whose `whatsapp_status` is `pending`, claim them so two runs never send the same one, and `private.worker_mark_notification_sent` / `private.worker_mark_notification_failed`. Allow 3 tries, then write a `workflow_failure` notification.
5. Tests in `supabase/tests/`, rolled back at the end: the grace notification is created once and only after the grace days; another workspace's owner sees none of it; the history function returns the same totals as the Overview; mark-read affects only the caller's workspace; claiming twice returns each alert once.

## n8n workflow F: "PG Management - Escalation - Overdue Alerts"

- Schedule trigger every hour, inside the sending window only.
- Call `worker_create_overdue_notifications`, then claim pending alerts and send the owner message through the Wapio send step exactly as the reminders workflow does, to `workspaces.owner_phone`, with an `Idempotency-Key` built from the notification id.
- Send the digest wording and time I approved. One message, never one per tenant.
- On send success mark sent. On failure mark failed and retry up to 3 times.
- Tenant reminders are not touched. They continue per the schedule.
- Error Trigger followed by "Log Error" writing to `workflow_errors`. Export to `n8n/workflows/` with no secrets and update `n8n/README.md`.

## Dashboard

Build from boards 11a to 11e and the existing patterns:

- **Rent history** at `/history` (the History tab). Phone: month picker, search, filter chips with counts (All, Paid, Not verified, Due, Overdue), the collected-amount summary bar, rows grouped by due date, "Load more". Desktop from 1120 px: the table with Tenant, Rental period, Due date, Amount, Status, Paid on and Source. States from board 11e: no filter results with "Clear filters", no rents in the month, loading, could not load.
- Filters are kept in the URL so the back button and a refresh keep them. Changing the month or a filter never shows a stale list.
- Tapping a row opens the tenant detail. "Rent history" on the tenant detail links here filtered by tenant.
- **Notifications sheet** from the bell, as board 11c: Today and Earlier groups, a coloured icon tile per kind, unread dot, "Mark all read", tap a row to mark it read and open the related tenant or payment. Bell badge shows the unread count and refreshes without a manual reload. States from board 11d.
- Notification kinds that exist: `verification_failed`, `grace_period_passed`, `payment_confirmed`, `whatsapp_disconnected`, `workflow_failure`. Each has one icon tile and one-line text. Write the texts short, as the board shows.
- Follow `design/design-system-rules.md`, especially "Less text" and "Rows". Compare with the boards by eye at 390 and 1280 px.

## Checks (do these and report each result)

- Totals on Rent history equal the Overview and the Tenants filter counts for the same month, and match a hand count in SQL.
- Filter by Overdue, search a name, change the month: the list, counts and URL stay consistent. Browser back returns to the previous filter.
- Open the page with 150 tenants and 12 months of data: first page of 30 loads quickly (report the timing).
- Move a test rent due so it is 4 days past its due date with a 3-day grace period: exactly one `grace_period_passed` notification appears, and a second run adds none. Mark that rent Paid before the next run: no notification is created.
- The owner receives one WhatsApp message on their own number at the agreed time, not one per overdue tenant, and not twice if the workflow runs twice.
- Break the send step on purpose: it retries up to 3 times, then the owner sees a `workflow_failure` notification, and no duplicate message goes out afterwards.
- Mark a notification read and mark all read. The bell count updates, and a second workspace's notifications are untouched.
- Sign in as a second workspace's owner: Rent history and Notifications show none of the first workspace's data.
- Tenant reminders still send on their schedule after this workflow is on.

## Done means

- The migration and tests pass, workflow F works on the test workspace, and Rent history and Notifications match boards 11a to 11e.
- A short note: what you built, what you could not test, and any question. Update the Phase 7 row in the phase log of `docs/IMPLEMENTATION_PLAN.md`, and open item 6 in `docs/n8n-build-decisions.md` with my answer.

Stop and wait for my review before Phase 8.
