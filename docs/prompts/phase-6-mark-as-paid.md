# Prompt: Phase 6, Mark as Paid and the confirmation message

Paste everything below the line into a new Claude Code session opened in `D:\Agency\pg management`.

This phase lets the owner mark a rent due as Paid by hand (cash, bank, or a screenshot that could not be verified), and sends the tenant one "payment confirmed" message. It is a small database function, one confirm screen, and one short n8n workflow.

Before you paste:

1. Phases 4 and 5 are approved. Screenshot checks work, Paid by screenshot works, and the Not verified queue and detail exist.
2. You can run SQL in the Supabase SQL Editor. The session's Supabase connection is read-only, so it gives you SQL and you apply it.
3. The Wapio session is connected and n8n has the `Wapio account` and `PG Rent n8n_worker` credentials.

---

Build Phase 6 of the PG rent project: the owner marks a rent due as Paid, and the tenant gets one confirmation message. Stop and wait for my review at the end.

## Read first

1. `docs/status-spec.md`. Status words and messages come only from here.
2. `docs/IMPLEMENTATION_PLAN.md`: sections 2, 3, 6 and Phase 6.
3. `docs/PG_Rent_Collection_Project_Brief.md`: Mark as Paid and the rent cycle.
4. `docs/n8n-build-decisions.md`.
5. `supabase/migrations/`, all of them. Check the real columns on `rent_dues`, `payment_confirmations`, `payment_submissions`, `message_log`, `notifications` and `audit_events` after migrations 5 to 7, because the first migration is out of date.
6. `design/boards/10b-mark-as-paid-flow`, `10a-not-verified-detail`, `8a-tenant-detail`, and the Components and Patterns boards for the confirm dialog and sheet.
7. The existing dashboard code in `dashboard/` (Tenants and Payments screens, the actions file pattern, the Supabase clients) and the two exported n8n workflows in `n8n/workflows/`, to copy their style.

If something is unclear, ask me before building.

## Rules that never bend

- Owner actions run as the signed-in owner through database functions. Never through an n8n webhook, never with the service-role key.
- The function checks that the signed-in user belongs to the workspace of the rent due. A rent due in another workspace behaves as if it does not exist.
- Paid is final in this phase. Do not build reversing a Paid rent (parked in the spec).
- The confirmation message goes to the tenant exactly once, however many times anyone presses the button or the workflow runs.
- Rent dues and amounts are never edited. Marking Paid only changes the status and adds the confirmation row.
- Status words and message texts exactly as `docs/status-spec.md`. No hex colours in the dashboard. shadcn components only, restyled by the tokens. Flat readable code, no leading underscores, no unrequested files.
- Do not publish workflows. Do not put secrets in any file.

## Database: migration 8 (next free number)

Give me the SQL. Do not apply it yourself. First read the current tables and adapt names to what really exists.

1. `public.mark_rent_due_paid(target_rent_due_id uuid)`, security definer, callable by signed-in users only, in one transaction:
   - Finds the rent due, checks the caller is an owner member of its workspace, and locks the row.
   - If it is already `paid`, changes nothing and returns "already Paid" so the dashboard can show it calmly.
   - Otherwise sets `paid`, inserts one `payment_confirmations` row (`owner_manual`, confirmer id, the amount of the rent due, and the latest related submission if there is one), marks that submission `verified`, writes an `audit_events` row, writes a `payment_confirmed` notification with a dedupe key, and writes one queued outbound `message_log` row of kind `payment_confirmed` for the tenant. That queued row is the outbox. If a tenant has none, do not invent a new table.
   - The message text is the "payment confirmed" text from the spec.
   - Returns what the dashboard needs: the new status, confirmed time and confirmer.
