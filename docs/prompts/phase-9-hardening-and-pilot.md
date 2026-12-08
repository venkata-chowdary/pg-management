# Prompt: Phase 9, Hardening and pilot

Paste everything below the line into a new Claude Code session opened in `D:\Agency\pg management`.

This is the last phase. It builds nothing new. It proves that what exists is safe, complete and ready for real tenants. Much of it is checking and reporting, and some steps are yours to do (servers, plans, tokens). The session does the checking, gives you SQL and instructions, and stops where only you can act.

Run it in four parts. It stops after Part A, Part B and Part C for your review, and Part D is the pilot with real tenants.

Before you paste:

1. Phases 0 to 8 are approved. The reconnect flow is parked and is not part of this phase.
2. You have the pilot owner's details and a small group of tenants who agreed to be messaged (about 10 to 20).
3. You can run SQL in the Supabase SQL Editor. The session's connection is read-only, so it gives you SQL and you run it.
4. You can reach your n8n server, the Wapio account and the Supabase dashboard (backups, auth settings).

---

Run Phase 9 of the PG rent project: hardening and the pilot. Do not add features. If you find a gap, record it, fix it only if it is a bug or a missing state from the brief, and tell me. Stop and wait for my review at the end of each part.

## Read first

1. `docs/status-spec.md`, `docs/IMPLEMENTATION_PLAN.md` (sections 2, 3, 5, 6, 7 and Phase 9), `docs/n8n-build-decisions.md`, `design/design-system-rules.md`.
2. `docs/PG_Rent_Collection_Project_Brief.md`: section 16 (states), section 17 (acceptance checklist), section 18 (open decisions).
3. `docs/wapio-poc-results.md` and the phase log in the plan, to see what each phase left over and could not test. Every "not run" and "left over" entry is work for this phase.
4. All of `supabase/migrations/`, `supabase/tests/`, `supabase/scripts/`, `n8n/workflows/`, `n8n/README.md` and the dashboard in `dashboard/`.

## Rules that never bend

- No new features. No rooms, beds, partial payments, late fees, staff accounts or tenant login. The reconnect flow stays parked.
- Never use the service-role key in a workflow. Never write a secret into a file, a prompt, a workflow export or a commit.
- Do not publish any n8n workflow, change a Supabase setting, or send a WhatsApp message to a real tenant yourself. Give me the step and I do it, unless I say go.
- Tests run in a rolled-back transaction or on the test workspace. Never delete or change pilot data.
- Report every result as it is: passed, failed, or not run and why. A check you could not run is not a pass.
- The status spec wins over the brief where they disagree. Known case: the brief's checklist mentions stored screenshots, original-image inspection and OCR values kept apart. The spec says images are read in memory and deleted, and the dashboard never shows them. Do not rebuild anything to satisfy the old wording. Mark those checklist items "replaced by the status spec" with a one-line reason.

## Part A: tests and security (then stop)

1. **Isolation.** For every table, view and function in `public` and `private`, prove a second workspace's owner and the `anon` role cannot read or change the first workspace's data. Produce one script, `supabase/tests/isolation-all.sql`, that lists each object and its result, rolled back at the end. Include `n8n_worker`: it can call only its own functions and cannot read tables directly.
2. **Functions.** For every `security definer` function: `search_path` is set to empty, `public` and `anon` have no execute, only the intended role has it. List any that fail.
3. **Row-level security.** Every table has it on. Run the Supabase advisors (security and performance) and report each finding with your view on whether it matters.
4. **Rent engine tests.** Month-end due dates for 29, 30 and 31 in a leap and a non-leap year, a rent change mid-stay, move-out, a tenant joining on the last day of a month, and generating rent dues twice (no duplicates). The period end is exclusive. Write them to `supabase/tests/rent-engine.sql`.
5. **Idempotency.** Double Mark as Paid, a replayed webhook, a replayed reminder run, a replayed verification, a replayed overdue alert: each ends with one effect. Reuse the earlier phase tests, and add what is missing.
6. **Secrets.** Search the repository history and the working tree for tokens, keys and passwords (Wapio, OpenRouter, Supabase service role, n8n). Report findings. Confirm `dashboard/.env*` is ignored and that no workflow export contains a credential value.
7. **Dashboard.** Confirm no page or action uses the service-role key, that every route except sign-in and its helpers requires a session, and that every server action checks the signed-in owner's workspace. List each action and what it checks.

Write the results to `docs/hardening-results.md` with one table: check, result, and notes. Report and stop.

## Part B: states, accessibility and design (then stop)

