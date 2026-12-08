# n8n build: clarified decisions and open items

Written 7 Dec 2026. Source of truth for product rules stays `docs/PG_Rent_Collection_Project_Brief.md`. This file records what was decided while planning the n8n workflows.

## Architecture (decided)

- n8n is the backend. There is no separate custom backend or Next.js API for business logic. The dashboard mostly displays data and calls n8n webhooks for actions.
- Supabase (Postgres) is the source of truth. It is a new Supabase project, separate from the WhatsApp AI assistant project. Region: Mumbai (ap-south-1).
- One shared n8n workflow set serves all customers. Each Wapio webhook carries a `sessionId`, which maps to a workspace through the `integrations` table.
- One plain n8n Webhook node receives all Wapio events. The Wapio Trigger node is not used, because it supports only one session per trigger.
- n8n connects to Postgres as a restricted `n8n_worker` role that can only run narrow `security definer` functions in the `private` schema. The Supabase service-role key is not used in workflows.
- Duplicate protection comes from unique keys in the database, not from n8n's Remove Duplicates node.
- OCR: a vision model through OpenRouter, behind a swappable step.
- Wapio: paid plan (256 requests per minute, 4 requests in flight per session). Wapio is a linked-device service, not Meta's official API, so number-ban risk is real and must be validated in the proof of concept.

## Reference system

`D:\Agency\whatsapp automation` (n8n + Wapio + Supabase + OpenRouter lead assistant). Reuse its patterns: Wapio payload extraction (`key.cleanedSenderPn`, reply to `phone@s.whatsapp.net`, skip `fromMe`), the `private` schema and worker functions, RLS helpers. Wapio send endpoint: `POST https://api.wapio.io/api/send-message` with an `Idempotency-Key` header.

## Business rules (decided)

| Rule | Value |
|---|---|
| Due day | The tenant's joining day. Joined on the 3rd and paid the fee that day: next rent is due on the 3rd of the next month, and so on. No shared collection date. The first rent due is the move-in date itself and gets no reminder |
| Rent paid in advance | The payment on a due date covers the next month of stay. Nothing is owed before the due date |
| Reminder schedule | 1 day before, on the due date, 2 days after, 4 days after. Stored as `workspaces.reminder_offsets` = `{-1,0,2,4}`. No reminders after day +4 |
| Rent due record timing | Created 2 days before the due date (`generate_rent_dues(2, 2)`) |
| "Upcoming" label | Before the due date the dashboard shows the rent due as Upcoming (neutral colour), not Due. It is a display label, not a stored status, and is left out of the Due and Overdue counts. On the due date it shows as Pending |
| n8n hosting | Always-on server in production. A laptop is for building and testing only |
| Sending window | 9:00 to 20:00, account timezone |
| Timezone | Asia/Kolkata |
| Grace period | 3 days. After it, the owner is notified in the dashboard and in the owner summary. Tenant reminders continue per schedule |
| Owner summary | A WhatsApp summary message to the owner, in addition to dashboard notifications. Content and time to be decided later; working assumption is a daily digest |
| Month-end due dates | Clamp to the last day of the month (31 becomes 28, 29 or 30) |
| Rental period end | Exclusive: a period runs from its start up to the next period's start |
| Unclear screenshot retries | 2 resend requests, then the rent stays Not verified and the owner is notified in the dashboard |
| Partial payments, late fees | Out of scope |
| Paid | By the owner, or by the AI OCR workflow when the amount equals the rent due, a reference was read, and it was not used before in the workspace. Otherwise Not verified. Images are deleted after reading and never shown |

## Open items

| # | Item | Needed for |
|---|---|---|
| 1 | Supabase project ref: `acugjwgwtugrwytbdbxo` (received 7 Dec 2026). Migrations 1 to 3 applied (user reported success on all three, 7 Dec 2026) | Applying migrations |
| 2 | Whether to output importable n8n workflow JSON, or give an n8n API URL and key (the n8n MCP failed to connect) | Building workflows |
| 3 | Wapio session ID for the PG number (still needed). Test tenant number: 918897642689 (given 7 Dec 2026), loaded by `supabase/seed-test.sql` | Workflow 0 proof of concept |
| 4 | Decided 8 Dec 2026: the owner's alert goes to the owner's own personal WhatsApp number (`workspaces.owner_phone`), which is different from the connected business number | Owner notifications |
| 5 | Reminders stop after day +4 (decided). Owner is told through the dashboard and summary | Reminder workflow |
| 6 | Decided 8 Dec 2026: one daily digest at 10:00 account time (inside the 9:00 to 20:00 window), sent only when rents are past the grace period and still unpaid. Wording: "PG Rent: 3 tenants are overdue (₹24,000). Open the dashboard to see who." Sent to `workspaces.owner_phone`. If that is empty, only the dashboard notification is created | Workflow F |
| 7 | Wapio incoming image payload and media download format (unknown, to capture in the proof of concept) | Workflow C |

