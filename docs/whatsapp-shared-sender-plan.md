# WhatsApp architecture change plan: one shared PG Buddy number

Status: implemented on 9 Dec 2026 (phases 1 to 6), not committed. Phase 0 (live Wapio recheck) and phase 7 (pilot with 2 PGs) need the live WhatsApp number and are not done.

## Implementation status

Done and tested against the live database (every test rolls back):
- Migration 14 (`20261209000014_shared_sender.sql`): `platform_senders`, branding columns, global active-phone rule, `render_message`, `message_previews`, phone routing, sender based outbound, pause switch, health functions, `messaging_is_down`.
- Migration 15: old `integrations` table renamed to `integrations_retired` and locked (not dropped, so it can be restored until the pilot ends).
- n8n files updated or added in `n8n/workflows` (reminders, intake, new sender health check). Not imported into n8n. The live workflows still call the old function signatures, so import these files before running anything.
- Dashboard: banner, pill, WhatsApp page, message previews, notification tile, types. Type-check passes. Not checked in a browser (the permission prompt for the test login was refused).
- Tests: `shared-sender.sql` (new), intake, verification, settings, paid and digest scenarios pass. The history and settings test files were only partly re-run (the changed parts). The generic `isolation-all.sql` was not run as one script. Its function and table privilege rules were checked by query: the only flag is the old `private.due_date_in_month` helper, unchanged by this work.
- The live sender row was seeded from the old Test PG session, and its phone is empty. Set the real session and number with `supabase/scripts/create-sender.sql`.

