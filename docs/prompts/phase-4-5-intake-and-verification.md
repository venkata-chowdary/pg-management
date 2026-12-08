# Prompt: Phases 4 and 5 together, WhatsApp intake and verification

Paste everything below the line into a new Claude Code session opened in `D:\Agency\pg management`.

This is one n8n workflow built in stages: "PG Management - Intake - Incoming WhatsApp". Stage 1 receives the screenshot and replies. Stage 2 reads it and decides Paid or Not verified. The dashboard queue comes last.

It stops twice for you: after the Wapio proof of concept (Part A) and after intake works (Part B).

Before you paste:

1. Phases 2 and 3 are approved and the two existing n8n workflows run on your n8n.
2. The Wapio paid plan is active, the number is connected, and its session id is in `integrations` for the test workspace.
3. Your n8n has a public webhook URL that Wapio can reach.
4. You can run SQL in the Supabase SQL Editor. The session's Supabase connection is read-only, so it gives you SQL and you apply it.
5. You have an OpenRouter API key saved as an n8n credential (not in any file) and have chosen the vision model.
6. The old Wapio token that was exposed is rotated.

---

Build Phases 4 and 5 of the PG rent project as one workflow and one dashboard queue. Do Part A, then stop. Do the rest in order and stop again after Part B.

## Read first

1. `docs/status-spec.md`. This is the only source for status words and the screenshot rules. If anything below disagrees with it, the spec wins and you tell me.
2. `docs/IMPLEMENTATION_PLAN.md`: sections 2, 3, 6 and the merged "Phases 4 and 5".
3. `docs/n8n-build-decisions.md`: architecture, business rules, open items 3 and 7.
4. `docs/PG_Rent_Collection_Project_Brief.md`: screenshot intake, unclear screenshot, auto-pay rule, workflows C and D.
5. `supabase/migrations/` (including migration 6, `20261208000006_whatsapp_intake.sql`, and its test `supabase/tests/intake-phase-4.sql`), and `n8n/README.md` plus the two exported workflows in `n8n/workflows/` for style: credential names `PG Rent n8n_worker` and `Wapio account`, an Error Trigger followed by a "Log Error" node, names starting "PG Management - ".
6. Boards in `design/boards/`: `9a-payments-queue`, `9b-payments-states`, `10a-not-verified-detail`.
7. Read only, never change: `D:\Agency\whatsapp automation` for Wapio payload patterns (`key.cleanedSenderPn`, reply to `phone@s.whatsapp.net`, skip `fromMe`).

If something is unclear, ask me. Do not guess Wapio behaviour: test it.

## Rules that never bend

- One plain n8n Webhook node receives all Wapio events. No Wapio Trigger node.
- The session id on the event maps to the workspace through `integrations`. Never trust a workspace or tenant id from anywhere else.
- n8n connects to Postgres only as `n8n_worker`, through narrow `security definer` functions in the `private` schema. Never use the Supabase service-role key.
- Duplicates are stopped by unique keys in the database (`unique (workspace_id, direction, provider_message_id)`), not by n8n's Remove Duplicates node.
- Screenshot images are never stored anywhere: not in Storage, not in the database, not in files. The image lives only in n8n memory while it is read, then it is gone. Turn off saving of execution data for this workflow so binaries and OCR text do not stay in n8n's execution history. The dashboard never shows images.
- A rent due becomes Paid automatically only when all three hold: the amount read equals the rent due, a reference was read, and that reference was not used before in the workspace. Missing reference means Not verified. Otherwise Not verified with a one-line reason. Words and messages exactly as in `docs/status-spec.md`.
- Never reveal another tenant's data in any message.
- Do not build Mark as Paid, the owner manual path or the owner summary. Those are Phase 6 and 7.
- Do not publish workflows. Do not store secrets in any file. Flat readable code, no leading underscores.

## Part A: Wapio proof of concept (then stop)

Test with real messages on the test number `918897642689` and the test workspace, in a throwaway workflow "PG Management - Wapio PoC":

1. Send a text from n8n. Record status, body and `Idempotency-Key` behaviour.
2. Receive a text. Save the payload, with phone digits and tokens redacted.
3. Receive an image (a real payment screenshot from the phone). Save the payload. Find where the media is, whether it is encrypted, and what download or decrypt step is needed.
4. Download the image into n8n memory and confirm it opens as a valid image.
5. Send the same message twice and see whether Wapio redelivers events. Record the event ids.
6. Disconnect and reconnect the session. Record what events fire and how long recovery takes.
7. Burst 10 sends and compare with the limits (256 requests per minute, 4 in flight per session).
8. Run the image through the OpenRouter vision step with 3 real screenshots (clear, blurred, wrong amount) and record: time taken, cost per image, whether amount and reference are read correctly. Say which model you used.

Write `docs/wapio-poc-results.md` with what worked, what failed, redacted payload shapes for text and image, the media download steps, the OCR results, and a recommendation: suitable, suitable with conditions, or not suitable. Update open item 7 in `docs/n8n-build-decisions.md`. Export the PoC workflow to `n8n/workflows/` with no secrets. Report and stop. Wait for my go.

## Part B: intake (after my go)