1. **Every state in brief section 16** exists and can be reached. Make a table: state, screen, how to reach it, built or missing. Cover: no tenants, no submissions, no rent dues in the period, no search results, WhatsApp disconnected, delivery failed, processing failed, unreadable image, duplicate reference, payment confirmed, tenant deactivated, plan limit reached, network error with retry. Where one is missing and it is a small gap, build it from the design system. Where it needs new design, list it for me instead.
2. **Accessibility.** Contrast of every text and badge colour pair against its background (report the ratio, 4.5:1 for body text), visible focus rings, a label on every control, touch targets of at least 44 px, status never shown by colour alone (every badge has text and an icon), and keyboard use of the sheets and dialogs including focus return.
3. **Design check.** Compare each built screen with its board in `design/boards/` at 390, 768 and 1280 px. Make a table of differences and fix the ones that are mistakes. List the ones that need my decision.
4. **Content check.** The "Less text" and "Rows" rules, status words exactly as the spec, and no word from the "Words that no longer exist" list anywhere in the dashboard, workflows, messages or docs.
5. **Performance.** With the 150-tenant seed and a year of rent history: the first load of Overview, Tenants, Rent history and Payments, and the database time for each. Report the numbers and anything slow.

Write the results to `docs/hardening-results.md` (a second section). Report and stop.

## Part C: operations (you act, the session prepares)

Prepare a runbook, `docs/operations-runbook.md`, and take me through it one step at a time. For each item say what to do, where, how to confirm it worked, and what to do if it did not.

1. **n8n.** An always-on server (not a laptop). The workflow list: reminders, rent dues, intake and verification, confirmation message, overdue alerts, health check. Which ones to publish, in what order, with the credentials each needs. A failure alert: what tells you a workflow has stopped.
2. **Wapio.** The paid plan is active and the session is connected. The old exposed token is rotated and the new one is only in the n8n credential. Rate limits and what happens at the limit.
3. **Supabase.** Backups: what the plan includes, and a restore test into a separate project with a check that the data is back. Auth: the site URL and the redirect URL for the real domain, password rules, and email delivery for the reset link. The `n8n_worker` password is stored only in n8n.
4. **The dashboard.** Production environment variables, the real domain over HTTPS, and no test route (`/design-check`) reachable. Error logging: where a crash shows up.
5. **Test data.** Remove the test tenant `918897642689` and the 150-tenant seed from the pilot workspace, with SQL I run and a check afterwards.
6. **Settings.** The real sending window, grace days, reminder days and owner phone for the pilot owner.
7. **Error logging with a real failure.** Break one thing on purpose (a bad credential in a copy of a workflow), confirm a `workflow_errors` row and the owner-facing signal, then undo it.
8. **Support.** A one-page procedure: what to do when WhatsApp is disconnected (reconnect in Wapio, since the dashboard flow is parked), when a tenant says they paid but is Not verified, when a message did not arrive, when a tenant changed phone number, and how to move a workspace to a new owner.
9. **Open decisions** from brief section 18 that are still open: list each with the current default and what I must decide before the pilot. Screenshot retention is already decided (deleted right after reading).

Report and stop. I confirm each item when it is done.

## Part D: pilot (after I say go)

1. Create the pilot workspace and owner with `supabase/scripts/create-workspace.sql`. I run it.
2. Load the pilot tenants (10 to 20) who agreed. Check phones, due days and rents with me before anything is sent.
3. Run a dry day: workflows on, but a sending window set so nothing goes out, and confirm what would be sent and to whom from `message_log` and `reminder_events`.
4. Turn on sending. Watch one full cycle: rent dues created, reminders sent on the right days, a real screenshot received, verified or Not verified, a manual Mark as Paid, the confirmation, and reminders stopping.
5. Each day of the pilot, give me a short report from the database: messages sent and failed, submissions received, verified, Not verified, errors in `workflow_errors`, and anything unusual.
6. Prove isolation once more with a second workspace: create it, add a tenant with the same phone number as a pilot tenant, send a message on each session, and confirm nothing crosses. Prove the plan limit by adding tenants up to the limit and one more.
7. Collect problems from the owner and the tenants in `docs/pilot-notes.md`: what was confusing, what failed, what they asked for. Do not build requests. List them.

## Acceptance checklist

Work through the checklist in brief section 17, item by item, in `docs/hardening-results.md`: passed, failed, replaced by the status spec, or not applicable, each with the evidence (a test name, a screen, a query result). Tick the boxes in the brief only for what passed with evidence. Update the Phase 9 row in the phase log of `docs/IMPLEMENTATION_PLAN.md`.

## Done means

- Parts A and B are reported with no failed check left unexplained, and every failure is fixed or listed with my decision.
- The runbook is finished and I have done each item.
- The pilot ran at least one full rent cycle with real tenants, and the checklist in the brief passes for the pilot workspace.
- A short note: what is ready, what is not, and the list of requests from the pilot for the next version.

Stop and wait for my review.
