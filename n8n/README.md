# n8n workflows

Two workflows are live in n8n (not published yet). Both use the `PG Rent n8n_worker` Postgres credential, and the reminders workflow also uses the `Wapio account` credential on the "Send to Wapio" node. No secrets are stored in this repository.

| Name in n8n | Runs | Job |
|---|---|---|
| PG Management - Rent Dues - Create Upcoming (Daily 6 AM) | Daily at 6 AM IST | Creates rent dues for tenants whose due date is within 2 days |
| PG Management - Rent Reminders - Send (Hourly) | Every hour, 9:00 to 19:00 IST (11 runs a day, enough for the pilot; shorten the interval or raise the batch size of 20 when tenant numbers grow) | Claims due reminders, writes the message, sends it through Wapio one at a time, records the result |
| PG Management - Confirmation - Send Paid Message | Every minute, any hour (a confirmation is a reply to a payment, so no sending window) | Claims queued "payment confirmed" messages written when the owner marks a rent Paid (`private.worker_claim_confirmation_messages`), sends each through Wapio, then calls `worker_mark_message_sent` or `worker_mark_message_failed`. Up to 3 attempts, then the owner gets a failure notification. Batch of 10, 3 to 5 seconds between sends. Built, not yet run |

| PG Management - Escalation - Overdue Alerts | Every hour, 10:00 to 19:00 IST (the first run is the 10:00 digest) | Calls `worker_create_overdue_notifications` (one `grace_period_passed` notification per rent past the grace period, deduped), then `worker_claim_overdue_alerts`. That sends one WhatsApp digest per workspace to `owner_phone`. `Idempotency-Key` is `overdue-alert-` plus the batch id. Failed sends return to pending and retry hourly, 3 tries, then a `workflow_failure` notification. Built, not yet run |

Each workflow has an Error Trigger followed by a "Log Error" node that writes the failure to `workflow_errors`.

## Settings and connection health (Phase 8)

No workflow changed in Phase 8. An owner changes the reminder days, sending window and grace period in the dashboard (`update_reminder_settings`), and the workflows pick the new values up on their next run because the database functions read them from `workspaces` every time:

| Workflow | Reads from the database each run |
|---|---|
| Rent Reminders - Send (Hourly) | `reminder_offsets`, `send_window_start`, `send_window_end` (inside `private.claim_due_reminders`) |
| Escalation - Overdue Alerts | `grace_days`, `send_window_start`, `send_window_end` (inside `private.worker_create_overdue_notifications` and `private.worker_claim_overdue_alerts`) |
| Rent Dues - Create Upcoming (Daily 6 AM) | none of these |

Workflows that already run at fixed hours (reminders 9:00 to 19:00, alerts from 10:00) still decide when n8n wakes up. The saved sending window only decides what each run may send. A window outside those hours has no effect until the schedule trigger is changed.

Waiting for the parked health check workflow, not built yet: `private.worker_list_integrations_to_check()` lists the Wapio sessions, and `private.worker_record_connection_status(session_id, 'connected' | 'disconnected')` saves the result and creates one `whatsapp_disconnected` notification per outage. Until a workflow calls it, nothing sets the connection status. When it is built, a Wapio error or timeout must be logged to `workflow_errors` and must never be recorded as `disconnected`. Both functions are granted to `n8n_worker` only.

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
| `workflows/wapio-poc.json` | PG Management - Wapio PoC (throwaway; the Wapio session id and test phone are replaced with `YOUR_WAPIO_SESSION_ID` and `91XXXXXXXXXX`) |

In n8n: **Workflows, then the three dots, then Import from file**. The files hold credential names and ids only, no secrets. After import, open each Postgres node and pick `PG Rent n8n_worker`, and on "Send to Wapio" pick `Wapio account`. The files reflect the live workflows as of 7 Dec 2026; re-export them here whenever a workflow changes.