2. Cash or bank payment with no screenshot uses the same function. Do not build a second one. A rent due can be marked Paid from `unpaid` or `not_verified`.
3. A worker function for n8n, `private.worker_claim_confirmation_messages()`, granted only to `n8n_worker`: returns queued `payment_confirmed` rows with the tenant phone and session id, and marks each row claimed so two runs never send the same one. Add `private.worker_mark_message_sent(message_log_id, provider_message_id)` and `private.worker_mark_message_failed(message_log_id, error)`. A failed row can be retried up to 3 times, then it writes a `workflow_failure` notification for the owner.
4. Reminders must stop once the rent due is Paid. Check the existing reminder function already skips Paid dues, and say what you found.
5. Tests in `supabase/tests/`, rolled back at the end:
   - Marking Paid twice in a row creates one confirmation, one notification and one queued message.
   - A user of workspace B cannot mark a rent due of workspace A, and gets the same answer as for a missing id.
   - The `anon` role cannot call it.
   - `not_verified` and `unpaid` both work; the submission becomes `verified`.
   - Claiming twice returns each queued message only once.

## n8n workflow E: "PG Management - Confirmation - Send Paid Message"

- Schedule trigger every minute.
- Call `worker_claim_confirmation_messages`. For each row, send the confirmation through the Wapio send step exactly as the reminders workflow does, with an `Idempotency-Key` built from the message log id.
- On success call `worker_mark_message_sent`. On failure call `worker_mark_message_failed`.
- Respect the sending window. A confirmation is a reply to a payment, so ask me whether it may go outside 9:00 to 20:00. Do not guess.
- Error Trigger followed by a "Log Error" node writing to `workflow_errors`, as in the other workflows.
- Export to `n8n/workflows/` with no secrets and update `n8n/README.md`.

## Dashboard

Build from boards `10b-mark-as-paid-flow`, `10a-not-verified-detail` and `8a-tenant-detail`:

- A Mark as Paid button on the Not verified detail and on the current rent due of the tenant detail. Show it for `unpaid` and `not_verified`, never for Paid.
- Confirm step with the exact wording of the board: "Mark ₹9,000 from Ananya Singh as Paid?", the one support line, then "Yes, I received it" and "Go back". Bottom sheet on phone, dialog from 768 px. The amount and name come from the data, not typed in.
- Disable the confirm button while saving so a double tap cannot send twice. Handle "already Paid" as success, not an error.
- After confirming: the "Marked Paid" toast, the screen shows Paid with a "Confirmed by You, <time>" line, and the row leaves the Not verified queue. The Payments tab badge count and the tenant list update without a manual refresh.
- Errors: a short, calm message with a retry. Never blame the user.
- Tenant detail activity shows "Marked Paid by you" with the date.
- Follow `design/design-system-rules.md`: status badge on the right on one line, no hex colours, no stacked amount and status.

## Checks (do these and report each result)

- Mark a Not verified rent due Paid. It shows Paid at once, one confirmation row exists, the tenant gets one WhatsApp message within about a minute.
- Press confirm twice quickly, and call the function twice from SQL: one confirmation, one message.
- Mark a rent due Paid that has no screenshot (cash). It works the same way.
- Run workflow E twice at once (or trigger it twice): the tenant still gets one message.
- Break the send step on purpose: the row is retried up to 3 times, then the owner gets a failure notification, and the rent due stays Paid.
- After Paid, trigger the reminders workflow: no reminder is sent for that rent due.
- Sign in as a second workspace's owner and try to call the function on the first workspace's rent due: refused, nothing changes.
- Compare the confirm step and result with board 10b at 390 and 1280 px.
- Run the whole normal cycle on the test number: rent due created, reminder sent, tenant sends a screenshot that is Not verified, owner marks Paid, tenant gets the confirmation, no more reminders.

## Done means

- Migration 8 and its tests are applied and passing, workflow E works on the test workspace, and the dashboard matches boards 10a, 10b and 8a.
- A short note: what you built, what you could not test, and any question. Update the Phase 6 row in the phase log of `docs/IMPLEMENTATION_PLAN.md`.

Stop and wait for my review before Phase 7.
