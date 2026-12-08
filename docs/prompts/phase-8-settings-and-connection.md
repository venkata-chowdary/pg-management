# Prompt: Phase 8, Settings and WhatsApp connection health

Paste everything below the line into a new Claude Code session opened in `D:\Agency\pg management`.

This phase lets the owner change reminder timing without anyone touching n8n, see whether WhatsApp is connected, and be told loudly when it is not. It is a settings database function, a health-check workflow, and the Settings screens. Reconnecting from the dashboard is not part of it.

Before you paste:

1. Phases 4 to 7 are approved. Intake works, the owner is notified of overdue rent, and the Overview already has a WhatsApp health line.
2. The Wapio session for the test workspace is in `integrations` and connected. You can disconnect and reconnect the test number on purpose to test the disconnected state.
3. You can run SQL in the Supabase SQL Editor. The session's Supabase connection is read-only, so it gives you SQL and you apply it.
4. Reconnecting WhatsApp from the dashboard is parked for a later phase (see "Parked" below). In this phase the dashboard only shows whether WhatsApp is connected. If it is disconnected, you reconnect it yourself in Wapio.

---

Build Phase 8 of the PG rent project: Settings, reminder schedule, grace period, WhatsApp connection health, plan usage and account. Stop and wait for my review at the end.

## Read first

1. `docs/status-spec.md` and `docs/IMPLEMENTATION_PLAN.md`: sections 2, 3, 6 and Phase 8.
2. `docs/n8n-build-decisions.md`: reminder offsets, sending window 9:00 to 20:00 Asia/Kolkata, grace period 3 days, open items.
3. `docs/PG_Rent_Collection_Project_Brief.md`: Settings, WhatsApp connection, disconnected and failed states, plans and limits.
4. `docs/wapio-poc-results.md`, if it exists: how connection status and reconnecting really work.
5. `supabase/migrations/`, all of them. Check the real columns of `workspaces`, `integrations`, `subscriptions`, `subscription_plans`, `notifications`, `audit_events` and `workflow_errors` first, because the first migration is out of date.
6. Boards in `design/boards/`: `12a-settings`, `12b-reminders`, `12c-whatsapp-connection`, `12d-settings-states`, `12e-reminders-and-plan-states`, `12f-settings-desktop`, plus `4-overview-screen` for the WhatsApp health line.
7. The dashboard in `dashboard/` (the Overview health line, the notifications bell, the tenants limit state, the account menu with Sign out). Reuse them. Do not build second copies.
8. `n8n/workflows/` and `n8n/README.md`, especially the reminders workflow: find exactly where it reads the offsets, the sending window and the grace days, and whether it reads them from the database each run or has them fixed.

If anything is unclear, ask me before building.

## Parked: the reconnect flow (do not build)

Decided: the whole reconnect flow is parked for a later phase. Do not build, and do not leave stubs for:
- the reconnect steps, "Check now", "Check again", the "Checking" and "Still disconnected" states (board `12c` frames 3 and 4, and the steps list on frame 2);
- `request_connection_check()`, `check_requested_at`, or any faster one-minute check;
- a "Reconnect" button on the banner;
- any pairing code or QR in the dashboard.

What stays in this phase: the dashboard shows the connection status, the last check time, the red disconnected banner (without a button), and one `whatsapp_disconnected` notification per outage. The status is updated by the 5-minute health check below. The later phase will replace polling with Wapio connection events and may add reconnecting inside the dashboard, depending on what the Phase 4 proof of concept found. Add a short note about this in `docs/IMPLEMENTATION_PLAN.md` if the plan does not already have it.

## Question to ask me first (do not guess)

1. Where does the health check live: inside an existing scheduled workflow, or a new "PG Management - Health - WhatsApp Connection" workflow? Give your recommendation and the reason, and wait for my yes.

## Rules that never bend

- Owner actions run as the signed-in owner through database functions. Never through an n8n webhook, never with the service-role key.
- n8n connects only as `n8n_worker` through narrow `security definer` functions in the `private` schema.
- Settings changes are validated in the database function, not only on the screen. A bad value is refused with a clear message and changes nothing.
- A settings change affects future reminders only. It never rewrites reminders already sent, rent dues, or rent amounts.
- Every change is written to `audit_events` with the owner, the old value and the new value.
- No hex colours in the dashboard, shadcn components only, status words as in the spec, flat readable code, no leading underscores, no unrequested files. Do not publish workflows or put secrets in files.
- Message texts are shown read-only in this phase. No editing of templates.

## Database: next free migration number

Give me the SQL. Do not apply it yourself. Adapt names to what really exists.

