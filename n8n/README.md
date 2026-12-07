# n8n workflows

Two workflows are live in n8n (not published yet). Both use the `PG Rent n8n_worker` Postgres credential, and the reminders workflow also uses the `Wapio account` credential on the "Send to Wapio" node. No secrets are stored in this repository.

| Name in n8n | Runs | Job |
|---|---|---|
| PG Management - Rent Dues - Create Upcoming (Daily 6 AM) | Daily at 6 AM IST | Creates rent dues for tenants whose due date is within 2 days |
| PG Management - Rent Reminders - Send (Hourly) | Every hour, 9:00 to 19:00 IST (11 runs a day, enough for the pilot; shorten the interval or raise the batch size of 20 when tenant numbers grow) | Claims due reminders, writes the message, sends it through Wapio one at a time, records the result |

Each workflow has an Error Trigger followed by a "Log Error" node that writes the failure to `workflow_errors`.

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

In n8n: **Workflows, then the three dots, then Import from file**. The files hold credential names and ids only, no secrets. After import, open each Postgres node and pick `PG Rent n8n_worker`, and on "Send to Wapio" pick `Wapio account`. The files reflect the live workflows as of 7 Dec 2026; re-export them here whenever a workflow changes.
