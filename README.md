# PG Buddy by Vency: PG rent collection

WhatsApp-first rent collection for PG and hostel owners in India. The owner uses a mobile-first web dashboard. Tenants only use WhatsApp: no app, no login.

The system creates a rent due for each tenant on their own due date, sends reminders, reads the payment screenshot the tenant sends back, marks the rent Paid when the check passes, and tells the owner about anything overdue.

## How it fits together

```
Owner (browser)                         Tenant (WhatsApp)
      |                                        ^  |
      v                                        |  v
 Dashboard  (Next.js 16)               Wapio  (one shared PG Buddy number)
      |                                        ^  |
      | reads and writes                       |  | webhook: incoming messages
      v                                        |  v
 Supabase Postgres  <------ n8n workflows -----+--+
 (tables, RLS, functions)    (send, claim, record)
                                   |
                                   v
                          OpenRouter vision model (reads screenshots)
```

- **Supabase Postgres is the source of truth.** Tables, row-level security, status rules and message wording all live in the database.
- **The dashboard** reads data through the signed-in owner's session and calls database functions for actions. There is no separate backend.
- **n8n is the automation layer.** It runs on a schedule or on a webhook, asks the database what to do, does the outside work (send a WhatsApp message, read an image), and records the result.
- **Wapio** is the WhatsApp provider. All PGs send and receive through one PG Buddy number; each message opens with the PG's name and ends with its signature.

## Repository layout

| Path | What it holds |
|---|---|
| `dashboard/` | The owner dashboard (Next.js 16, React 19, Tailwind 4, shadcn/ui). See `dashboard/README.md` |
| `supabase/migrations/` | Database schema, row-level security and functions, numbered in the order they are applied |
| `supabase/tests/` | SQL tests. Each one rolls back, so they are safe to run against the live project |
| `supabase/scripts/` | Operator scripts: create a workspace, create or swap the sender, seed demo data |
| `supabase/seed-test.sql` | Re-runnable test tenant for the reminder tests |
| `n8n/workflows/` | The six exported n8n workflows (JSON, no secrets) |
| `n8n/README.md` | Workflow details, send outcomes, the sender runbook, import steps |
| `design/` | Design boards (numbered in reading order), theme tokens, design rules |
| `docs/` | Brief, plans, decisions and test results. See `docs/README.md` |
| `demo-video/` | Local only, git-ignored. Demo reel and screenshots |

## n8n

n8n does the work that has to happen on a clock or in response to WhatsApp. It holds no business rules. The database decides who is due, what the message says and what counts as paid; n8n only carries it out.

How it is kept safe:

- n8n connects to Postgres as a restricted `n8n_worker` role. That role can only call narrow `security definer` functions in the `private` schema (`worker_*`, `claim_*`). The Supabase service-role key is never used in a workflow.
- Message text is written by the database (`private.render_message`). The workflows send exactly what a claim function returns.
- Every send carries an `Idempotency-Key` (the reminder event id, message id or batch id), so a retry never produces a second message.
- Duplicate protection comes from unique keys in the database, not from n8n.
- When the shared sender is `paused` or `disconnected`, every claim function returns nothing. Queued messages wait and go out after the resume.
- Each workflow has an Error Trigger that writes the failure to `workflow_errors`.

| Workflow | Runs | Job |
|---|---|---|
| Rent Dues - Create Upcoming | Daily, 6:00 IST | Creates rent dues for tenants whose due date is within 2 days |
| Rent Reminders - Send | Hourly, 9:00 to 19:00 IST | Claims due reminders, sends each through Wapio, records the result (sent, rate limited, retry, permanent) |
| Intake - Incoming WhatsApp | Webhook `pg-intake` | Matches the sender's phone to a tenant, downloads a screenshot, reads it with a vision model, applies the verdict (Paid or Not verified), replies, or asks for a clearer image (2 tries) |
| Confirmation - Send Paid Message | Every minute | Sends the "payment confirmed" message queued when a rent becomes Paid. 3 attempts, then the owner is notified |
| Escalation - Overdue Alerts | Hourly, 10:00 to 19:00 IST | Creates one notification per rent past the grace period, then sends one WhatsApp digest per PG to the owner |
| Sender Health Check | Hourly, 8:00 to 19:00 IST | Asks Wapio for the session status and records connected or disconnected. A failed check is logged, never saved as disconnected |

All workflow names start with `PG Management - ` in n8n. The reminder days, sending window and grace period are set by the owner in the dashboard and read from the database on every run, so changing them needs no workflow change.

### A rent's life

1. At 6:00 the due is created two days before the due date and shows as **Upcoming**.
2. Reminders go out 1 day before, on the due date, 2 days after and 4 days after.
3. The tenant replies with a payment screenshot. Intake reads it. If the amount equals the rent, a reference was read and it has not been used before in that PG, the rent is **Paid**. Otherwise it is **Not verified** and the owner checks it.
4. Marking a rent Paid (by the check or by the owner) queues a confirmation message to the tenant.
5. After the grace period the rent is **Overdue**, the owner gets a dashboard notification and a WhatsApp digest. Tenant reminders continue on schedule.

Statuses and wording are defined once in `docs/status-spec.md`. Screenshots are deleted after reading and never shown.

## Getting started

### Dashboard

```bash
cd dashboard
npm install
cp .env.example .env.local     # set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                    # http://localhost:3000
```

### Database

Apply `supabase/migrations/` in file order (Supabase SQL editor, CLI, or the Supabase MCP server in `.mcp.json`). Then create a PG with `supabase/scripts/create-workspace.sql` and the shared sender with `supabase/scripts/create-sender.sql`. Run any file in `supabase/tests/` to check a phase; they roll back.

### n8n

1. In n8n choose **Workflows, three dots, Import from file** and import each file in `n8n/workflows/`.
2. Create the credentials and pick them in the nodes: `PG Rent n8n_worker` (Postgres, the restricted role), `Wapio account` (send and download nodes), `OpenRouter account` (the "Read Screenshot" node in Intake).
3. Point the Wapio session webhook at the n8n `pg-intake` URL.
4. Optional: set `WAPIO_WEBHOOK_SECRET` in n8n and in the Wapio session to check webhook signatures. Details are in `n8n/README.md`.
5. Publish the workflows. In production n8n must run on an always-on server.

Sender operations (pause all sending, swap a banned number, resume) are plain SQL, listed in the runbook in `n8n/README.md`.

## Status

The dashboard, database, tests and all six workflows are built. Live WhatsApp checks and the two-PG pilot are waiting on the live number. See `docs/whatsapp-shared-sender-plan.md` for what is done and what is not.

## Statuses

Upcoming, Due, Overdue, Not verified, Paid. See `docs/status-spec.md`.