Not done:
- Intake webhook secret (Wapio's signature format is unclear), see `n8n/README.md`.
- Legacy duplicate-phone routing is untested with real duplicates, because the new rule makes them impossible. The tie-break (PG messaged last) is in the code only.
- Live WhatsApp checks and the 2 PG pilot.

## 1. Goal and decisions

Move from one Wapio session per PG to one WhatsApp number owned by Vency, shown as PG Buddy, shared by all PGs. Each PG keeps its own name and signature in messages.

Decided by the owner:
- Routing: one active PG per phone number, plus a "last message sent" fallback for old duplicates.
- Provider: Wapio, already tested. Sending is built provider-neutral so it can be swapped.
- Branding: PG name and signature in message text only. No logo anywhere in this change, and no images are sent to tenants. Payment screenshots that tenants send are unchanged.
- Wording: Vency controls all wording. Owners edit nothing. Display name, signature and payment instructions are set by the operator.
- Numbers: India only (+91).
- Scale target for now: 5 to 10 PGs.
- If the number is banned: stop sending for that day, switch to a new number, resume.
- Owner overdue digest: stays on WhatsApp, sent from the Vency number, opening with the PG name. Accepted risk: the owner must save the number first, and a first message from an unknown number raises ban risk slightly.
- Number swap: operator SQL only. No admin screen.
- Sunrise Boys' old Wapio session: retired right after migration. One sender from day one, no fallback row.

## 2. Current state (verified in code and in the live database)

Code:
- Sender identity is `integrations.provider_session_id`, one Wapio session per PG. The Wapio API key is one shared n8n credential. No phone number is stored anywhere.
- Inbound: one n8n webhook `pg-intake` with no secret check. `worker_receive_message` (M6) maps the Wapio session to a workspace, then matches the sender phone to an active tenant in that workspace.
- Outbound: reminders (hourly 9 to 19), confirmations (every minute), owner overdue digest (hourly 10 to 19). Every claim function takes the session from the workspace's integration row.
- Screenshots: downloaded via Wapio, read by an OpenRouter vision model, then discarded. Auto-pay only if amount matches, a reference exists and it is unused in that PG.
- Text: no templates table. Reminder text is in an n8n Code node. Every other tenant message is a string literal in a SQL function. Only `workspaces.name` and `payment_instructions` are per PG. No signature or display-name field.
- Dashboard: connection banner, connection pill, `/settings/whatsapp`, `settings_overview()` all read the per-PG integration. The "Message texts" page is static sample text.
- Health check: functions exist (M12) but no workflow calls them.

Live database (read-only check, 9 Dec 2026):
- 2 workspaces (Sunrise Boys PG with 66 active tenants, Test PG with 1), 16 tables, same set as the migrations.
- 67 active tenants, and 0 phone numbers active in more than one PG. The duplicate problem does not exist in current data.
- Sunrise Boys integration is `pending`, Test PG is `connected`. Nothing sets the status automatically.
- 2,181 message rows and 5 workflow errors (Wapio 429, 502, a disconnect, a screenshot-read timeout). The timestamps and volumes look like seeded demo data, not live traffic.
- Not verified: live SQL function bodies and owner write grants on `workspaces` (only tables, counts and rows were read).

Wapio limits (from wapio.io/docs, read 9 Dec 2026):
- Paid: 256 send requests per minute per account, no daily cap. Trial: 1 per 60 seconds and 50 per day.
- 4 requests in flight per connected session. Over the limit returns 429 with Retry-After.
- Optional Account Protection adds a 4 to 7 second delay between sends.
- The 256 per minute is per account (the repo notes assumed per session). With one number that is the same thing, and our pacing uses about 10 per minute.
- Session status: `GET /api/status` returns a status: pending, connecting, connected, disconnected, pending_deletion, deleted. This unblocks the parked health check.
- Webhooks: HTTPS URL, optional secret sent as `X-Webhook-Signature` (HMAC, exact format ambiguous in the docs). A `session.status` webhook reports connected, need_scan, disconnected, logged_out. Use both the signature and the session event instead of polling only.
- Mismatch to check: the docs name the inbound event `personal.message.received` with the sender in `data.messages.remoteJid`. Our intake workflow filters on `messages-personal.received` and reads `key.cleanedSenderPn`. Phase 0 must replay a real webhook to confirm which shape the live account sends.
- Not read or not documented: image webhook fields, media decrypt, send request bodies, how many sessions per account and plan tiers, retry behaviour, ban guidance, and terms on commercial multi-customer use.

## 3. Proposed architecture

1. `platform_senders` table: provider, session id, phone, status (active, paused, disconnected), last health check. `workspaces.sender_id` points to it. All PGs point to the same row now. A PG can point to its own row later.
2. Outbound and inbound resolve the session through `workspaces.sender_id`, not `integrations`.
3. Inbound routing: find active tenants by phone across all PGs. One match: use it. Several (legacy): the PG with the latest outbound message to that phone. None: ignore and log.
4. Global unique index on active tenant phone. `create_tenant` and `update_tenant` reject a phone already active elsewhere with "This number is already linked to another PG." (no PG name, no data leak). A pre-check query confirms no duplicates first (currently none).
5. One database function `private.render_message(kind, workspace, vars)` builds all tenant and owner text: first line PG display name, body, last line signature. n8n only sends what the database returns.
6. Ban or outage switch: `platform_senders.status = 'paused'` stops all sends for the day. Unsent messages stay queued. To resume: update the sender's session and phone, set status active.
7. Owner overdue digest: sent from the Vency number, opening with the PG name. Owner must save the number. Open question 1 below.

## 4. Database changes (one new migration, non-destructive until the cleanup phase)

- New: `platform_senders`; `workspaces.sender_id`, `display_name`, `signature`; `message_log.sender_id`; index on `message_log(provider_message_id)`.
- New: `private.render_message`; global unique active-phone index.
- Replaced functions: `worker_receive_message`, `worker_apply_verification`, `worker_log_intake_error`, `claim_due_reminders`, `worker_claim_confirmation_messages`, `worker_claim_overdue_alerts`, `settings_overview`, `worker_list_integrations_to_check`, `worker_record_connection_status`.
- One subscription check for all outbound (today only reminders check it).
- `integrations` is frozen, then dropped in the cleanup phase.
- Same security pattern as today: SECURITY DEFINER, empty search_path, execute only for `n8n_worker`, no service-role key.

## 5. n8n changes

- `intake-incoming-whatsapp`: phone-based routing, shared-secret header check on the webhook, replies from database text.
- `rent-reminders-send-hourly`: remove the "Write Message" Code node, use database text.
- `confirmation-send-paid-message`, `escalation-overdue-alerts`: database text and sender session. Add 429 handling to confirmations.
- New health workflow: check the single sender each morning. A Wapio error or timeout never marks it disconnected; it logs to `workflow_errors`.
- New small "Send WhatsApp" sub-workflow used by all senders, so a provider swap touches one place.
- `rent-dues-create-upcoming`: no change. `wapio-poc`: retire.

## 6. Dashboard changes

- Banner, pill, `/settings/whatsapp`: change "disconnected, reconnect" to "Messaging is paused, we are fixing it". Remove reconnect steps. Show the Vency number so owners know what to save.
- `/settings/messages`: real read-only previews with the PG's own name and signature.
- Tenant form: show the "already linked to another PG" error.
- Notifications: new kind `messaging_paused`, sent to all PGs when the sender is paused or down.
- Regenerate `database.types.ts` (already stale).
- No owner editing of wording, signature or payment text.

## 7. Scale check (5 to 10 PGs)

- About 1,500 tenants at most. Due dates are individual, so reminders spread across the month: roughly 1,500 x 4 / 30 = 200 reminders a day plus replies and confirmations.
- The current pacing (5 to 8 seconds between sends) allows about 500 to 700 an hour, so a day's load needs well under an hour. The window of 9am to 8pm is enough. My earlier throughput worry was overstated for this size.
- Busy days (1st of the month) may spike. Confirmations are sent before reminders.

## 8. Failure handling and security

- Ban or disconnect: pause for the day, switch number, resume (see 3.6). The dashboard banner tells all owners. You are alerted.
- Duplicate protection stays: unique message keys and the Idempotency-Key on every send.
- Webhook secret rejects unknown callers.
- Isolation: workspace is resolved first, then every query is scoped to it. Replies never mention other PGs. The reference-reuse rule stays per PG.
- Known residual risk: one number is one point of failure, and linked-device sending is not Meta's official API.

## 9. Phases and dependencies

0. Confirm the paid Wapio limits and webhook event shapes (image, text) on the Vency number. You already tested Wapio; this is a short recheck.
1. Schema: `platform_senders`, branding columns, duplicate check, global phone index.
2. Message rendering: `render_message`, move all text into the database.
3. Routing: new intake, verification and outbound functions, webhook secret.
4. Health check, pause switch, `messaging_paused` notifications.
5. Dashboard changes.
6. Cleanup: drop `integrations`, update `create-workspace.sql`, seeds, docs.
7. Pilot with 2 PGs.

Each phase is its own migration or PR and can be rolled back until phase 6.

## 10. Testing and acceptance

Rewrite: `intake-phase-4`, `verification-phase-5`, `mark-as-paid-phase-6`, `history-notifications-phase-7`, `settings-connection-phase-8`, `isolation-all`, and the seeds. New tests:
- Same phone in two PGs is rejected on create and update.
- A legacy duplicate routes to the PG with the latest outbound message.
- A screenshot never lands in the wrong PG. Reference reuse stays per PG.
- Every message carries the right PG name and signature.
- A suspended PG sends nothing. A paused sender sends nothing, and the queue resumes after the swap with nothing lost or doubled.
- A webhook call without the secret is rejected.
- Existing rules unchanged: statuses, reminder offsets, grace days, auto-pay, 2 resends, escalation.

## 11. Future individual numbers

A PG with its own number gets its own `platform_senders` row and `workspaces.sender_id`. Routing, health, pacing and banners already key on the sender, so no code change is needed.

## 12. Risks and limits

- Ban risk on the shared number. Mitigation: the pause-and-swap runbook. Cost: one day of missed reminders per ban.
- Tenants may ignore or block an unknown number. The PG name on the first line is the only mitigation.
- A person living in two PGs is not supported.

## 13. Open questions

Answered (see section 1): owner digest stays on WhatsApp, number swap is operator SQL, Sunrise Boys session is retired after migration.

Still open:
1. Per-PG daily send cap, and does shared messaging cost change your pricing?
2. Wapio terms: does your plan allow one number serving many separate businesses (reseller-style use)? The docs I read do not say.