## Workflow list

0. Wapio proof of concept: send, receive text and image, media download, reconnect.
1. PG Management - Rent Dues - Create Upcoming (Daily 6 AM): rent due generation.
2. PG Management - Rent Reminders - Send (Hourly, 9:00 to 19:00 IST): claim, write, send through Wapio, record the result (slot-idempotent).
3. C: incoming WhatsApp intake (dedupe, tenant match, store media, create submission, acknowledge).
4. D: AI OCR (read, auto-pay or Not verified, resend or notify owner).
5. E: confirmation notification to tenant, after owner or trusted-source confirmation.
6. F: grace-period escalation and owner summary.

Decision: no separate helper workflows. The WhatsApp send steps live inside the reminders workflow, and each workflow has its own Error Trigger and "Log Error" node that writes to `workflow_errors` (this keeps the workflow count low). A WhatsApp connection health check is still to do, as a node inside an existing workflow.

Tenant deactivation needs no workflow. It is data changes in the database, and the other workflows skip inactive tenants.

## Build status (7 Dec 2026)

Live in n8n (local, unpublished); exported copies are in `n8n/workflows/`:

| Workflow | n8n id | Status |
|---|---|---|
| PG Management - Rent Dues - Create Upcoming (Daily 6 AM) | `NvN1NXm49pZjGna3` | Tested: creates one rent due, no duplicate on a second run |
| PG Management - Rent Reminders - Send (Hourly) | `Vb1dHdVyiNuFdHmz` | Tested: "due tomorrow" and "due today" delivered to the test number, second run sends nothing, a failed send (session not connected) was retried after 10 minutes and delivered |

Database (Supabase, applied): migrations 1 to 3 in `supabase/migrations/` (tables, row-level security, scheduling functions and the `n8n_worker` role). `supabase/seed-test.sql` loads the test tenant.

Decisions taken while building:
- Two workflows only. The send step is an HTTP Request node, not the Wapio node: the Wapio node cannot send the `Idempotency-Key` header and hides the HTTP status and retry time. Use the Wapio nodes for later jobs (Wapio Trigger for replies, Decrypt Media for screenshots, Get Status for a health check).
- Reminders run hourly from 9:00 to 19:00 (11 runs a day), 20 reminders per run, 5 to 8 seconds between messages. Shorten the interval or raise the batch size as tenant numbers grow.
- Failed sends retry after 10 minutes, at most 3 attempts. Wapio rate limits wait the time Wapio asks (up to 120 seconds) without using an attempt.
- Workflows are named with the prefix "PG Management - ".

Not done yet:
- Tests for 2 days late, 4 days late, screenshot already submitted, tenant paused, and the joining-day rent due. The send step was re-checked only after switching back to the HTTP Request in the code, not in a run.
- Publish both workflows, then check the error logging with a real failure (n8n runs the Error Trigger only for published runs).
- Wapio paid plan (the free trial allows 1 message a minute and 50 a day) and rotate the exposed Wapio token.
- Always-on server for n8n.
- Delete the test tenant and set the real 9:00 to 20:00 send window before real tenants are added.
- Workflows C to F, and the owner dashboard.

## Decision update (7 Dec 2026, dashboard planning)

- Owner actions from the dashboard (tenants, rent changes, pause reminders, Mark as Paid) call Supabase database functions as the signed-in owner. They do not go through n8n webhooks. This replaces the architecture line saying the dashboard calls n8n webhooks for actions. n8n still does all WhatsApp work.
- Owners do not sign up. The workspace and owner login are created by script. See `docs/IMPLEMENTATION_PLAN.md`.