Migration 6 already exists in `supabase/migrations/`. It holds `private.worker_receive_message` and `private.worker_log_intake_error`. Check it against the PoC result and fix it if the real payloads need it. Give me the SQL to apply, and the test `supabase/tests/intake-phase-4.sql` to run. Do not apply anything yourself. Wait until I confirm both are done.

Then build the first half of "PG Management - Intake - Incoming WhatsApp":

1. Webhook receives every Wapio event and answers 200 straight away; the rest of the work continues afterwards.
2. Ignore `fromMe` and non-message events.
3. Call `worker_receive_message`. Unknown session or unknown number: it returns nothing to send, and nothing is created.
4. If it returns a reply, send it through the Wapio send step, with the returned `Idempotency-Key`, exactly as the reminders workflow does.
5. Text, other files, a duplicate message, a screenshot for a rent already Paid, and an inactive tenant behave as the function defines.
6. Error Trigger, then `worker_log_intake_error`.

Check with a real screenshot from the test phone: one submission row (`received`), one acknowledgement "We have received your payment screenshot and it is being checked.", none stored anywhere. Send the same screenshot twice and replay the same webhook payload: still one submission and one acknowledgement.

Report and stop. Wait for my go.

## Part C: verification (after my go)

### Database, migration 7

Give me the SQL. First inspect the real tables, then add only what is missing, for example on `payment_submissions` the amount read, the reference read, the one-line reason and the resend count; and a unique key so the same reference cannot be used twice in a workspace (a partial unique index on the confirmation reference).

One function for the worker, `private.worker_apply_verification(...)`, security definer, granted only to `n8n_worker`:
- Takes the submission, the amount read and the reference read.
- Passes only when all three auto-pay conditions hold. Then in one transaction: `payment_submissions.status = 'verified'`, the rent due becomes `paid`, one `payment_confirmations` row with method `screenshot_auto`, a notification, and a message log row for the confirmation. It returns the "payment confirmed" text and the tenant phone.
- Otherwise: submission `failed`, rent due `not_verified`, a one-line reason such as "Read ₹7,000, rent is ₹8,500". If the resend count is under 2, it returns "We could not verify your payment. Please send a clearer screenshot." and adds 1. At the second failed resend it returns nothing to send and writes a notification for the owner.
- A rent due already Paid: change nothing.
- A submission that is not linked to a rent due (tenant has several open dues): fail it with a reason, and tell the owner through a notification.
- Replaying the same call changes nothing the second time.

Add tests to `supabase/tests/` for: exact match passes; wrong amount; no reference; reused reference (including from another tenant in the same workspace); the same reference in another workspace is allowed; already Paid; replayed call; the second resend ending in an owner notification.

### n8n: second half of the same workflow

After `worker_receive_message` returns the acknowledgement for an image:
1. Download the image into memory (as proved in Part A). On failure: log the error, ask the tenant to send it again, and make no half submission.
2. Send it to the vision model through a swappable OpenRouter step. Ask for the amount in rupees and the payment reference as strict JSON, and treat anything unreadable as null.
3. Call `worker_apply_verification`. Send the returned message through the same Wapio send step, with an `Idempotency-Key`.
4. The image is never written anywhere. Make sure no node writes it to disk, a database or Storage.

Export the workflow to `n8n/workflows/` (no secrets) and update `n8n/README.md`.

### Checks (report each result)

- Clear screenshot, correct amount, new reference: rent due becomes Paid, tenant gets the confirmation, reminders stop.
- Blurred screenshot: Not verified, tenant asked for a clearer one. Send two more bad ones: after the second resend the owner gets a notification and the tenant gets nothing more.
- Wrong amount: Not verified with "Read ₹X, rent is ₹Y".
- Reused reference: Not verified, nothing paid.
- Same screenshot sent twice and the same webhook replayed twice: one result, one message each.
- A second workspace with the same phone number: a message on workspace one's session never touches workspace two.
- Break the vision step on purpose: the rent due stays unpaid, `workflow_errors` has a row, the tenant is told to resend, nothing is stored.
- After every run, confirm no image exists in any bucket, table or n8n execution data.

## Part D: dashboard Payments queue and detail

Build `/payments` and the detail screen from boards `9a-payments-queue`, `9b-payments-states` and `10a-not-verified-detail`:

- "Not verified" queue: tenant name, a one-line reason, status badge on the right on one line. Empty state "Nothing is waiting to be verified", plus loading and could-not-load states.
- Payments tab badge: the count of Not verified rent dues. Refresh by polling or Realtime.
- Detail: reason line, due date and rental period as separate lines, link to the tenant. No image anywhere. Leave Mark as Paid out; it is Phase 6.
- Read from the same view and label rules as the Tenants list, so numbers match.
- Follow `design/design-system-rules.md`: no hex codes, shadcn components only, no stacked amount and status.

Check by eye against the boards at 390 and 1280 px, then sign in as a second workspace's owner and confirm the queue is empty.

## Done means

- `docs/wapio-poc-results.md` exists and the decision was mine.
- One workflow handles intake and verification on the test workspace for all checks above.
- The Payments queue and detail match the boards.
- A short note of what you built, what you could not test, and any question. Update the phase log in `docs/IMPLEMENTATION_PLAN.md` for both Phase 4 and Phase 5.

Stop and wait for my review before Phase 6.
