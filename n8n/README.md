# n8n workflows

Six workflows. All use the `PG Rent n8n_worker` Postgres credential. Sending nodes use `Wapio account`, and the intake workflow also uses `OpenRouter account` on "Read Screenshot". No secrets are stored in this repository.

| Name in n8n | Runs | Job |
|---|---|---|
| PG Management - Rent Dues - Create Upcoming (Daily 6 AM) | Daily at 6 AM IST | Creates rent dues for tenants whose due date is within 2 days |
| PG Management - Rent Reminders - Send (Hourly) | Every hour, 9:00 to 19:00 IST (11 runs a day, enough for the pilot; shorten the interval or raise the batch size of 20 when tenant numbers grow) | Claims due reminders (the database returns the finished message text), sends each through Wapio one at a time, records the result |
| PG Management - Intake - Incoming WhatsApp | Webhook `pg-intake` | Finds the tenant by phone, downloads a screenshot, reads it, applies the verdict and replies. Built, untested, not published |
| PG Management - Confirmation - Send Paid Message | Every minute, any hour (a confirmation is a reply to a payment, so no sending window) | Claims queued "payment confirmed" messages written when the owner marks a rent Paid (`private.worker_claim_confirmation_messages`), sends each through Wapio, then calls `worker_mark_message_sent` or `worker_mark_message_failed`. Up to 3 attempts, then the owner gets a failure notification. Batch of 10, 3 to 5 seconds between sends. Built, not yet run |
| PG Management - Escalation - Overdue Alerts | Every hour, 10:00 to 19:00 IST (the first run is the 10:00 digest) | Calls `worker_create_overdue_notifications` (one `grace_period_passed` notification per rent past the grace period, deduped), then `worker_claim_overdue_alerts`. That sends one WhatsApp digest per workspace to `owner_phone`. `Idempotency-Key` is `overdue-alert-` plus the batch id. Failed sends return to pending and retry hourly, 3 tries, then a `workflow_failure` notification. Built, not yet run |
| PG Management - Sender Health Check (Hourly) | Every hour, 8:00 to 19:00 IST | Lists senders, asks Wapio for the session status, records `connected` or `disconnected`. Built, not yet run |

Each workflow has an Error Trigger followed by a "Log Error" node that writes the failure to `workflow_errors`.

## Settings and connection health (Phase 8)

No workflow changed in Phase 8. An owner changes the reminder days, sending window and grace period in the dashboard (`update_reminder_settings`), and the workflows pick the new values up on their next run because the database functions read them from `workspaces` every time:

| Workflow | Reads from the database each run |
|---|---|
| Rent Reminders - Send (Hourly) | `reminder_offsets`, `send_window_start`, `send_window_end` (inside `private.claim_due_reminders`) |
| Escalation - Overdue Alerts | `grace_days`, `send_window_start`, `send_window_end` (inside `private.worker_create_overdue_notifications` and `private.worker_claim_overdue_alerts`) |
| Rent Dues - Create Upcoming (Daily 6 AM) | none of these |

Workflows that already run at fixed hours (reminders 9:00 to 19:00, alerts from 10:00) still decide when n8n wakes up. The saved sending window only decides what each run may send. A window outside those hours has no effect until the schedule trigger is changed.

## Shared Vency sender (migrations 14 and 15)

All PGs send and receive through one Vency WhatsApp number, stored in `platform_senders`. Each PG points to it with `workspaces.sender_id`. The workflows no longer write any wording: `private.render_message` in the database builds every tenant and owner message (PG display name on the first line, body, PG signature on the last line), and n8n only sends what a claim function returns.

| Workflow change | What |
|---|---|
| Rent Reminders | The "Write Message" Code node is gone. `claim_due_reminders` returns `message_text` |
| Intake | `worker_receive_message` finds the tenant by phone across PGs, scoped to the sender's PGs. The "could not read your screenshot" reply comes from `worker_render_unreadable_reply` |
| Confirmation, Escalation | Same nodes. The claim functions now read the sender and return branded text |
| Sender Health Check (Hourly, new) | Lists senders, asks Wapio for the session status, records `connected` or `disconnected`. An error, timeout or unclear status is logged to `workflow_errors` and never saved as `disconnected` |

When the sender is `paused` or `disconnected`, every claim function returns nothing, so no PG sends. Queued messages stay queued and go out after the resume. Owners get a `messaging_paused` notification and the dashboard banner shows.

### Operator runbook (SQL editor only)

```sql
select private.set_sender_status('<session id>', 'paused');   -- stop all sending, tell all owners
-- run supabase/scripts/create-sender.sql with the new session id and number
select private.set_sender_status('<new session id>', 'active'); -- resume
```

A ban or lost session: pause, swap, resume. A PG that later wants its own number gets its own `platform_senders` row and `workspaces.sender_id` points to it. No code change.

Webhook signature: Wapio's docs say `X-Webhook-Signature` is an HMAC-SHA256 (hex) of the JSON body, keyed by the webhook secret. "Pick Message" checks it only when the n8n environment variable `WAPIO_WEBHOOK_SECRET` is set, so nothing is rejected until you turn it on. To turn it on: set the same secret (16+ characters) in the Wapio session's webhook settings and as `WAPIO_WEBHOOK_SECRET` in n8n, restart n8n, and send one real message. The docs sign the re-serialized body, not the raw bytes, so if real messages get ignored after enabling, remove the variable and check `signature_bad` in the execution. If n8n blocks `require('crypto')` or `$env`, the check silently stays off.

The health check's status call matches the Wapio docs (`GET /api/status`, session id header). Intake now accepts all three documented inbound event names. Live n8n now has the reminders and intake changes (updated 9 Dec 2026). Import `workflows/sender-health-check.json` in n8n; it is only in the repo.

## Send outcomes (inside the reminders workflow)

| outcome | Meaning |
|---|---|
| `sent` | Wapio accepted the message |
| `rate_limited` | Wapio said slow down (429, trial limit, daily cap). Wait is `retry_after` seconds, at most 120 |
| `retry` | Temporary problem (timeout, 5xx, session not connected). Tried again after 10 minutes, up to 3 attempts |
| `permanent` | Do not retry (bad number, invalid input) |

The `Idempotency-Key` header is the reminder event id, so a retry of the same reminder can never create a second message.

## Files and import

| File | Workflow |
|---|---|
| `workflows/rent-dues-create-upcoming.json` | PG Management - Rent Dues - Create Upcoming (Daily 6 AM) |
| `workflows/rent-reminders-send-hourly.json` | PG Management - Rent Reminders - Send (Hourly) |
| `workflows/confirmation-send-paid-message.json` | PG Management - Confirmation - Send Paid Message (built 9 Dec 2026 from the reminders nodes, not yet imported or run; `Idempotency-Key` is the message log id) |
| `workflows/intake-incoming-whatsapp.json` | PG Management - Intake - Incoming WhatsApp (built 8 Dec 2026, untested, not published; also needs the `OpenRouter account` credential on "Read Screenshot" and `Wapio account` on "Download Image") |
| `workflows/escalation-overdue-alerts.json` | PG Management - Escalation - Overdue Alerts (built 8 Dec 2026 from the confirmation workflow nodes, not yet imported or run) |
| `workflows/sender-health-check.json` | PG Management - Sender Health Check (Hourly) (built 9 Dec 2026, not yet imported or run) |

In n8n: **Workflows, then the three dots, then Import from file**. The files hold credential names and ids only, no secrets. After import, open each Postgres node and pick `PG Rent n8n_worker`, and on "Send to Wapio" pick `Wapio account`. Re-export the files here whenever a live workflow changes, so the repo stays the record.