1. `update_reminder_settings(offsets smallint[], window_start time, window_end time, grace_days smallint)` for the signed-in owner, workspace checked, in one transaction. Rules, enforced in the function:
   - Offsets: between 1 and 4 values, each between -7 and 14, no duplicates, stored sorted.
   - Sending window: start before end, and both inside 6:00 to 22:00. Say what limit you chose and why.
   - Grace days: 0 to 30.
   - Writes the audit row and returns the saved values. A rejected call returns a plain message such as "Each day can be used once" or "End time must be after start time", matching the screen.
2. Check that the reminders workflow and the daily rent-dues workflow read these values from the database each run. If anything is fixed in the workflow, tell me and fix it as part of this phase, because the exit check depends on it.
3. Connection health (polling only):
   - Worker functions for `n8n_worker` only: list the integrations to check, and `private.worker_record_connection_status(session_id, status)`, which updates `integrations.status` and `last_health_check_at`, and creates one `whatsapp_disconnected` notification when the status changes to disconnected (dedupe key per outage). When it reconnects, the outage is closed. Running it twice with the same status creates nothing new.
4. `settings_overview()` for the owner: connection status and last check, the reminder settings, plan name, active tenant count and limit, owner email. One call, so the screen loads once.
5. Tests in `supabase/tests/`, rolled back at the end: a bad offset, a duplicate day, a reversed window and a grace value of 31 are refused with no change; a second workspace's owner cannot read or change the first one's settings or connection; the disconnect notification is created once per outage and not again on a repeat check; the audit row records old and new values.

## n8n: health check

Use the location I approve in the question above.

- Every 5 minutes: call Wapio's session status for each listed integration, then `worker_record_connection_status`.
- A failed status call is "could not check", not disconnected. It writes a `workflow_errors` row and does not change the status.
- Wapio errors, rate limits and timeouts must never create a false disconnect.
- Error Trigger followed by "Log Error". Export to `n8n/workflows/` with no secrets and update `n8n/README.md`.

## Dashboard

Build from boards 12a to 12f:

- **Settings** (`/settings`): the cards on 12a. Rows open the screens below. Message texts opens a read-only list of the tenant messages.
- **Reminders** (12b): rows to change each reminder day with Add and Remove, From and To times, a grace stepper with 0 and 30 limits, and a sticky "Save changes". Validation errors as on 12e, shown next to the field. Saving shows the "Saved" toast. The button is disabled while saving. Leaving with unsaved changes asks once.
- **WhatsApp** (first two frames of 12c, simplified): a read-only status card with the phone number, Connected or Disconnected, and "Checked 2 min ago". When disconnected it shows "Reminders stopped". No steps, no buttons, no Check again.
- **Disconnected banner** (12d, without the Reconnect button): a red banner under the header on every screen while the connection is disconnected, with the text "WhatsApp is disconnected". It links to the WhatsApp status screen. It disappears on its own when the next health check sees it connected.
- **Plan** (12e): active tenants against the limit. At the limit the bar is red with the one-line message, and Add tenant stays disabled as built in Phase 2.
- **Account**: owner email and Sign out.
- States: loading, could not load with "Try again" (12d).
- Desktop from 1120 px as board 12f. Follow `design/design-system-rules.md`, especially "Less text". Compare with the boards by eye at 390 and 1280 px.

## Checks (do these and report each result)

- Change the reminder days, the sending window and the grace period in Settings. Run the reminders workflow and confirm it uses the new offsets and window. Run the overdue-alert workflow and confirm it uses the new grace days.
- Try each bad value from the screen and from SQL: all refused, nothing saved, audit unchanged.
- Disconnect the test number on purpose. After the next health check the banner appears on every screen, the WhatsApp screen shows Disconnected, and exactly one `whatsapp_disconnected` notification exists. A second check adds none.
- Reconnect it in Wapio. After the next check the status is Connected and the banner goes away, with no new notification.
- Break the Wapio status call on purpose: the status does not flip to disconnected, and `workflow_errors` has a row.
- Sign in as a second workspace's owner: Settings shows only their own data, and they cannot change the first workspace's values from SQL or the API.
- Add a tenant at the plan limit: refused with the message from the screen.
- Sign out works and a signed-out visit to `/settings` goes to sign in.

## Done means

- The migration and tests pass, the health check works on the test workspace, and Settings matches boards 12a to 12f.
- An owner can change timing without anyone touching n8n.
- A short note: what you built, what you could not test, and any question. Update the Phase 8 row in the phase log of `docs/IMPLEMENTATION_PLAN.md`.

Stop and wait for my review before Phase 9.
